"use client";

import React, { useState } from "react";
import {
  Check,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import {
  PLATFORMS,
  type ContentAsset,
  type PlatformConnection,
  type SocialPlatform,
  type VaultSecrets,
} from "@/lib/types";

interface Props {
  connections: PlatformConnection[];
  assets: ContentAsset[];
  vaultStatus: Record<string, { configured: boolean; masked: string }>;
  onUpdateConnection: (payload: {
    platform?: SocialPlatform;
    connected?: boolean;
    autoPublishEnabled?: boolean;
    handle?: string;
    secrets?: Partial<VaultSecrets>;
  }) => Promise<void>;
}

const VAULT_FIELDS: Array<{
  key: keyof VaultSecrets;
  label: string;
  placeholder: string;
  group: "AI" | "Meta" | "LinkedIn" | "Other";
}> = [
  {
    key: "flowApiUrl",
    label: "Google Flow Automator URL (AI Photo & Veo Motion Clips)",
    placeholder: "https://flow-automator.yourdomain.com",
    group: "AI",
  },
  {
    key: "flowApiKey",
    label: "Google Flow Automator Bearer Key",
    placeholder: "flow_live_...",
    group: "AI",
  },
  {
    key: "aiGatewayUrl",
    label: "n8n AI Asset Gateway URL (optional centralized AI router)",
    placeholder: "https://n8n.yourdomain.com/webhook/asset-api",
    group: "AI",
  },
  {
    key: "aiGatewayKey",
    label: "n8n AI Asset Gateway Key (x-qw-key)",
    placeholder: "qw_gateway_...",
    group: "AI",
  },
  {
    key: "openaiApiKey",
    label: "OpenAI API Key (Chat, Vision & gpt-image-1 fallback)",
    placeholder: "sk-proj-...",
    group: "AI",
  },
  {
    key: "elevenlabsApiKey",
    label: "ElevenLabs API Key (eleven_v4 voiceover + word timings)",
    placeholder: "sk_...",
    group: "AI",
  },
  {
    key: "elevenlabsVoiceId",
    label: "ElevenLabs Voice ID (defaults to Sarah)",
    placeholder: "EXAVITQu4vr4xnSDxMaL",
    group: "AI",
  },
  {
    key: "metaPageId",
    label: "Meta Facebook Page ID",
    placeholder: "104928374651...",
    group: "Meta",
  },
  {
    key: "metaPageToken",
    label: "Meta Page Access Token (Graph v23.0)",
    placeholder: "EAA...",
    group: "Meta",
  },
  {
    key: "metaIgUserId",
    label: "Instagram Business Account ID",
    placeholder: "1784140...",
    group: "Meta",
  },
  {
    key: "pinterestAccessToken",
    label: "Pinterest API v5 Access Token (Pins & Idea Videos)",
    placeholder: "pina_...",
    group: "Other",
  },
  {
    key: "pinterestBoardId",
    label: "Pinterest Target Board ID",
    placeholder: "73928194021...",
    group: "Other",
  },
  {
    key: "linkedinAccessToken",
    label: "LinkedIn OAuth Access Token (Posts API)",
    placeholder: "AQV...",
    group: "LinkedIn",
  },
  {
    key: "linkedinAuthorUrn",
    label: "LinkedIn Author URN (person or organization)",
    placeholder: "urn:li:organization:123456",
    group: "LinkedIn",
  },
  {
    key: "xBearerToken",
    label: "X (Twitter) OAuth 2.0 User Access Token",
    placeholder: "Bearer token...",
    group: "Other",
  },
  {
    key: "youtubeAccessToken",
    label: "YouTube Data API Access Token",
    placeholder: "ya29...",
    group: "Other",
  },
  {
    key: "webhookUrl",
    label: "Universal Auto-Share Webhook (n8n / Zapier / Make)",
    placeholder: "https://n8n.yourdomain.com/webhook/ContentFlow-share",
    group: "Other",
  },
];

export function ConnectionsVaultView({
  connections,
  assets,
  vaultStatus,
  onUpdateConnection,
}: Props) {
  const [vaultDraft, setVaultDraft] = useState<Partial<VaultSecrets>>({});
  const [savingVault, setSavingVault] = useState(false);
  const [vaultSaved, setVaultSaved] = useState(false);
  const [pingingFlow, setPingingFlow] = useState(false);
  const [flowPingMsg, setFlowPingMsg] = useState<string | null>(null);

  const handlePingFlow = async () => {
    setPingingFlow(true);
    setFlowPingMsg(null);
    try {
      const res = await fetch("/api/ai-engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ping_flow" }),
      });
      const j = (await res.json()) as {
        status?: string;
        ms?: number;
        worker?: string;
        message?: string;
        error?: string;
      };
      if (j.status === "ok") {
        setFlowPingMsg(`Flow connected (${j.ms}ms): ${j.worker || "ready"}`);
      } else {
        setFlowPingMsg(j.message || j.error || "Add Flow URL & Key below to test");
      }
    } catch {
      setFlowPingMsg("Unable to reach Flow ping endpoint");
    } finally {
      setPingingFlow(false);
    }
  };

  const publishedAssets = assets.filter((a) => a.publishReceipts.length > 0);
  const totalReach = publishedAssets.reduce(
    (s, a) => s + (a.metrics?.views || 0),
    0,
  );
  const totalLiveDispatches = publishedAssets.reduce(
    (s, a) =>
      s + a.publishReceipts.filter((r) => r.status === "published").length,
    0,
  );

  const handleSaveVault = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = Object.fromEntries(
      Object.entries(vaultDraft).filter(([, v]) => typeof v === "string" && v.trim() !== ""),
    ) as Partial<VaultSecrets>;
    if (Object.keys(cleaned).length === 0) return;
    setSavingVault(true);
    try {
      await onUpdateConnection({ secrets: cleaned });
      setVaultDraft({});
      setVaultSaved(true);
      setTimeout(() => setVaultSaved(false), 3500);
    } finally {
      setSavingVault(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
            Auto-Share Engine & API Vault
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Unified multi-platform publishing hub upgraded from Meta Graph API + LinkedIn REST API. Runs immediately in Studio Auto mode and switches automatically to Live API publishing when tokens are sealed in the vault.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-surface px-3.5 py-2 text-right ring-1 ring-line">
            <div className="text-[11px] font-semibold text-ink-3">Dispatches</div>
            <div className="tnum font-display text-lg font-extrabold text-emerald">
              {totalLiveDispatches}
            </div>
          </div>
          <div className="rounded-lg bg-surface px-3.5 py-2 text-right ring-1 ring-line">
            <div className="text-[11px] font-semibold text-ink-3">Est. Reach</div>
            <div className="tnum font-display text-lg font-extrabold text-ink">
              {totalReach.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Connected Social Platforms */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {connections.map((conn) => {
          const meta = PLATFORMS.find((p) => p.id === conn.platform)!;
          return (
            <div
              key={conn.platform}
              className="flex flex-col justify-between rounded-xl bg-surface p-4 ring-1 ring-line"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    <h3 className="font-display text-base font-bold text-ink">
                      {meta.shortLabel}
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-3">{conn.handle}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    conn.mode === "live"
                      ? "bg-emerald-wash text-emerald"
                      : "bg-surface-2 text-ink-2 ring-1 ring-line"
                  }`}
                >
                  {conn.mode === "live" ? "Live API" : "Studio Auto"}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-2">
                  <input
                    type="checkbox"
                    checked={conn.connected}
                    onChange={(e) =>
                      onUpdateConnection({
                        platform: conn.platform,
                        connected: e.target.checked,
                      })
                    }
                    className="size-4 accent-emerald"
                  />
                  {conn.connected ? "Connected" : "Paused"}
                </label>

                <span className="text-[11px] font-medium text-ink-3">
                  Aspect {meta.aspect}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Auto-Share Delivery Ledger */}
        <div className="min-w-0 rounded-xl bg-surface p-5 ring-1 ring-line">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-ink">
              Auto-Share Delivery Ledger
            </h2>
            <span className="tnum text-xs font-semibold text-ink-3">
              {publishedAssets.length} campaigns shared
            </span>
          </div>

          {publishedAssets.length === 0 ? (
            <div className="mt-4 rounded-lg bg-surface-2 p-6 text-center ring-1 ring-line">
              <Link2 className="mx-auto size-6 text-ink-3" />
              <p className="mt-2 text-sm font-semibold text-ink">
                No posts dispatched yet
              </p>
              <p className="mt-1 text-xs text-ink-3">
                Approve any creative in the Review Gate to watch multi-platform delivery receipts appear here.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {publishedAssets.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg bg-surface-2 p-3.5 ring-1 ring-line"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-ink">
                        {a.hook}
                      </div>
                      <div className="tnum mt-0.5 text-xs text-ink-3">
                        {a.format === "video_reel" ? "Video Reel" : "Photo Post"} ·{" "}
                        {a.metrics.views.toLocaleString()} views ·{" "}
                        {a.metrics.likes.toLocaleString()} likes ·{" "}
                        {a.metrics.engagementRate}% eng.
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-wash px-2 py-0.5 text-[10px] font-bold uppercase text-emerald">
                      Shared
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {a.publishReceipts.map((r) => (
                      <a
                        key={`${a.id}-${r.platform}`}
                        href={r.postUrl || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-ink-2 ring-1 ring-line hover:text-emerald"
                      >
                        <span className="capitalize">
                          {r.platform.replace("_", " ")}
                        </span>
                        <ExternalLink className="size-3" />
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* AES-256-GCM Encrypted API Vault */}
        <form
          onSubmit={handleSaveVault}
          className="min-w-0 space-y-4 rounded-xl bg-surface p-5 ring-1 ring-line"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <ShieldCheck className="size-4 shrink-0 text-emerald" />
                Live Credentials Vault (AES-256-GCM)
              </h2>
              <p className="mt-0.5 text-xs text-ink-3">
                Encrypted at rest. Add Google Flow, OpenAI, ElevenLabs, or social tokens to go live.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePingFlow}
                disabled={pingingFlow}
                className="btn btn-ghost px-2.5 py-1 text-[11px]"
              >
                {pingingFlow ? <Loader2 className="size-3 animate-spin" /> : null}
                Test Flow
              </button>
              {vaultSaved && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-wash px-2.5 py-0.5 text-xs font-semibold text-emerald">
                  <Check className="size-3" /> Sealed
                </span>
              )}
            </div>
          </div>

          {flowPingMsg && (
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs font-medium text-ink-2 ring-1 ring-line">
              {flowPingMsg}
            </p>
          )}

          <div className="space-y-3 max-h-[390px] overflow-y-auto pr-1">
            {VAULT_FIELDS.map((f) => {
              const status = vaultStatus[f.key];
              return (
                <div key={f.key}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="min-w-0 truncate text-xs font-semibold text-ink-2">
                      {f.label}
                    </label>
                    {status?.configured && (
                      <span className="tnum shrink-0 rounded bg-emerald-wash px-1.5 py-0.5 text-[10px] font-bold text-emerald">
                        Set ({status.masked})
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    {f.key.toLowerCase().includes("url") ? (
                      <Webhook className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" />
                    ) : (
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" />
                    )}
                    <input
                      type={
                        f.key.toLowerCase().includes("url") ||
                        f.key.endsWith("Id") ||
                        f.key.endsWith("Urn")
                          ? "text"
                          : "password"
                      }
                      className="field pl-9 text-xs"
                      value={vaultDraft[f.key] || ""}
                      onChange={(e) =>
                        setVaultDraft((d) => ({ ...d, [f.key]: e.target.value }))
                      }
                      placeholder={
                        status?.configured
                          ? `Configured (${status.masked}) — enter new value to rotate`
                          : f.placeholder
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={savingVault}
            className="btn btn-primary w-full"
          >
            {savingVault ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
            Encrypt & Save Live Keys
          </button>
        </form>
      </div>
    </div>
  );
}
