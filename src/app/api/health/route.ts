import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import { getDbInfo } from "@/lib/db";
import { getVaultSecrets, readState } from "@/lib/store";
import { resolveFfmpegPath } from "@/lib/video-assembler";

export const dynamic = "force-dynamic";

export async function GET() {
  return withRequestWorkspace(async (workspaceId) => {
    const state = readState(workspaceId);
    const secrets = getVaultSecrets(state);
    const connected = state.connections.filter((c) => c.connected);
    const liveChannels = state.connections
      .filter((c) => c.mode === "live")
      .map((c) => c.platform);

    return NextResponse.json({
      status: "ready",
      service: "ContentFlow-os",
      version: "3.0.0",
      workspaceId,
      database: getDbInfo(),
      ffmpegReady: Boolean(resolveFfmpegPath()),
      business: state.business.name,
      industry: state.business.industry,
      assetsPlanned: state.assets.length,
      pinterestReferencesLoaded: state.business.pinterestPins?.length || 0,
      connectedPlatforms: connected.map((c) => c.platform),
      liveApiPlatforms: liveChannels,
      openaiConfigured: Boolean(secrets.openaiApiKey || secrets.aiGatewayUrl),
      flowConfigured: Boolean(secrets.flowApiUrl && secrets.flowApiKey),
      elevenlabsConfigured: Boolean(secrets.elevenlabsApiKey || secrets.aiGatewayUrl),
      webhookConfigured: Boolean(secrets.webhookUrl),
      timestamp: new Date().toISOString(),
    });
  });
}
