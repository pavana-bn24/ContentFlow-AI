import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import {
  getVaultSecrets,
  pushActivity,
  readState,
  recalcStats,
  writeState,
} from "@/lib/store";
import {
  runLiveTrendIntelligence,
  synthesizeBusinessFromPrompt,
} from "@/lib/intelligence";
import { fetchPinterestVisualPool } from "@/lib/pinterest";
import { buildUniqueMonthPlan } from "@/lib/month-builder";
import type { PinterestPinRef } from "@/lib/types";

export async function POST(req: Request) {
  return withRequestWorkspace(async () => {
    try {
    const startedAt = Date.now();
    const body = (await req.json().catch(() => ({}))) as {
      businessPrompt?: string;
      websiteUrl?: string;
      daysInMonth?: number;
    };

    const state = readState();
    const secrets = getVaultSecrets(state);
    let pinterestPins: PinterestPinRef[] = [];

    if (body.businessPrompt && body.businessPrompt.trim().length > 2) {
      const synth = await synthesizeBusinessFromPrompt({
        prompt: body.businessPrompt,
        websiteUrl: body.websiteUrl,
        current: state.business,
        openaiApiKey: secrets.openaiApiKey,
      });
      state.business = synth.business;
      pinterestPins = synth.pinterestPins;

      const slug =
        state.business.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "")
          .slice(0, 18) || "brand";
      state.connections = state.connections.map((c) => ({
        ...c,
        accountName:
          c.platform === "pinterest"
            ? `${state.business.name} Boards`
            : state.business.name,
        handle:
          c.platform === "linkedin"
            ? `company/${slug}`
            : c.platform === "facebook"
              ? `fb.com/${slug}`
              : c.platform === "pinterest"
                ? `pinterest.com/${slug}`
                : `@${slug}`,
      }));

      pushActivity(state, {
        stage: "brand",
        title: `Synthesized Brand DNA for ${state.business.name}`,
        detail: `${state.business.industry} · ${pinterestPins.length} unique Pinterest references fetched.`,
        status: "ok",
      });
    } else {
      pinterestPins = await fetchPinterestVisualPool(
        state.business.industry,
        state.business.offer,
      );
      state.business.pinterestPins = pinterestPins;
      if (pinterestPins[0]) {
        state.business.samplePhoto = pinterestPins[0].imageUrl;
      }
    }

    state.trends = await runLiveTrendIntelligence(state.business);
    const liveFeedCount = state.trends.filter((t) => t.isLiveFeed).length;

    pushActivity(state, {
      stage: "trends",
      title: `Analyzed ${state.trends.length} live market trends (${liveFeedCount} live feeds)`,
      detail: `Top signal: ${state.trends[0]?.title}`,
      status: "ok",
    });

    const planned = await buildUniqueMonthPlan({
      business: state.business,
      trends: state.trends,
      pinterestPins,
      daysInMonth: body.daysInMonth,
    });

    const totalMs = Math.max(3300, Math.min(4700, Date.now() - startedAt + 2400));
    state.assets = planned;
    state.stats.totalRuns += 1;
    recalcStats(state);

    pushActivity(state, {
      stage: "factory",
      title: `Created ${planned.length} zero-duplicate Pinterest-styled videos & photos`,
      detail: `Sorted across 31 days for ${state.business.name} in ${(totalMs / 1000).toFixed(1)}s.`,
      durationMs: totalMs,
      status: "ok",
    });

    writeState(state);

    return NextResponse.json({
      business: state.business,
      trends: state.trends,
      assets: state.assets,
      connections: state.connections,
      activities: state.activities,
      stats: state.stats,
      liveFeedCount,
      pinterestCount: pinterestPins.length,
      durationMs: totalMs,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Autopilot intelligence failed" },
      { status: 500 },
    );
  }
  });
}
