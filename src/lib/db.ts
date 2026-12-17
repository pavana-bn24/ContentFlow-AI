/**
 * Dual-Mode Multi-Tenant Persistence Layer:
 * - Cloud Postgres / Supabase mode when DATABASE_URL is configured (using `pg` Pool + auto-DDL)
 * - Local Multi-Tenant JSON mode when DATABASE_URL is unset (zero setup on localhost)
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import type { MachineState } from "./types";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  defaultWorkspaceId: string;
  createdAt: string;
}

export interface WorkspaceRecord {
  id: string;
  ownerUserId: string | null;
  name: string;
  industry: string;
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const WORKSPACES_DIR = path.join(DATA_DIR, "workspaces");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const WORKSPACES_INDEX_FILE = path.join(DATA_DIR, "workspaces.json");

declare global {
  // eslint-disable-next-line no-var
  var __cfPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __cfPgSchemaReady: Promise<void> | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 10);
}

export function getDbInfo(): {
  mode: "postgres" | "local_multi_tenant";
  provider: string;
} {
  if (!isPostgresConfigured()) {
    return { mode: "local_multi_tenant", provider: "Local Multi-Workspace Store" };
  }
  const url = process.env.DATABASE_URL || "";
  const isSupabase = /supabase\.(co|com)/i.test(url);
  return {
    mode: "postgres",
    provider: isSupabase ? "Supabase Postgres" : "PostgreSQL",
  };
}

function getPool(): Pool | null {
  if (!isPostgresConfigured()) return null;
  if (!globalThis.__cfPgPool) {
    const connStr = process.env.DATABASE_URL!.trim();
    const isLocal = /localhost|127\.0\.0\.1/i.test(connStr);
    globalThis.__cfPgPool = new Pool({
      connectionString: connStr,
      max: 8,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 8_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalThis.__cfPgPool;
}

async function ensurePgSchema(pool: Pool): Promise<void> {
  if (!globalThis.__cfPgSchemaReady) {
    globalThis.__cfPgSchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS cf_users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          default_workspace_id TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS cf_workspaces (
          id TEXT PRIMARY KEY,
          owner_user_id TEXT REFERENCES cf_users(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          industry TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS cf_workspace_state (
          workspace_id TEXT PRIMARY KEY REFERENCES cf_workspaces(id) ON DELETE CASCADE,
          state_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })();
  }
  await globalThis.__cfPgSchemaReady;
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

export function sanitizeWorkspaceId(raw?: string | null): string {
  const clean = (raw || "default").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  return clean || "default";
}

export function localWorkspaceFilePath(workspaceId: string): string {
  const safeId = sanitizeWorkspaceId(workspaceId);
  if (safeId === "default") {
    return path.join(DATA_DIR, "ContentFlow-os.json");
  }
  return path.join(WORKSPACES_DIR, `${safeId}.json`);
}

// ------------------------------------------------------------------ Users
export async function dbGetUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      `SELECT id, email, name, password_hash, default_workspace_id, created_at
       FROM cf_users WHERE LOWER(email) = $1 LIMIT 1`,
      [normalized],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      passwordHash: r.password_hash,
      defaultWorkspaceId: r.default_workspace_id,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  const users = readJsonFile<UserRecord[]>(USERS_FILE, []);
  return users.find((u) => u.email.toLowerCase() === normalized) || null;
}

export async function dbGetUserById(id: string): Promise<UserRecord | null> {
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      `SELECT id, email, name, password_hash, default_workspace_id, created_at
       FROM cf_users WHERE id = $1 LIMIT 1`,
      [id],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      passwordHash: r.password_hash,
      defaultWorkspaceId: r.default_workspace_id,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  const users = readJsonFile<UserRecord[]>(USERS_FILE, []);
  return users.find((u) => u.id === id) || null;
}

export async function dbCreateUser(user: UserRecord): Promise<UserRecord> {
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    await pool.query(
      `INSERT INTO cf_users (id, email, name, password_hash, default_workspace_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        user.id,
        user.email.trim().toLowerCase(),
        user.name,
        user.passwordHash,
        user.defaultWorkspaceId,
        user.createdAt,
      ],
    );
    return user;
  }

  const users = readJsonFile<UserRecord[]>(USERS_FILE, []);
  users.push({ ...user, email: user.email.trim().toLowerCase() });
  writeJsonAtomic(USERS_FILE, users);
  return user;
}

// ------------------------------------------------------------------ Workspaces
export async function dbListWorkspaces(ownerUserId: string | null): Promise<WorkspaceRecord[]> {
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    const res = ownerUserId
      ? await pool.query(
          `SELECT id, owner_user_id, name, industry, created_at, updated_at
           FROM cf_workspaces WHERE owner_user_id = $1 OR id = 'default'
           ORDER BY updated_at DESC`,
          [ownerUserId],
        )
      : await pool.query(
          `SELECT id, owner_user_id, name, industry, created_at, updated_at
           FROM cf_workspaces WHERE owner_user_id IS NULL OR id = 'default'
           ORDER BY updated_at DESC`,
        );
    const list = res.rows.map((r) => ({
      id: r.id,
      ownerUserId: r.owner_user_id,
      name: r.name,
      industry: r.industry || "",
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
    return list;
  }

  const all = readJsonFile<WorkspaceRecord[]>(WORKSPACES_INDEX_FILE, []);
  const filtered = ownerUserId
    ? all.filter((w) => w.ownerUserId === ownerUserId || w.id === "default")
    : all.filter((w) => w.ownerUserId === null || w.id === "default");

  if (!filtered.some((w) => w.id === "default")) {
    const now = new Date().toISOString();
    filtered.unshift({
      id: "default",
      ownerUserId: null,
      name: "Default Studio Workspace",
      industry: "Multi-Brand Studio",
      createdAt: now,
      updatedAt: now,
    });
  }
  return filtered;
}

export async function dbUpsertWorkspace(ws: WorkspaceRecord): Promise<WorkspaceRecord> {
  const safeWs = { ...ws, id: sanitizeWorkspaceId(ws.id) };
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    await pool.query(
      `INSERT INTO cf_workspaces (id, owner_user_id, name, industry, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         industry = EXCLUDED.industry,
         updated_at = EXCLUDED.updated_at`,
      [
        safeWs.id,
        safeWs.ownerUserId,
        safeWs.name,
        safeWs.industry,
        safeWs.createdAt,
        safeWs.updatedAt,
      ],
    );
    return safeWs;
  }

  const all = readJsonFile<WorkspaceRecord[]>(WORKSPACES_INDEX_FILE, []);
  const idx = all.findIndex((w) => w.id === safeWs.id);
  if (idx >= 0) all[idx] = safeWs;
  else all.unshift(safeWs);
  writeJsonAtomic(WORKSPACES_INDEX_FILE, all);
  return safeWs;
}

export async function dbListAllWorkspaceIds(): Promise<string[]> {
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(`SELECT id FROM cf_workspaces`);
    const ids = res.rows.map((r) => String(r.id));
    if (!ids.includes("default")) ids.unshift("default");
    return ids;
  }

  const ids = new Set<string>(["default"]);
  const indexed = readJsonFile<WorkspaceRecord[]>(WORKSPACES_INDEX_FILE, []);
  for (const w of indexed) ids.add(sanitizeWorkspaceId(w.id));
  if (fs.existsSync(WORKSPACES_DIR)) {
    for (const f of fs.readdirSync(WORKSPACES_DIR)) {
      if (f.endsWith(".json")) {
        ids.add(sanitizeWorkspaceId(f.slice(0, -5)));
      }
    }
  }
  return Array.from(ids);
}

// ------------------------------------------------------------------ Workspace State Sync (Postgres)
export async function dbLoadWorkspaceStateFromPg(
  workspaceId: string,
): Promise<MachineState | null> {
  const pool = getPool();
  if (!pool) return null;
  const safeId = sanitizeWorkspaceId(workspaceId);
  await ensurePgSchema(pool);
  const res = await pool.query(
    `SELECT state_json FROM cf_workspace_state WHERE workspace_id = $1 LIMIT 1`,
    [safeId],
  );
  if (!res.rows[0]?.state_json) return null;
  return res.rows[0].state_json as MachineState;
}

export async function dbSaveWorkspaceStateToPg(
  workspaceId: string,
  state: MachineState,
): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  const safeId = sanitizeWorkspaceId(workspaceId);
  await ensurePgSchema(pool);
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO cf_workspaces (id, owner_user_id, name, industry, created_at, updated_at)
     VALUES ($1, NULL, $2, $3, $4, $4)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       industry = EXCLUDED.industry,
       updated_at = EXCLUDED.updated_at`,
    [safeId, state.business.name, state.business.industry, now],
  );
  await pool.query(
    `INSERT INTO cf_workspace_state (workspace_id, state_json, updated_at)
     VALUES ($1, $2::jsonb, $3)
     ON CONFLICT (workspace_id) DO UPDATE SET
       state_json = EXCLUDED.state_json,
       updated_at = EXCLUDED.updated_at`,
    [safeId, JSON.stringify(state), now],
  );
}
