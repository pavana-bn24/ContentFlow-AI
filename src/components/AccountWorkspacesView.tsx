"use client";

import React, { useState } from "react";
import {
  Building2,
  CheckCircle2,
  Database,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";

export interface AuthUserInfo {
  id: string;
  email: string;
  name: string;
  defaultWorkspaceId: string;
  createdAt: string;
}

export interface WorkspaceSummary {
  id: string;
  ownerUserId: string | null;
  name: string;
  industry: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthBootstrapInfo {
  user: AuthUserInfo | null;
  activeWorkspaceId: string;
  workspaces: WorkspaceSummary[];
  db: { mode: "postgres" | "local_multi_tenant"; provider: string };
}

interface Props {
  auth: AuthBootstrapInfo;
  vaultStatus: Record<string, { configured: boolean; masked: string }>;
  onWorkspaceChanged: (message: string) => Promise<void>;
  onOpenVault: () => void;
}

export function AccountWorkspacesView({
  auth,
  vaultStatus,
  onWorkspaceChanged,
  onOpenVault,
}: Props) {
  const [authTab, setAuthTab] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [wsName, setWsName] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandIndustry, setNewBrandIndustry] = useState("");
  const [wsBusy, setWsBusy] = useState(false);
  const [wsMessage, setWsMessage] = useState<string | null>(null);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const endpoint =
        authTab === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        authTab === "register"
          ? {
              name,
              email,
              password,
              workspaceName: wsName.trim() || undefined,
            }
          : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        user?: AuthUserInfo;
      };
      if (!res.ok || !json.ok) {
        setAuthError(json.error || "Authentication failed");
        return;
      }
      setPassword("");
      await onWorkspaceChanged(
        authTab === "register"
          ? `Welcome ${json.user?.name || ""}! Personal workspace ready.`
          : `Signed in as ${json.user?.name || email}.`,
      );
    } catch {
      setAuthError("Network error while authenticating.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    setAuthBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      await onWorkspaceChanged("Signed out — switched to Default Studio Workspace.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSwitchWorkspace = async (workspaceId: string, label: string) => {
    if (workspaceId === auth.activeWorkspaceId) return;
    setWsBusy(true);
    setWsMessage(null);
    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch", workspaceId }),
      });
      if (res.ok) {
        await onWorkspaceChanged(`Switched to workspace: ${label}`);
      }
    } finally {
      setWsBusy(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newBrandName.trim().length < 2) return;
    setWsBusy(true);
    setWsMessage(null);
    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: newBrandName.trim(),
          industry: newBrandIndustry.trim() || "Brand Studio",
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (res.ok && json.ok) {
        const createdName = newBrandName.trim();
        setNewBrandName("");
        setNewBrandIndustry("");
        await onWorkspaceChanged(`Created & loaded client workspace: ${createdName}`);
      } else {
        setWsMessage(json.error || "Could not create workspace");
      }
    } finally {
      setWsBusy(false);
    }
  };

  const readinessItems = [
    {
      label: "FFmpeg 1080×1920 H.264 MP4 Encoder",
      ready: true,
      detail: "Bundled & active on server",
    },
    {
      label: "OpenAI / AI Gateway (LLM Copy & Images)",
      ready: Boolean(
        vaultStatus.openaiApiKey?.configured || vaultStatus.aiGatewayUrl?.configured,
      ),
      detail: vaultStatus.openaiApiKey?.configured
        ? "OpenAI key sealed in Vault"
        : vaultStatus.aiGatewayUrl?.configured
          ? "AI Gateway connected"
          : "Add openaiApiKey in Vault",
    },
    {
      label: "Google Flow Automator (Veo AI Video)",
      ready: Boolean(
        vaultStatus.flowApiUrl?.configured && vaultStatus.flowApiKey?.configured,
      ),
      detail:
        vaultStatus.flowApiUrl?.configured && vaultStatus.flowApiKey?.configured
          ? "Flow worker connected"
          : "Add flowApiUrl & flowApiKey in Vault",
    },
    {
      label: "ElevenLabs eleven_v4 Voiceover",
      ready: Boolean(
        vaultStatus.elevenlabsApiKey?.configured ||
          vaultStatus.aiGatewayUrl?.configured,
      ),
      detail: vaultStatus.elevenlabsApiKey?.configured
        ? "ElevenLabs key sealed"
        : "Add elevenlabsApiKey in Vault",
    },
    {
      label: "Cloud Postgres / Supabase Database",
      ready: auth.db.mode === "postgres",
      detail:
        auth.db.mode === "postgres"
          ? `Connected: ${auth.db.provider}`
          : "Using Local Multi-Workspace Store (set DATABASE_URL to sync to Supabase/Postgres)",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
            Account, Client Workspaces & Cloud Readiness
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Sign in for private multi-brand workspaces, spin up isolated client calendars & encrypted API vaults, and connect Supabase Postgres with a single{" "}
            <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">DATABASE_URL</code>.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
            auth.db.mode === "postgres"
              ? "bg-emerald-wash text-emerald ring-emerald/30"
              : "bg-surface text-ink-2 ring-line"
          }`}
        >
          <Database className="size-3.5" />
          {auth.db.provider}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Multi-User Auth Card */}
        <div className="rounded-xl bg-surface p-5 ring-1 ring-line">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald" />
              <h2 className="font-display text-base font-bold text-ink">
                User Account (scrypt + Signed Session)
              </h2>
            </div>
            {auth.user && (
              <span className="rounded-full bg-emerald-wash px-2.5 py-0.5 text-[11px] font-bold text-emerald">
                Signed In
              </span>
            )}
          </div>

          {auth.user ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-surface-2 p-4 ring-1 ring-line">
                <div className="text-sm font-bold text-ink">{auth.user.name}</div>
                <div className="text-xs text-ink-2">{auth.user.email}</div>
                <div className="mt-2 text-[11px] text-ink-3">
                  Account ID: <span className="font-mono">{auth.user.id}</span>
                </div>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleLogout}
                className="btn btn-ghost w-full justify-center text-xs"
              >
                {authBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <LogOut className="size-3.5" />
                )}
                Sign Out
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="flex rounded-lg bg-surface-2 p-1 ring-1 ring-line">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("register");
                    setAuthError(null);
                  }}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    authTab === "register"
                      ? "bg-white text-ink shadow-xs"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <UserPlus className="size-3.5" />
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("login");
                    setAuthError(null);
                  }}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    authTab === "login"
                      ? "bg-white text-ink shadow-xs"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <LogIn className="size-3.5" />
                  Sign In
                </button>
              </div>

              {authTab === "register" && (
                <div>
                  <label className="text-xs font-semibold text-ink-2">Your Name</label>
                  <input
                    required
                    className="field mt-1 text-xs"
                    placeholder="Alex Rivera"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-ink-2">Email</label>
                <input
                  required
                  type="email"
                  className="field mt-1 text-xs"
                  placeholder="you@agency.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-2">Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  className="field mt-1 text-xs"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {authTab === "register" && (
                <div>
                  <label className="text-xs font-semibold text-ink-2">
                    First Brand Workspace Name (optional)
                  </label>
                  <input
                    className="field mt-1 text-xs"
                    placeholder="e.g. Velvet Roasters Studio"
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                  />
                </div>
              )}

              {authError && (
                <p className="rounded-lg bg-crimson-wash px-3 py-2 text-xs font-medium text-crimson">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="btn btn-primary w-full justify-center text-xs"
              >
                {authBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : authTab === "register" ? (
                  "Create Account & Personal Workspace"
                ) : (
                  "Sign In to My Workspaces"
                )}
              </button>
            </form>
          )}
        </div>

        {/* Right: Multi-Brand / Client Workspaces */}
        <div className="rounded-xl bg-surface p-5 ring-1 ring-line">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-ink" />
              <h2 className="font-display text-base font-bold text-ink">
                Isolated Brand Workspaces ({auth.workspaces.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-ink-3">
              Separate calendars & vaults
            </span>
          </div>

          <div className="max-h-[210px] space-y-2 overflow-y-auto pr-1">
            {auth.workspaces.map((ws) => {
              const active = ws.id === auth.activeWorkspaceId;
              return (
                <button
                  key={ws.id}
                  type="button"
                  disabled={wsBusy}
                  onClick={() => handleSwitchWorkspace(ws.id, ws.name)}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-all ring-1 ${
                    active
                      ? "bg-emerald-wash/60 ring-emerald/40"
                      : "bg-surface-2 ring-line hover:bg-white"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <Building2 className="size-3.5 shrink-0 text-ink-3" />
                      <span className="truncate">{ws.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-ink-3">
                      {ws.industry || "Brand Studio"} · ID: {ws.id}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      active
                        ? "bg-emerald text-white"
                        : "bg-white text-ink-2 ring-1 ring-line"
                    }`}
                  >
                    {active ? "Active" : "Switch"}
                  </span>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleCreateWorkspace}
            className="mt-4 space-y-2.5 border-t border-line pt-4"
          >
            <div className="text-xs font-bold text-ink">
              Add New Client / Brand Workspace
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                required
                minLength={2}
                className="field text-xs"
                placeholder="Brand name (e.g. Aura Fitness)"
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
              />
              <input
                className="field text-xs"
                placeholder="Industry (e.g. Boutique Gym)"
                value={newBrandIndustry}
                onChange={(e) => setNewBrandIndustry(e.target.value)}
              />
            </div>
            {wsMessage && (
              <p className="text-xs font-medium text-crimson">{wsMessage}</p>
            )}
            <button
              type="submit"
              disabled={wsBusy}
              className="btn btn-ghost w-full justify-center text-xs"
            >
              {wsBusy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Plus className="size-3.5" />
              )}
              Create & Switch Workspace
            </button>
          </form>
        </div>
      </div>

      {/* Bottom: Live Production Readiness Checklist */}
      <div className="rounded-xl bg-surface p-5 ring-1 ring-line">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              10/10 Live Production Readiness
            </h2>
            <p className="text-xs text-ink-2">
              Connect live API keys in Vault or set{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-[11px]">DATABASE_URL</code>{" "}
              (with <code className="rounded bg-surface-2 px-1 py-0.5 text-[11px]">supabase/schema.sql</code>) for cloud multi-tenant sync.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVault}
            className="btn btn-primary px-3 py-1.5 text-xs"
          >
            <KeyRound className="size-3.5" />
            Open API Keys Vault
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {readinessItems.map((item) => (
            <div
              key={item.label}
              className="flex items-start gap-2.5 rounded-lg bg-surface-2 p-3 ring-1 ring-line"
            >
              <CheckCircle2
                className={`mt-0.5 size-4 shrink-0 ${
                  item.ready ? "text-emerald" : "text-ink-3/50"
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink">{item.label}</div>
                <div className="mt-0.5 text-[11px] text-ink-2">{item.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
