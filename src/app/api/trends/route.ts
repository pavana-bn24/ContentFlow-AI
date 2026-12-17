import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import { pushActivity, readState, writeState } from "@/lib/store";
import { runLiveTrendIntelligence } from "@/lib/intelligence";

export async function POST() {
  return withRequestWorkspace(async () => {
    const startedAt = Date.now();
  const state = readState();
  const trends = await runLiveTrendIntelligence(state.business);
  const durationMs = Date.now() - startedAt;

  state.trends = trends;
  const liveCount = trends.filter((t) => t.isLiveFeed).length;

  pushActivity(state, {
    stage: "trends",
    title: `Live Trend Intelligence scanned ${trends.length} market signals`,
    detail: `${liveCount > 0 ? `${liveCount} live News/Reddit/Trends feeds + ` : ""}${trends.length - liveCount} viral blueprints matched to ${state.business.name}.`,
    durationMs,
    status: "ok",
  });

  writeState(state);
  return NextResponse.json({
    trends,
    durationMs,
    activities: state.activities,
  });
  });
}
