import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import {
  getVaultSecrets,
  pushActivity,
  readState,
  recalcStats,
  writeState,
} from "@/lib/store";
import { autoShareAsset, seedInitialMetrics } from "@/lib/publishers";

export async function POST() {
  return withRequestWorkspace(async () => {
    const state = readState();
  const secrets = getVaultSecrets(state);
  const pending = state.assets.filter(
    (a) => a.status === "awaiting_review" || a.status === "approved",
  );

  let sharedAssets = 0;
  let totalChannels = 0;

  for (const asset of pending) {
    const activeTargets = asset.targetPlatforms.filter((p) =>
      state.connections.some((c) => c.platform === p && c.connected),
    );
    const platforms = activeTargets.length ? activeTargets : asset.targetPlatforms;
    const receipts = await autoShareAsset({
      asset,
      platforms,
      connections: state.connections,
      secrets,
    });
    asset.publishReceipts = receipts;
    asset.rating = asset.rating ?? 5;
    asset.status = receipts.some((r) => r.status === "published")
      ? "published"
      : "failed";
    asset.publishedAt = new Date().toISOString();
    asset.metrics = seedInitialMetrics(asset);
    asset.updatedAt = new Date().toISOString();
    sharedAssets += 1;
    totalChannels += receipts.filter((r) => r.status === "published").length;
  }

  recalcStats(state);
  if (sharedAssets > 0) {
    pushActivity(state, {
      stage: "share",
      title: `Batch Auto-Share dispatched ${sharedAssets} assets`,
      detail: `Published across ${totalChannels} platform endpoints automatically.`,
      status: "ok",
    });
  }

  writeState(state);
  return NextResponse.json({
    sharedAssets,
    totalChannels,
    assets: state.assets,
    activities: state.activities,
    stats: state.stats,
  });
  });
}
