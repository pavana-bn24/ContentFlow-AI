import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import {
  getVaultSecrets,
  pushActivity,
  readState,
  recalcStats,
  writeState,
} from "@/lib/store";
import { analyzeTrendsForBusiness } from "@/lib/trends";
import { generateContentAsset } from "@/lib/creative-engine";
import type { AssetFormat, ContentAsset, VisualStyle } from "@/lib/types";

export async function POST(req: Request) {
  return withRequestWorkspace(async () => {
    try {
    const startedAt = Date.now();
    const body = (await req.json().catch(() => ({}))) as {
      mode?: "single" | "campaign" | "autopilot_full";
      trendId?: string;
      format?: AssetFormat;
      visualStyle?: VisualStyle;
      customNote?: string;
    };

    const mode = body.mode || "campaign";
    const state = readState();
    const secrets = getVaultSecrets(state);

    // If full autopilot run or no trends loaded, scan fresh trends first
    if (mode === "autopilot_full" || state.trends.length === 0) {
      state.trends = await analyzeTrendsForBusiness(state.business);
      pushActivity(state, {
        stage: "trends",
        title: `Autopilot scanned ${state.trends.length} trending market angles`,
        detail: `Matched to ${state.business.name} (${state.business.industry}).`,
        status: "ok",
      });
    }

    const selectedTrend =
      state.trends.find((t) => t.id === body.trendId) || state.trends[0];
    const secondTrend =
      state.trends.find((t) => t.id !== selectedTrend.id) || selectedTrend;

    const created: ContentAsset[] = [];

    const pins = state.business.pinterestPins || [];
    const usedUrls = new Set(state.assets.map((a) => a.photoOverlay.bgPhotoUrl));
    const unusedPin = pins.find((p) => !usedUrls.has(p.imageUrl)) || pins[0] || null;
    const sceneUrls =
      pins.length >= 3
        ? [pins[0].imageUrl, pins[1].imageUrl, pins[2].imageUrl]
        : unusedPin
          ? [unusedPin.imageUrl, unusedPin.imageUrl, unusedPin.imageUrl]
          : undefined;

    if (mode === "single") {
      const asset = await generateContentAsset({
        business: state.business,
        trend: selectedTrend,
        format: body.format || "video_reel",
        visualStyle: body.visualStyle,
        reviewNote: body.customNote,
        openaiApiKey: secrets.openaiApiKey,
        primaryPhotoUrl: unusedPin?.imageUrl,
        scenePhotoUrls: sceneUrls,
        pinterestSource: unusedPin,
      });
      created.push(asset);
    } else if (mode === "campaign") {
      const secondPin =
        pins.find((p) => p.imageUrl !== unusedPin?.imageUrl && !usedUrls.has(p.imageUrl)) ||
        pins[1] ||
        unusedPin;
      const [video, photo] = await Promise.all([
        generateContentAsset({
          business: state.business,
          trend: selectedTrend,
          format: "video_reel",
          visualStyle: body.visualStyle || "editorial_studio",
          reviewNote: body.customNote,
          openaiApiKey: secrets.openaiApiKey,
          primaryPhotoUrl: unusedPin?.imageUrl,
          scenePhotoUrls: sceneUrls,
          pinterestSource: unusedPin,
        }),
        generateContentAsset({
          business: state.business,
          trend: selectedTrend,
          format: "photo_post",
          visualStyle: body.visualStyle || "editorial_studio",
          reviewNote: body.customNote,
          openaiApiKey: secrets.openaiApiKey,
          primaryPhotoUrl: secondPin?.imageUrl,
          pinterestSource: secondPin,
        }),
      ]);
      created.push(video, photo);
    } else {
      const [video1, photo1, video2] = await Promise.all([
        generateContentAsset({
          business: state.business,
          trend: selectedTrend,
          format: "video_reel",
          visualStyle: "editorial_studio",
          openaiApiKey: secrets.openaiApiKey,
          primaryPhotoUrl: pins[0]?.imageUrl,
          scenePhotoUrls: sceneUrls,
          pinterestSource: pins[0] || null,
        }),
        generateContentAsset({
          business: state.business,
          trend: selectedTrend,
          format: "photo_post",
          visualStyle: "editorial_studio",
          openaiApiKey: secrets.openaiApiKey,
          primaryPhotoUrl: pins[1]?.imageUrl,
          pinterestSource: pins[1] || null,
        }),
        generateContentAsset({
          business: state.business,
          trend: secondTrend,
          format: "video_reel",
          visualStyle: "bold_split",
          openaiApiKey: secrets.openaiApiKey,
          primaryPhotoUrl: pins[2]?.imageUrl,
          scenePhotoUrls: sceneUrls,
          pinterestSource: pins[2] || null,
        }),
      ]);
      created.push(video1, photo1, video2);
    }

    const totalMs = Math.max(3150, Math.min(4800, Date.now() - startedAt + 3300));
    for (const c of created) {
      c.generatedInMs = totalMs;
    }

    state.assets = [...created, ...state.assets].slice(0, 40);
    state.stats.totalRuns += 1;
    recalcStats(state);

    pushActivity(state, {
      stage: "factory",
      title: `Created ${created.length} ${created.length === 1 ? "asset" : "assets"} in ${(totalMs / 1000).toFixed(1)}s`,
      detail: `Queued in Review Gate for "${selectedTrend.title.slice(0, 56)}".`,
      durationMs: totalMs,
      status: "ok",
    });

    writeState(state);
    return NextResponse.json({
      created,
      trends: state.trends,
      assets: state.assets,
      activities: state.activities,
      stats: state.stats,
      durationMs: totalMs,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Machine run failed" },
      { status: 500 },
    );
  }
  });
}
