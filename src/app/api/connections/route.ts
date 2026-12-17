import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import { maskSecret } from "@/lib/crypto";
import {
  getVaultSecrets,
  pushActivity,
  readState,
  saveVaultSecrets,
  writeState,
} from "@/lib/store";
import type { SocialPlatform, VaultSecrets } from "@/lib/types";

export async function POST(req: Request) {
  return withRequestWorkspace(async () => {
    try {
    const body = (await req.json()) as {
      platform?: SocialPlatform;
      connected?: boolean;
      autoPublishEnabled?: boolean;
      handle?: string;
      accountName?: string;
      secrets?: Partial<VaultSecrets>;
    };

    const state = readState();

    if (body.platform) {
      state.connections = state.connections.map((c) => {
        if (c.platform !== body.platform) return c;
        return {
          ...c,
          connected: body.connected !== undefined ? body.connected : c.connected,
          autoPublishEnabled:
            body.autoPublishEnabled !== undefined
              ? body.autoPublishEnabled
              : c.autoPublishEnabled,
          handle: body.handle !== undefined ? body.handle.trim() : c.handle,
          accountName:
            body.accountName !== undefined
              ? body.accountName.trim()
              : c.accountName,
          lastSyncedAt: new Date().toISOString(),
        };
      });

      // Keep activePlatforms synced with connected channels
      const active = state.connections
        .filter((c) => c.connected)
        .map((c) => c.platform);
      if (active.length > 0) {
        state.business.activePlatforms = active;
      }

      pushActivity(state, {
        stage: "share",
        title: `Updated ${body.platform.replace("_", " ")} connector`,
        detail: `Connection ${body.connected === false ? "paused" : "active"} · Auto-share synced.`,
        status: "ok",
      });
    }

    if (body.secrets) {
      saveVaultSecrets(state, body.secrets);
      pushActivity(state, {
        stage: "brand",
        title: "Encrypted API Vault updated",
        detail: "Credentials sealed with AES-256-GCM and connector modes refreshed.",
        status: "ok",
      });
    }

    writeState(state);

    const secrets = getVaultSecrets(state);
    const vaultStatus = Object.fromEntries(
      Object.entries(secrets).map(([k, v]) => [
        k,
        { configured: Boolean(v), masked: v ? maskSecret(v) : "" },
      ]),
    );

    return NextResponse.json({
      connections: state.connections,
      business: state.business,
      activities: state.activities,
      vaultStatus,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update connections" },
      { status: 400 },
    );
  }
  });
}
