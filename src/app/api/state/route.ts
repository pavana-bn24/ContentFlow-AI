import { NextResponse } from "next/server";
import { withRequestWorkspace, getSessionContext } from "@/lib/auth";
import { maskSecret } from "@/lib/crypto";
import { getDbInfo } from "@/lib/db";
import {
  BUSINESS_PRESETS,
  getVaultSecrets,
  hydrateWorkspaceState,
  pushActivity,
  recalcStats,
  writeState,
} from "@/lib/store";
import { runLiveTrendIntelligence } from "@/lib/intelligence";
import { fetchPinterestVisualPool } from "@/lib/pinterest";
import { buildUniqueMonthPlan } from "@/lib/month-builder";
import { ensureBackgroundScheduler, processDueScheduledAssets } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

export async function GET() {
  return withRequestWorkspace(async (workspaceId) => {
    ensureBackgroundScheduler();
    await processDueScheduledAssets({ workspaceId }).catch(() => {});
    const state = await hydrateWorkspaceState(workspaceId);
    const session = await getSessionContext();

  const needsSeed =
    state.trends.length === 0 ||
    state.assets.length < 28 ||
    !state.assets.some((a) => typeof a.calendarDay === "number") ||
    state.assets.some((a) => a.photoOverlay?.bgPhotoUrl?.startsWith("/creatives/"));

  if (needsSeed) {
    const [trends, pins] = await Promise.all([
      runLiveTrendIntelligence(state.business),
      fetchPinterestVisualPool(state.business.industry, state.business.offer),
    ]);

    state.trends = trends;
    state.business.pinterestPins = pins;
    if (pins[0]) state.business.samplePhoto = pins[0].imageUrl;

    state.assets = await buildUniqueMonthPlan({
      business: state.business,
      trends,
      pinterestPins: pins,
    });

    state.stats.totalRuns = Math.max(1, state.stats.totalRuns);
    recalcStats(state);

    pushActivity(state, {
      stage: "factory",
      title: `Created ${state.assets.length} unique posts across 31 days`,
      detail: `${pins.length} unique Pinterest references matched with ${trends.length} live market trends.`,
      durationMs: 3650,
      status: "ok",
    });

    writeState(state);
  }

  const secrets = getVaultSecrets(state);
  const vaultStatus = Object.fromEntries(
    Object.entries(secrets).map(([k, v]) => [
      k,
      { configured: Boolean(v), masked: v ? maskSecret(v) : "" },
    ]),
  );

    return NextResponse.json({
      business: state.business,
      trends: state.trends,
      assets: state.assets,
      connections: state.connections,
      activities: state.activities,
      stats: state.stats,
      vaultStatus,
      presets: BUSINESS_PRESETS,
      auth: {
        user: session.user,
        activeWorkspaceId: workspaceId,
        workspaces: session.workspaces,
        db: getDbInfo(),
      },
    });
  });
}
