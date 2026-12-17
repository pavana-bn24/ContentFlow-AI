import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import {
  getVaultSecrets,
  pushActivity,
  readState,
  recalcStats,
  writeState,
} from "@/lib/store";
import { generateContentAsset } from "@/lib/creative-engine";
import { autoShareAsset, seedInitialMetrics } from "@/lib/publishers";
import { ensureBackgroundScheduler } from "@/lib/scheduler";
import type { SocialPlatform, VisualStyle } from "@/lib/types";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return withRequestWorkspace(async () => {
    try {
    const { id } = await ctx.params;
    const body = (await req.json()) as {
      action:
        | "approve"
        | "remake"
        | "undo"
        | "schedule"
        | "share_now"
        | "update_copy"
        | "delete";
      note?: string;
      rating?: number;
      visualStyle?: VisualStyle;
      platforms?: SocialPlatform[];
      scheduledAt?: string;
      autoShare?: boolean;
      hook?: string;
      cta?: string;
      platformCaption?: { platform: SocialPlatform; caption: string };
    };

    const state = readState();
    const idx = state.assets.findIndex((a) => a.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    const asset = state.assets[idx];

    if (body.action === "delete") {
      state.assets.splice(idx, 1);
      recalcStats(state);
      writeState(state);
      return NextResponse.json({ assets: state.assets, stats: state.stats });
    }

    if (body.action === "update_copy") {
      if (body.hook) asset.hook = body.hook.trim();
      if (body.cta) asset.cta = body.cta.trim();
      if (body.visualStyle) asset.visualStyle = body.visualStyle;
      if (Array.isArray(body.platforms) && body.platforms.length > 0) {
        asset.targetPlatforms = body.platforms;
      }
      if (body.platformCaption) {
        const { platform, caption } = body.platformCaption;
        if (asset.platformCopy[platform]) {
          asset.platformCopy[platform].caption = caption;
        }
      }
      if (body.hook && asset.beats[0]) {
        asset.beats[0].headline = body.hook.trim();
        asset.photoOverlay.headline = body.hook.trim();
      }
      if (body.cta && asset.beats[3]) {
        asset.beats[3].headline = body.cta.trim();
        asset.photoOverlay.cta = body.cta.trim();
      }
      asset.updatedAt = new Date().toISOString();
      state.assets[idx] = asset;
      writeState(state);
      return NextResponse.json({ asset, assets: state.assets });
    }

    if (body.action === "undo") {
      const history = asset.versions || [];
      if (history.length === 0) {
        return NextResponse.json(
          { error: "No previous version available to restore" },
          { status: 400 },
        );
      }
      const prev = history[0];
      asset.versions = history.slice(1);
      asset.hook = prev.hook;
      asset.cta = prev.cta;
      asset.visualStyle = prev.visualStyle;
      asset.beats = prev.beats;
      asset.photoOverlay = prev.photoOverlay;
      asset.platformCopy = prev.platformCopy;
      asset.revisionCount = Math.max(0, asset.revisionCount - 1);
      asset.updatedAt = new Date().toISOString();
      state.assets[idx] = asset;

      pushActivity(state, {
        stage: "review",
        title: `Restored previous version of "${asset.hook.slice(0, 44)}"`,
        detail: `${asset.versions.length} older version(s) remaining in undo history.`,
        status: "ok",
      });

      writeState(state);
      return NextResponse.json({
        asset,
        assets: state.assets,
        activities: state.activities,
        stats: state.stats,
      });
    }

    if (body.action === "remake") {
      const note = body.note?.trim() || "Make the hook sharper and higher contrast";
      if (note && !state.business.feedbackMemory.includes(note)) {
        state.business.feedbackMemory = [
          note,
          ...state.business.feedbackMemory,
        ].slice(0, 12);
      }

      // Snapshot current version for 10-step undo history before remaking
      const snapshot = {
        savedAt: new Date().toISOString(),
        hook: asset.hook,
        cta: asset.cta,
        visualStyle: asset.visualStyle,
        beats: structuredClone(asset.beats),
        photoOverlay: { ...asset.photoOverlay },
        platformCopy: structuredClone(asset.platformCopy),
      };
      const versions = [snapshot, ...(asset.versions || [])].slice(0, 10);

      const trend =
        state.trends.find((t) => t.id === asset.trendId) || state.trends[0];
      const secrets = getVaultSecrets(state);
      const remade = await generateContentAsset({
        business: state.business,
        trend,
        format: asset.format,
        visualStyle: body.visualStyle || asset.visualStyle,
        reviewNote: note,
        openaiApiKey: secrets.openaiApiKey,
        existingAsset: { ...asset, versions },
        primaryPhotoUrl: asset.photoOverlay.bgPhotoUrl,
        scenePhotoUrls: asset.beats
          .map((b) => b.scenePhotoUrl)
          .filter((u): u is string => Boolean(u)),
        pinterestSource: asset.pinterestSource,
      });
      remade.versions = versions;
      if (body.rating) remade.rating = body.rating;
      state.assets[idx] = remade;
      recalcStats(state);

      pushActivity(state, {
        stage: "review",
        title: `Remade creative in ${(remade.generatedInMs / 1000).toFixed(1)}s from user review`,
        detail: `Applied note: "${note}", saved to Brand DNA memory (Undo available).`,
        durationMs: remade.generatedInMs,
        status: "ok",
      });

      writeState(state);
      return NextResponse.json({
        asset: remade,
        business: state.business,
        assets: state.assets,
        activities: state.activities,
        stats: state.stats,
      });
    }

    if (body.action === "schedule") {
      ensureBackgroundScheduler();
      asset.status = "scheduled";
      asset.rating = body.rating ?? asset.rating ?? 5;
      asset.scheduledAt =
        body.scheduledAt || new Date(Date.now() + 2 * 3600 * 1000).toISOString();
      if (body.platforms?.length) asset.targetPlatforms = body.platforms;
      asset.updatedAt = new Date().toISOString();
      state.assets[idx] = asset;
      recalcStats(state);

      pushActivity(state, {
        stage: "share",
        title: `Scheduled ${asset.format === "video_reel" ? "Video Reel" : "Photo Post"} across ${asset.targetPlatforms.length} channels`,
        detail: `Slot: ${new Date(asset.scheduledAt).toLocaleString()} · "${asset.hook.slice(0, 48)}"`,
        status: "ok",
      });

      writeState(state);
      return NextResponse.json({
        asset,
        assets: state.assets,
        activities: state.activities,
        stats: state.stats,
      });
    }

    // approve or share_now
    const platforms =
      body.platforms && body.platforms.length > 0
        ? body.platforms
        : asset.targetPlatforms.filter((p) =>
            state.connections.some((c) => c.platform === p && c.connected),
          );

    asset.rating = body.rating ?? asset.rating ?? 5;
    if (body.note?.trim()) {
      asset.reviewNotes.unshift({
        id: crypto.randomUUID(),
        note: body.note.trim(),
        rating: asset.rating,
        createdAt: new Date().toISOString(),
        applied: true,
      });
    }

    const shouldAutoShare =
      body.action === "share_now" ||
      body.autoShare === true ||
      state.business.autoShareOnApprove;

    if (shouldAutoShare) {
      const secrets = getVaultSecrets(state);
      const receipts = await autoShareAsset({
        asset,
        platforms: platforms.length ? platforms : asset.targetPlatforms,
        connections: state.connections,
        secrets,
      });
      asset.publishReceipts = receipts;
      const okCount = receipts.filter((r) => r.status === "published").length;
      asset.status = okCount > 0 ? "published" : "failed";
      asset.publishedAt = new Date().toISOString();
      asset.metrics = seedInitialMetrics(asset);
      asset.updatedAt = new Date().toISOString();
      state.assets[idx] = asset;
      recalcStats(state);

      pushActivity(state, {
        stage: "share",
        title: `Auto-shared to ${okCount}/${receipts.length} social platforms`,
        detail: `${receipts.map((r) => r.platform).join(", ")} · "${asset.hook.slice(0, 44)}"`,
        status: okCount > 0 ? "ok" : "error",
      });
    } else {
      asset.status = "approved";
      asset.updatedAt = new Date().toISOString();
      state.assets[idx] = asset;
      recalcStats(state);

      pushActivity(state, {
        stage: "review",
        title: `Approved ${asset.format === "video_reel" ? "Video Reel" : "Photo Post"} (${asset.rating}/5)`,
        detail: `Ready for scheduled dispatch: "${asset.hook.slice(0, 52)}"`,
        status: "ok",
      });
    }

    writeState(state);
    return NextResponse.json({
      asset,
      assets: state.assets,
      activities: state.activities,
      stats: state.stats,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Review action failed" },
      { status: 500 },
    );
  }
  });
}
