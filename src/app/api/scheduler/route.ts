import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import {
  ensureBackgroundScheduler,
  processDueScheduledAssets,
} from "@/lib/scheduler";
import { readState } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return withRequestWorkspace(async (workspaceId) => {
    ensureBackgroundScheduler();
    const tick = await processDueScheduledAssets({ workspaceId });
    const state = readState(workspaceId);
    return NextResponse.json({
      ok: true,
      schedulerActive: true,
      workspaceId,
      ...tick,
      assets: tick.publishedIds.length > 0 ? state.assets : undefined,
      activities: tick.publishedIds.length > 0 ? state.activities : undefined,
      stats: state.stats,
    });
  });
}

export async function POST(req: Request) {
  return withRequestWorkspace(async (workspaceId) => {
    ensureBackgroundScheduler();
    const body = (await req.json().catch(() => ({}))) as {
      forceAllScheduled?: boolean;
    };
    const tick = await processDueScheduledAssets({
      forceAllScheduled: Boolean(body.forceAllScheduled),
      workspaceId,
    });
    const state = readState(workspaceId);
    return NextResponse.json({
      ok: true,
      schedulerActive: true,
      workspaceId,
      ...tick,
      assets: state.assets,
      activities: state.activities,
      stats: state.stats,
    });
  });
}
