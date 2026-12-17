import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { withRequestWorkspace } from "@/lib/auth";
import { pushActivity, readState, writeState } from "@/lib/store";
import type { ContentAsset, SocialPlatform } from "@/lib/types";
import {
  FlowCredentialsError,
  VIDEO_AVOID,
  flowPing,
  flowVideo,
  isFlowConfigured,
  motionPrompt,
  type FlowAspect,
} from "@/lib/social-growth/flow-engine";
import {
  MissingCredentialsError,
  generateImage,
  isElevenLabsConfigured,
  isGatewayConfigured,
  isOpenAiConfigured,
  textToSpeech,
  type ImageSize,
} from "@/lib/social-growth/gateway-ai";
import {
  auditContentAsset,
  buildSceneMotionDirections,
  listAvailablePlaybooks,
  runEditorialChecks,
  stripAiTellWords,
} from "@/lib/social-growth/copy-editor";

export const runtime = "nodejs";

interface GeneratedMediaMeta {
  imageUrl?: string;
  videoUrl?: string;
  voiceoverUrl?: string;
  sceneVideoUrls?: Record<number, string>;
  lastEngine?: string;
  updatedAt?: string;
}

type AssetWithGeneratedMedia = ContentAsset & {
  aiGeneratedMedia?: GeneratedMediaMeta;
};

const requestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ping_flow"),
  }),
  z.object({
    action: z.literal("audit_asset"),
    assetId: z.string().min(1),
    applyPolish: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("generate_media"),
    assetId: z.string().min(1),
    kind: z.enum(["image", "video", "voice"]),
    beatIndex: z.number().int().min(0).max(10).optional(),
    prompt: z.string().max(3900).optional(),
    aspect: z.enum(["1:1", "4:5", "2:3", "9:16", "16:9"]).optional(),
    voiceId: z.string().max(120).optional(),
  }),
]);

function sanitizeSegment(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80) || "asset";
}

function saveGeneratedFile(
  assetId: string,
  filename: string,
  bytes: Buffer,
): { absPath: string; publicUrl: string } {
  const safeId = sanitizeSegment(assetId);
  const safeName = filename.replace(/[^A-Za-z0-9._-]/g, "");
  const rootDir = path.resolve(process.cwd(), "public", "generated");
  const targetDir = path.resolve(rootDir, safeId);
  if (!targetDir.startsWith(rootDir + path.sep) && targetDir !== rootDir) {
    throw new Error("Invalid generated media path");
  }
  fs.mkdirSync(targetDir, { recursive: true });
  const absPath = path.join(targetDir, safeName);
  fs.writeFileSync(absPath, bytes);
  return {
    absPath,
    publicUrl: `/api/generated/${safeId}/${safeName}`,
  };
}

function resolveLocalPublicImage(url?: string | null): string | null {
  if (!url || !url.startsWith("/")) return null;
  const normalized = url.startsWith("/api/generated/")
    ? `/generated/${url.slice("/api/generated/".length)}`
    : url;
  const publicRoot = path.resolve(process.cwd(), "public");
  const candidate = path.resolve(publicRoot, normalized.replace(/^\/+/, ""));
  if (!candidate.startsWith(publicRoot + path.sep)) return null;
  return fs.existsSync(candidate) ? candidate : null;
}

function isSafeRemoteImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function resolveStartFrame(
  url?: string | null,
): Promise<string | Buffer | null> {
  const local = resolveLocalPublicImage(url);
  if (local) return local;
  if (!url || !isSafeRemoteImageUrl(url)) return null;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (contentType && !contentType.toLowerCase().startsWith("image/")) {
      return null;
    }
    const lenHeader = Number(res.headers.get("content-length") || "0");
    if (lenHeader > 12 * 1024 * 1024) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 12 * 1024 * 1024) return null;
    return buf;
  } catch {
    return null;
  }
}

function alignBeatsToWords(
  beats: ContentAsset["beats"],
  captionWords: Array<{ word: string; startMs: number; endMs: number }>,
  totalDurationSec: number,
): ContentAsset["beats"] {
  if (!beats.length || !captionWords.length) return beats;
  const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
  const normWords = captionWords.map((w) => norm(w.word));
  const totalEndSec = Math.max(
    totalDurationSec,
    (captionWords[captionWords.length - 1]?.endMs || 0) / 1000,
  );

  let ptr = 0;
  const startIndices: number[] = beats.map((b, i) => {
    if (i === 0) {
      ptr = Math.min(normWords.length - 1, 1);
      return 0;
    }
    const key = (b.narration || "")
      .split(/\s+/)
      .map(norm)
      .filter(Boolean)
      .slice(0, 2);
    let found = -1;
    if (key.length > 0) {
      for (let k = ptr; k < normWords.length; k++) {
        if (
          normWords[k] === key[0] &&
          (key.length < 2 || normWords[k + 1] === key[1])
        ) {
          found = k;
          break;
        }
      }
    }
    if (found < 0) {
      found = Math.min(
        normWords.length - 1,
        Math.max(ptr, Math.round((i * normWords.length) / beats.length)),
      );
    }
    ptr = Math.min(normWords.length - 1, found + 1);
    return found;
  });

  return beats.map((b, i) => {
    const startIdx = startIndices[i];
    const nextIdx =
      i + 1 < beats.length
        ? Math.max(startIdx, startIndices[i + 1])
        : captionWords.length;
    const slice = captionWords.slice(startIdx, nextIdx);
    const startSec =
      i === 0
        ? 0
        : Number(((captionWords[startIdx]?.startMs ?? 0) / 1000).toFixed(2));
    const endSec =
      i + 1 < beats.length
        ? Number(
            (
              (captionWords[nextIdx]?.startMs ??
                captionWords[Math.max(0, nextIdx - 1)]?.endMs ??
                totalEndSec * 1000) / 1000
            ).toFixed(2),
          )
        : Number(totalEndSec.toFixed(2));
    return {
      ...b,
      startSec,
      endSec: Math.max(startSec, endSec),
      captionWords: slice.length > 0 ? slice : b.captionWords,
    };
  });
}

function aspectToImageSize(aspect: string): ImageSize {
  if (aspect === "9:16") return "9:16";
  if (aspect === "4:5") return "4:5";
  if (aspect === "2:3") return "2:3";
  if (aspect === "16:9") return "16:9";
  return "1024x1024";
}

function aspectToFlowAspect(aspect: string): FlowAspect {
  if (aspect === "9:16") return "9:16";
  if (aspect === "4:5") return "4:5";
  if (aspect === "2:3") return "2:3";
  if (aspect === "16:9") return "16:9";
  return "1:1";
}

export async function GET() {
  return withRequestWorkspace(async () => {
    const flowConfigured = isFlowConfigured();
  const gatewayConfigured = isGatewayConfigured();
  const openaiConfigured = isOpenAiConfigured();
  const elevenlabsConfigured = isElevenLabsConfigured();
  const playbooks = listAvailablePlaybooks();

  return NextResponse.json({
    ok: true,
    flowConfigured,
    gatewayConfigured,
    openaiConfigured,
    elevenlabsConfigured,
    availablePlaybooks: playbooks.filter((p) => p.exists).map((p) => p.name),
    playbooks,
    capabilities: {
      canGenerateImages: flowConfigured || gatewayConfigured || openaiConfigured,
      canGenerateVideo: flowConfigured,
      canGenerateVoice: gatewayConfigured || elevenlabsConfigured,
      canRunEditorialAudit: true,
      imagePipeline: flowConfigured
        ? ["google_flow", "openai_gpt_image_1"]
        : ["openai_gpt_image_1"],
      ttsModel: process.env.TTS_MODEL || "eleven_v4",
    },
    videoAvoid: VIDEO_AVOID,
  });
  });
}

export async function POST(req: Request) {
  return withRequestWorkspace(async () => {
    try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = requestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid request payload",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const body = parsed.data;

    // ------------------------------------------------------------------ ping_flow
    if (body.action === "ping_flow") {
      if (!isFlowConfigured()) {
        return NextResponse.json({
          ok: false,
          status: "needs_credentials",
          missing: ["flowApiUrl", "flowApiKey"],
          message:
            "Google Flow Automator is not configured yet. Add flowApiUrl and flowApiKey in Connections Vault or set FLOW_API_URL and FLOW_API_KEY.",
        });
      }

      const ping = await flowPing();
      return NextResponse.json({
        ok: true,
        status: "connected",
        latencyMs: ping.ms,
        ms: ping.ms,
        worker: ping.worker,
      });
    }

    // Load state & asset for audit_asset / generate_media
    const state = readState();
    const assetIdx = state.assets.findIndex((a) => a.id === body.assetId);
    if (assetIdx === -1) {
      return NextResponse.json(
        { ok: false, error: `Asset not found: ${body.assetId}` },
        { status: 404 },
      );
    }

    const asset = state.assets[assetIdx] as AssetWithGeneratedMedia;

    // ------------------------------------------------------------------ audit_asset
    if (body.action === "audit_asset") {
      const report = auditContentAsset(asset, state.business);
      let finalCheck = report.check;

      if (body.applyPolish) {
        asset.hook = report.polished.hook;
        asset.headline = report.polished.headline;
        asset.subheadline = report.polished.subheadline;
        asset.cta = report.polished.cta;
        asset.photoOverlay.headline = report.polished.onImageHeadline;
        asset.photoOverlay.subline = report.polished.onImageSubline;
        asset.photoOverlay.cta = report.polished.cta;

        const platforms = Object.keys(
          report.polished.platformCopy,
        ) as SocialPlatform[];
        for (const platform of platforms) {
          if (asset.platformCopy[platform]) {
            asset.platformCopy[platform].caption =
              report.polished.platformCopy[platform].caption;
            asset.platformCopy[platform].hashtags =
              report.polished.platformCopy[platform].hashtags;
          }
        }

        if (asset.beats.length > 0) {
          asset.beats = asset.beats.map((b, i) => ({
            ...b,
            headline: report.polished.beats[i]?.headline || b.headline,
            subline: report.polished.beats[i]?.subline || b.subline,
            narration: report.polished.beats[i]?.narration || b.narration,
          }));
        }

        finalCheck = runEditorialChecks(asset);
        asset.editorialScore = finalCheck.score;
        asset.editorialIssues = finalCheck.issues.map((iss) => iss.message);
        asset.updatedAt = new Date().toISOString();
        state.assets[assetIdx] = asset;
        pushActivity(state, {
          stage: "review",
          title: `Editorial audit polished "${asset.hook.slice(0, 44)}"`,
          detail: `Score ${report.check.score}/100 → ${finalCheck.score}/100 · Applied AI-tell cleanup & platform gates.`,
          status: "ok",
        });
        writeState(state);
      }

      return NextResponse.json({
        ok: true,
        assetId: asset.id,
        format: asset.format,
        passed: finalCheck.passed,
        score: finalCheck.score,
        summary: finalCheck.summary,
        issues: finalCheck.issues,
        metrics: finalCheck.metrics,
        motionDirections: report.motionDirections,
        polished: report.polished,
        applied: Boolean(body.applyPolish),
        ...(body.applyPolish ? { beforePolish: report.check, asset } : {}),
      });
    }

    // ------------------------------------------------------------------ generate_media
    const { kind } = body;
    const stamp = Date.now();
    const beatIdx = Math.min(
      Math.max(0, body.beatIndex ?? 0),
      Math.max(0, asset.beats.length - 1),
    );
    const beat = asset.beats[beatIdx];

    if (kind === "image") {
      if (!isFlowConfigured() && !isGatewayConfigured() && !isOpenAiConfigured()) {
        return NextResponse.json({
          ok: false,
          status: "needs_credentials",
          kind: "image",
          missing: ["flowApiUrl", "flowApiKey", "aiGatewayUrl", "openaiApiKey"],
          message:
            "Live image generation requires Google Flow Automator (flowApiUrl/flowApiKey), AI Gateway (aiGatewayUrl), or an OpenAI API key (openaiApiKey) in Vault or env.",
        });
      }

      const defaultPrompt =
        asset.format === "video_reel"
          ? [
              `Vertical 9:16 documentary still photograph for ${state.business.name} (${state.business.industry}): ${beat?.headline || asset.headline}.`,
              `Offer context: ${state.business.offer}.`,
              "Single frame (never a collage or grid), realistic natural light, calm settled finished state, subject centered with generous clean negative space top and bottom, no screens showing UI, any hands resting naturally, strictly no text, letters, logos, or watermarks.",
            ].join(" ")
          : [
              `Editorial ${body.aspect || asset.aspectRatio} commercial photograph for ${state.business.name} (${state.business.industry}): ${asset.photoOverlay.headline || asset.headline}.`,
              `Product world: ${state.business.offer}.`,
              `Color accents inspired by ${state.business.brandColors.accent}.`,
              "One clear hero subject in the central safe zone, natural studio lighting, clean negative space in top third and bottom-right corner, realistic textures, strictly no watermarks, fake reviews, or distorted text.",
            ].join(" ");

      const prompt = (body.prompt || defaultPrompt).trim();
      const size = aspectToImageSize(body.aspect || asset.aspectRatio);
      const generated = await generateImage(prompt, size);
      const { publicUrl } = saveGeneratedFile(
        asset.id,
        `image-${stamp}.${generated.ext}`,
        generated.buffer,
      );

      if (
        asset.format !== "video_reel" ||
        body.beatIndex === undefined ||
        beatIdx === 0
      ) {
        asset.photoOverlay.bgPhotoUrl = publicUrl;
      }
      if (asset.beats.length > 0 && asset.beats[beatIdx]) {
        asset.beats[beatIdx].scenePhotoUrl = publicUrl;
      }
      asset.aiGeneratedMedia = {
        ...(asset.aiGeneratedMedia || {}),
        imageUrl: publicUrl,
        lastEngine: generated.engine,
        updatedAt: new Date().toISOString(),
      };
      asset.updatedAt = new Date().toISOString();
      state.assets[assetIdx] = asset;

      pushActivity(state, {
        stage: "factory",
        title: `Generated AI image via ${generated.engine === "flow" ? "Google Flow" : "OpenAI gpt-image-1"}`,
        detail: `Saved to ${publicUrl} for "${asset.hook.slice(0, 48)}".`,
        status: "ok",
      });
      writeState(state);

      return NextResponse.json({
        ok: true,
        status: "ok",
        kind: "image",
        assetId: asset.id,
        url: publicUrl,
        mediaUrl: publicUrl,
        engine: generated.engine,
        provider: generated.provider,
        mimeType: generated.mimeType,
        costUsd: generated.costUsd,
        warnings: generated.warnings,
        asset,
      });
    }

    if (kind === "video") {
      if (!isFlowConfigured()) {
        return NextResponse.json({
          ok: false,
          status: "needs_credentials",
          kind: "video",
          missing: ["flowApiUrl", "flowApiKey"],
          message:
            "Veo motion video generation requires Google Flow Automator credentials (flowApiUrl & flowApiKey) in Vault or env.",
        });
      }

      const startFrame =
        (await resolveStartFrame(beat?.scenePhotoUrl)) ||
        (await resolveStartFrame(asset.photoOverlay.bgPhotoUrl));

      const directions = buildSceneMotionDirections(asset.beats, {
        businessName: state.business.name,
        industry: state.business.industry,
        tone: state.business.tone,
        fallbackSubject: asset.headline || asset.hook,
      });
      const sceneDir = directions[beatIdx] || directions[0];
      const finalPrompt = body.prompt
        ? motionPrompt(sceneDir.visualPrompt, body.prompt)
        : sceneDir.fullFlowPrompt;

      const clip = await flowVideo(startFrame, finalPrompt, {
        aspect: aspectToFlowAspect(body.aspect || "9:16"),
      });

      const { publicUrl } = saveGeneratedFile(
        asset.id,
        `video-scene${beatIdx + 1}-${stamp}.mp4`,
        clip.mp4,
      );

      asset.aiVideoUrl = publicUrl;
      if (asset.beats.length > 0 && asset.beats[beatIdx]) {
        asset.beats[beatIdx].sceneVideoUrl = publicUrl;
      }
      asset.aiGeneratedMedia = {
        ...(asset.aiGeneratedMedia || {}),
        videoUrl: publicUrl,
        sceneVideoUrls: {
          ...(asset.aiGeneratedMedia?.sceneVideoUrls || {}),
          [beatIdx]: publicUrl,
        },
        lastEngine: "flow",
        updatedAt: new Date().toISOString(),
      };
      asset.updatedAt = new Date().toISOString();
      state.assets[assetIdx] = asset;

      pushActivity(state, {
        stage: "factory",
        title: `Filmed Veo motion clip (scene ${beatIdx + 1}) via Google Flow`,
        detail: `Saved to ${publicUrl} for "${asset.hook.slice(0, 48)}".`,
        status: "ok",
      });
      writeState(state);

      return NextResponse.json({
        ok: true,
        status: "ok",
        kind: "video",
        assetId: asset.id,
        beatIndex: beatIdx,
        url: publicUrl,
        mediaUrl: publicUrl,
        engine: "flow",
        costUsd: clip.costUsd,
        warnings: clip.warnings,
        jobId: clip.jobId,
        motionPrompt: finalPrompt,
        asset,
      });
    }

    // kind === "voice"
    if (!isGatewayConfigured() && !isElevenLabsConfigured()) {
      return NextResponse.json({
        ok: false,
        status: "needs_credentials",
        kind: "voice",
        missing: ["elevenlabsApiKey", "aiGatewayUrl"],
        message:
          "ElevenLabs eleven_v4 voiceover generation requires elevenlabsApiKey or aiGatewayUrl in Vault or env.",
      });
    }

    const rawScript =
      body.prompt ||
      asset.beats
        .map((b) => b.narration)
        .filter(Boolean)
        .join(" ") ||
      `${asset.hook}. ${asset.subheadline}. ${asset.cta}.`;

    const cleanScript = stripAiTellWords(rawScript)
      .replace(/#[A-Za-z0-9_]+/g, "")
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    const tts = await textToSpeech(cleanScript, { voiceId: body.voiceId });
    const { publicUrl } = saveGeneratedFile(
      asset.id,
      `voice-${stamp}.mp3`,
      tts.mp3,
    );

    if (asset.beats.length > 0 && tts.captionWords.length > 0) {
      const totalDuration =
        tts.durationSec > 0 ? tts.durationSec : asset.durationSec;
      asset.beats = alignBeatsToWords(
        asset.beats,
        tts.captionWords,
        totalDuration,
      );
      if (tts.durationSec > 0) {
        asset.durationSec = Math.max(4, Math.round(tts.durationSec));
      }
    }

    asset.voiceAudioUrl = publicUrl;
    asset.aiGeneratedMedia = {
      ...(asset.aiGeneratedMedia || {}),
      voiceoverUrl: publicUrl,
      lastEngine: tts.model,
      updatedAt: new Date().toISOString(),
    };
    asset.updatedAt = new Date().toISOString();
    state.assets[assetIdx] = asset;

    pushActivity(state, {
      stage: "factory",
      title: `Recorded ${tts.model} voiceover (${tts.durationSec.toFixed(1)}s)`,
      detail: `Saved to ${publicUrl} with ${tts.words.length} aligned caption words.`,
      status: "ok",
    });
    writeState(state);

    return NextResponse.json({
      ok: true,
      status: "ok",
      kind: "voice",
      assetId: asset.id,
      url: publicUrl,
      mediaUrl: publicUrl,
      engine: "elevenlabs",
      provider: tts.provider,
      model: tts.model,
      durationSec: tts.durationSec,
      wordCount: tts.words.length,
      costUsd: tts.costUsd,
      captionWords: tts.captionWords,
      asset,
    });
  } catch (err) {
    if (
      err instanceof FlowCredentialsError ||
      err instanceof MissingCredentialsError
    ) {
      return NextResponse.json({
        ok: false,
        status: "needs_credentials",
        missing: err instanceof MissingCredentialsError ? err.missing : ["flowApiUrl", "flowApiKey"],
        message: err.message,
      });
    }

    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "AI engine request failed",
      },
      { status: 500 },
    );
  }
  });
}
