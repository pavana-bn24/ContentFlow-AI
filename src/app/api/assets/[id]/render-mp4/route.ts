import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import { pushActivity, readState, writeState } from "@/lib/store";
import { assembleReelMp4, resolveFfmpegPath } from "@/lib/video-assembler";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withRequestWorkspace(async () => {
    try {
    const { id } = await context.params;
    const state = readState();
    const idx = state.assets.findIndex((a) => a.id === id);
    if (idx === -1) {
      return NextResponse.json({ ok: false, error: "Asset not found" }, { status: 404 });
    }

    if (!resolveFfmpegPath()) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "FFmpeg encoder binary not installed yet. Run npm install ffmpeg-static.",
        },
        { status: 503 },
      );
    }

    const started = Date.now();
    const asset = state.assets[idx];
    const rendered = await assembleReelMp4({
      asset,
      business: state.business,
    });

    asset.renderedMp4Url = rendered.publicUrl;
    asset.updatedAt = new Date().toISOString();
    state.assets[idx] = asset;

    const elapsedMs = Date.now() - started;
    pushActivity(state, {
      stage: "factory",
      title: `Rendered 1080x1920 H.264 MP4 (${(rendered.sizeBytes / 1024 / 1024).toFixed(2)} MB)`,
      detail: `${rendered.sourceMode === "flow_veo" ? "Flow Veo clip" : "Pinterest scene montage"} + burned captions + audio → ${rendered.publicUrl}`,
      durationMs: elapsedMs,
      status: "ok",
    });

    writeState(state);

    return NextResponse.json({
      ok: true,
      mp4Url: rendered.publicUrl,
      sizeBytes: rendered.sizeBytes,
      durationSec: rendered.durationSec,
      encoder: rendered.encoder,
      sourceMode: rendered.sourceMode,
      elapsedMs,
      asset,
      assets: state.assets,
      activities: state.activities,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "HD MP4 render failed",
      },
      { status: 500 },
    );
  }
  });
}
