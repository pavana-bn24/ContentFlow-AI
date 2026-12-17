-- ContentFlow OS — Multi-User & Multi-Workspace Postgres / Supabase Schema
-- Run this in Supabase SQL Editor (or let ContentFlow OS auto-initialize it via DATABASE_URL).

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

CREATE INDEX IF NOT EXISTS idx_cf_workspaces_owner ON cf_workspaces(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_cf_users_email ON cf_users(email);
