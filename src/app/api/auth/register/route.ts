import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE,
  WORKSPACE_COOKIE,
  cookieOptions,
  createSessionToken,
  hashPassword,
  toPublicUser,
} from "@/lib/auth";
import {
  dbCreateUser,
  dbGetUserByEmail,
  dbListWorkspaces,
  dbUpsertWorkspace,
  getDbInfo,
} from "@/lib/db";
import { createWorkspaceInitialState, writeState } from "@/lib/store";

export const runtime = "nodejs";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").max(160),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  workspaceName: z.string().trim().max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = registerSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid registration details",
        },
        { status: 400 },
      );
    }

    const { name, email, password, workspaceName } = parsed.data;
    const existing = await dbGetUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { ok: false, error: "An account with this email already exists. Sign in instead." },
        { status: 409 },
      );
    }

    const now = new Date().toISOString();
    const userId = `usr_${crypto.randomBytes(8).toString("hex")}`;
    const workspaceId = `ws_${crypto.randomBytes(6).toString("hex")}`;
    const wsName = workspaceName || `${name}'s Brand Studio`;

    const user = await dbCreateUser({
      id: userId,
      email: email.toLowerCase(),
      name,
      passwordHash: hashPassword(password),
      defaultWorkspaceId: workspaceId,
      createdAt: now,
    });

    await dbUpsertWorkspace({
      id: workspaceId,
      ownerUserId: userId,
      name: wsName,
      industry: "Social Content Studio",
      createdAt: now,
      updatedAt: now,
    });

    const initialState = createWorkspaceInitialState(wsName);
    writeState(initialState, workspaceId);

    const token = createSessionToken(user.id);
    const workspaces = await dbListWorkspaces(user.id);

    const res = NextResponse.json({
      ok: true,
      user: toPublicUser(user),
      activeWorkspaceId: workspaceId,
      workspaces,
      db: getDbInfo(),
    });
    res.cookies.set(SESSION_COOKIE, token, cookieOptions());
    res.cookies.set(WORKSPACE_COOKIE, workspaceId, cookieOptions());
    return res;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Registration failed" },
      { status: 500 },
    );
  }
}
