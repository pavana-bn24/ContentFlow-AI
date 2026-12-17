/**
 * Autonomous Background Scheduled Auto-Poster Worker (Multi-Workspace Aware).
 * Scans every active workspace (or a targeted workspace) for `status === "scheduled"`
 * assets whose `scheduledAt <= now`, dispatches them through the real multi-platform
 * publisher engine, and records delivery receipts.
 */
import { dbListAllWorkspaceIds } from "./db";
import { autoShareAsset, seedInitialMetrics } from "./publishers";
import { getVaultSecrets, pushActivity, readState, writeState } from "./store";

export interface SchedulerTickResult {
  checkedAt: string;
  dueCount: number;
  publishedIds: string[];
  upcomingCount: number;
  nextDueAt: string | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __contentflowSchedulerTimer: ReturnType<typeof setInterval> | undefined;
  // eslint-disable-next-line no-var
  var __contentflowSchedulerRunning: boolean | undefined;
}

export async function processDueScheduledAssets(options?: {
  forceAllScheduled?: boolean;
  workspaceId?: string;
}): Promise<SchedulerTickResult> {
  const nowMs = Date.now();
  const checkedAt = new Date(nowMs).toISOString();

  if (globalThis.__contentflowSchedulerRunning) {
    const state = readState(options?.workspaceId);
    const upcoming = state.assets
      .filter((a) => a.status === "scheduled" && a.scheduledAt)
      .sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!));
    return {
      checkedAt,
      dueCount: 0,
      publishedIds: [],
      upcomingCount: upcoming.length,
      nextDueAt: upcoming[0]?.scheduledAt || null,
    };
  }

  globalThis.__contentflowSchedulerRunning = true;
  try {
    const workspaceIds = options?.workspaceId
      ? [options.workspaceId]
      : await dbListAllWorkspaceIds();

    let totalDue = 0;
    const publishedIds: string[] = [];
    const allUpcoming: Array<{ scheduledAt: string }> = [];

    for (const wsId of workspaceIds) {
      const state = readState(wsId);
      const dueAssets = state.assets.filter((a) => {
        if (a.status !== "scheduled") return false;
        if (options?.forceAllScheduled) return true;
        if (!a.scheduledAt) return false;
        const schedMs = Date.parse(a.scheduledAt);
        return Number.isFinite(schedMs) && schedMs <= nowMs;
      });

      totalDue += dueAssets.length;

      if (dueAssets.length > 0) {
        const secrets = getVaultSecrets(state);
        let wsPublished = 0;

        for (const asset of dueAssets) {
          const receipts = await autoShareAsset({
            asset,
            platforms: asset.targetPlatforms,
            connections: state.connections,
            secrets,
          });
          asset.publishReceipts = receipts;
          asset.status = "published";
          asset.publishedAt = new Date().toISOString();
          asset.updatedAt = asset.publishedAt;
          asset.metrics = seedInitialMetrics(asset);
          publishedIds.push(asset.id);
          wsPublished++;

          const liveCount = receipts.filter(
            (r) => r.mode === "live" && r.status === "published",
          ).length;
          pushActivity(state, {
            stage: "share",
            title: `Auto-posted scheduled "${asset.hook.slice(0, 40)}"`,
            detail: `Fired on schedule across ${receipts.length} channels (${liveCount} live API, ${receipts.length - liveCount} studio auto).`,
            status: "ok",
          });
        }

        state.stats.autoSharedCount += wsPublished;
        writeState(state, wsId);
      }

      for (const a of state.assets) {
        if (a.status === "scheduled" && a.scheduledAt) {
          allUpcoming.push({ scheduledAt: a.scheduledAt });
        }
      }
    }

    allUpcoming.sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));

    return {
      checkedAt,
      dueCount: totalDue,
      publishedIds,
      upcomingCount: allUpcoming.length,
      nextDueAt: allUpcoming[0]?.scheduledAt || null,
    };
  } finally {
    globalThis.__contentflowSchedulerRunning = false;
  }
}

export function ensureBackgroundScheduler(): void {
  if (globalThis.__contentflowSchedulerTimer) return;
  globalThis.__contentflowSchedulerTimer = setInterval(() => {
    processDueScheduledAssets().catch(() => {
      // Non-fatal background tick
    });
  }, 20_000);
  if (typeof globalThis.__contentflowSchedulerTimer.unref === "function") {
    globalThis.__contentflowSchedulerTimer.unref();
  }
}
