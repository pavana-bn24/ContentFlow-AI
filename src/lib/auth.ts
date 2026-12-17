/**
 * Multi-User Authentication & Signed HttpOnly Session Cookies.
 * - Salted scrypt password hashing (Node built-in crypto.scryptSync + timingSafeEqual)
 * - HMAC-SHA256 signed HttpOnly session & workspace cookies
 * - Supports seamless guest/default studio mode AND multi-user / multi-client workspaces
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import {
  dbGetUserById,
  dbListWorkspaces,
  sanitizeWorkspaceId,
  type UserRecord,
  type WorkspaceRecord,
} from "./db";
import { runWithWorkspace } from "./store";

export const SESSION_COOKIE = "cf_session";
export const WORKSPACE_COOKIE = "cf_workspace";
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

const SECRET_FILE = path.join(process.cwd(), "data", ".auth-secret");

function getAuthSecret(): string {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) {
    return process.env.AUTH_SECRET;
  }
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const s = fs.readFileSync(SECRET_FILE, "utf8").trim();
      if (s.length >= 32) return s;
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
    fs.writeFileSync(SECRET_FILE, generated, "utf8");
    return generated;
  } catch {
    return "contentflow-dev-fallback-secret-change-in-prod";
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

interface SessionPayload {
  uid: string;
  exp: number;
}

export function createSessionToken(userId: string): string {
  const payload: SessionPayload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getAuthSecret())
    .update(body)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function cookieOptions(maxAge = SESSION_TTL_SEC) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge,
  };
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  defaultWorkspaceId: string;
  createdAt: string;
}

export function toPublicUser(u: UserRecord): PublicUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    defaultWorkspaceId: u.defaultWorkspaceId,
    createdAt: u.createdAt,
  };
}

export async function getActiveWorkspaceIdFromCookies(): Promise<string> {
  try {
    const store = await cookies();
    const wsCookie = store.get(WORKSPACE_COOKIE)?.value;
    if (wsCookie) return sanitizeWorkspaceId(wsCookie);

    const sessToken = store.get(SESSION_COOKIE)?.value;
    const verified = verifySessionToken(sessToken);
    if (verified) {
      const user = await dbGetUserById(verified.uid);
      if (user?.defaultWorkspaceId) {
        return sanitizeWorkspaceId(user.defaultWorkspaceId);
      }
    }
  } catch {
    // Outside request context (e.g., background scheduler tick)
  }
  return "default";
}

export async function getSessionContext(): Promise<{
  user: PublicUser | null;
  activeWorkspaceId: string;
  workspaces: WorkspaceRecord[];
}> {
  let user: PublicUser | null = null;
  let activeWorkspaceId = "default";
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    const verified = verifySessionToken(token);
    if (verified) {
      const record = await dbGetUserById(verified.uid);
      if (record) {
        user = toPublicUser(record);
        activeWorkspaceId = sanitizeWorkspaceId(
          store.get(WORKSPACE_COOKIE)?.value || record.defaultWorkspaceId,
        );
      }
    } else {
      const wsCookie = store.get(WORKSPACE_COOKIE)?.value;
      if (wsCookie) activeWorkspaceId = sanitizeWorkspaceId(wsCookie);
    }
  } catch {
    // Non-request context
  }

  const workspaces = await dbListWorkspaces(user?.id || null);
  return { user, activeWorkspaceId, workspaces };
}

export async function withRequestWorkspace<T>(
  fn: (workspaceId: string) => Promise<T>,
): Promise<T> {
  const wsId = await getActiveWorkspaceIdFromCookies();
  return runWithWorkspace(wsId, () => fn(wsId));
}
