/**
 * Google Flow Automator MCP JSON-RPC client (zero native deps — no sharp).
 * Ported from social-growth-ref/web/src/lib/flow.ts for ContentFlow OS.
 *
 * Reads `flowApiUrl` and `flowApiKey` from the AES-256-GCM encrypted vault
 * (`readState().encryptedVault` via `openSecret`), with fallback to
 * `FLOW_API_URL` and `FLOW_API_KEY` environment variables.
 */
import fs from "node:fs";
import { openSecret } from "@/lib/crypto";
import { readState } from "@/lib/store";

export type FlowAspect = "1:1" | "4:5" | "3:4" | "2:3" | "9:16" | "16:9";

export interface FlowConfig {
  apiUrl: string;
  apiKey: string;
}

export interface FlowConfigOverrides {
  apiUrl?: string;
  apiKey?: string;
}

export interface FlowPingResult {
  ok: true;
  ms: number;
  worker: string;
}

export interface FlowImageOptions extends FlowConfigOverrides {
  onWait?: (sec: number, progress: string) => void;
  timeoutMs?: number;
  pollIntervalMs?: number;
}

export interface FlowImageResult {
  buffer: Buffer;
  /** Raw image buffer (kept as `png` alias for parity with social-growth callers; check `mimeType`/`ext` for exact format). */
  png: Buffer;
  mimeType: "image/png" | "image/webp" | "image/jpeg";
  ext: "png" | "webp" | "jpg";
  costUsd: number;
  warnings: string[];
  jobId: string;
}

export interface FlowVideoOptions extends FlowConfigOverrides {
  aspect?: FlowAspect;
  refs?: Buffer[];
  refNote?: string;
  onWait?: (sec: number, progress: string) => void;
  timeoutMs?: number;
  pollIntervalMs?: number;
}

export interface FlowVideoResult {
  mp4: Buffer;
  costUsd: number;
  warnings: string[];
  jobId: string;
}

interface FlowJobPayload {
  id: string;
  status: string;
  progress?: string;
  error?: string;
  warnings?: string[];
  links?: string[];
}

export class FlowCredentialsError extends Error {
  readonly code = "FLOW_CREDENTIALS_MISSING";
  constructor(
    message = "Google Flow Automator is not configured: add flowApiUrl and flowApiKey in Vault or set FLOW_API_URL and FLOW_API_KEY.",
  ) {
    super(message);
    this.name = "FlowCredentialsError";
  }
}

export const VIDEO_AVOID = [
  "morphing",
  "objects appearing or disappearing",
  "objects duplicating",
  "changing number of items",
  "shape-shifting products",
  "warped surfaces",
  "deformed hands",
  "extra fingers",
  "content changing on screens",
  "flickering",
  "sudden scene changes",
  "fast camera movement",
  "slow motion",
  "distorted faces",
  "text",
  "subtitles",
  "watermark",
].join(", ");

/**
 * Motion direction wrapper for one reel scene: action first, then documentary
 * camera style and continuity, then explicit avoidance list.
 */
export function motionPrompt(visual: string, motion = ""): string {
  const cleanVisual = visual.trim() || "the product scene in the frame";
  const action =
    motion.trim() ||
    `Slow, steady push-in on this scene: ${cleanVisual}. Only gentle natural life: soft light changes, slight fabric movement, background softly out of focus.`;

  return [
    action,
    `Scene context: ${cleanVisual}.`,
    "Style: real documentary footage filmed on a tripod or slider with a cinema camera, calm and unhurried, natural skin tones and textures, real-world physics, real-time speed, shallow depth of field.",
    "Continuity: the whole shot is the same moment as the provided image. Every object stays where it is, the same number of items stays in frame, and shapes, sizes, colours and printed designs never change. People stay in place and only move a little (breathing, blinking, a soft smile). Hands stay still.",
    "No text, letters, captions, signs with words, logos or watermarks. No dialogue, no music, no lip-sync.",
    `Avoid: ${VIDEO_AVOID}.`,
  ].join(" ");
}

/** Detect image MIME type from magic header bytes (zero native deps). */
export function detectImageMime(
  buf: Buffer,
): "image/png" | "image/webp" | "image/jpeg" {
  if (
    buf.length >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }
  return "image/jpeg";
}

export function mimeToExt(
  mimeType: "image/png" | "image/webp" | "image/jpeg",
): "png" | "webp" | "jpg" {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

/**
 * Resolves Flow Automator endpoint & bearer key from encrypted vault first,
 * falling back to `FLOW_API_URL` and `FLOW_API_KEY` env variables.
 */
export function getFlowConfig(overrides?: FlowConfigOverrides): FlowConfig {
  let vaultUrl = "";
  let vaultKey = "";

  if (overrides?.apiUrl === undefined || overrides?.apiKey === undefined) {
    try {
      const vault = readState().encryptedVault || {};
      vaultUrl = openSecret(vault.flowApiUrl);
      vaultKey = openSecret(vault.flowApiKey);
    } catch {
      // Fall back cleanly to environment variables if store is unavailable
    }
  }

  const rawUrl = (
    overrides?.apiUrl !== undefined
      ? overrides.apiUrl
      : vaultUrl || process.env.FLOW_API_URL || ""
  ).trim();
  const apiKey = (
    overrides?.apiKey !== undefined
      ? overrides.apiKey
      : vaultKey || process.env.FLOW_API_KEY || ""
  ).trim();

  const normalizedUrl = rawUrl.replace(/\/+$/, "").replace(/\/mcp$/i, "");

  return {
    apiUrl: normalizedUrl,
    apiKey,
  };
}

export function isFlowConfigured(overrides?: FlowConfigOverrides): boolean {
  const cfg = getFlowConfig(overrides);
  return Boolean(cfg.apiUrl && cfg.apiKey);
}

let rpcId = 0;

function parseMcpBody(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Flow server returned an empty response");
  }
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed) as Record<string, unknown>;
  }

  // Handle SSE frames ("data: {...}")
  const dataLines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((payload) => payload && payload !== "[DONE]");

  for (let i = dataLines.length - 1; i >= 0; i--) {
    try {
      return JSON.parse(dataLines[i]) as Record<string, unknown>;
    } catch {
      // Keep scanning earlier SSE frames
    }
  }

  throw new Error(`Flow server returned unparseable MCP payload: ${trimmed.slice(0, 200)}`);
}

async function callFlowTool(
  name: string,
  args: Record<string, unknown>,
  overrides?: FlowConfigOverrides,
): Promise<string> {
  const cfg = getFlowConfig(overrides);
  if (!cfg.apiUrl || !cfg.apiKey) {
    throw new FlowCredentialsError();
  }

  const res = await fetch(`${cfg.apiUrl}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: ++rpcId,
      method: "tools/call",
      params: { name, arguments: args },
    }),
    signal: AbortSignal.timeout(120_000),
  });

  const raw = await res.text();
  if (!res.ok) {
    throw new Error(`Flow server ${res.status}: ${raw.slice(0, 200)}`);
  }

  const parsed = parseMcpBody(raw);
  const rpcError = parsed.error as { message?: string } | undefined;
  if (rpcError) {
    throw new Error(
      `Flow: ${rpcError.message || JSON.stringify(rpcError)}`,
    );
  }

  const result = parsed.result as
    | { content?: Array<{ text?: string }>; isError?: boolean }
    | undefined;
  const text = (result?.content || [])
    .map((c) => c.text || "")
    .join("\n");

  if (result?.isError) {
    throw new Error(`Flow: ${text.slice(0, 300)}`);
  }

  return text;
}

const JOB_ID_STOP_WORDS = new Set([
  "queued",
  "started",
  "created",
  "submitted",
  "pending",
  "running",
  "done",
  "failed",
  "cancelled",
  "canceled",
  "status",
  "is",
  "was",
  "id",
]);

function extractJobId(queuedText: string): string | null {
  const trimmed = queuedText.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed) as {
      id?: unknown;
      jobId?: unknown;
      job_id?: unknown;
    };
    for (const candidate of [parsed.id, parsed.jobId, parsed.job_id]) {
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }
    }
  } catch {
    // Plain text response without JSON
  }

  const pattern = /\bjob(?:[\s_-]*id)?[\s:#=]+([A-Za-z0-9_-]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(trimmed)) !== null) {
    const token = match[1];
    if (token && !JOB_ID_STOP_WORDS.has(token.toLowerCase())) {
      return token;
    }
  }

  return null;
}

async function runFlowJob(
  type: "image" | "video",
  prompt: string,
  opts: {
    aspect?: FlowAspect;
    refs?: Buffer[];
    refNote?: string;
    startFrame?: boolean;
    onWait?: (sec: number, progress: string) => void;
    timeoutMs?: number;
    pollIntervalMs?: number;
    apiUrl?: string;
    apiKey?: string;
  } = {},
): Promise<{ buf: Buffer; warnings: string[]; jobId: string }> {
  const overrides: FlowConfigOverrides = {
    apiUrl: opts.apiUrl,
    apiKey: opts.apiKey,
  };

  const refs = (opts.refs || []).slice(0, 4).map((b) => ({
    data: b.toString("base64"),
    mimeType: detectImageMime(b),
  }));

  const queued = await callFlowTool(
    "flow_generate",
    {
      type,
      prompt: prompt.slice(0, 3900),
      ...(opts.aspect ? { aspect: opts.aspect } : {}),
      ...(refs.length
        ? {
            refs,
            ref_note: opts.refNote || undefined,
            start_frame: Boolean(opts.startFrame),
          }
        : {}),
    },
    overrides,
  );

  const id = extractJobId(queued);
  if (!id) {
    throw new Error(`Flow did not return a job id: ${queued.slice(0, 200)}`);
  }

  const started = Date.now();
  const limit = opts.timeoutMs ?? (type === "video" ? 45 : 25) * 60_000;
  const pollMs = Math.max(250, opts.pollIntervalMs ?? 8_000);
  let fails = 0;

  for (;;) {
    await new Promise((r) => setTimeout(r, pollMs));
    let job: FlowJobPayload;
    try {
      const statusText = await callFlowTool("flow_job", { id }, overrides);
      job = JSON.parse(statusText) as FlowJobPayload;
      fails = 0;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof FlowCredentialsError) {
        throw e;
      }
      if (/Flow server (?:401|403)\b/i.test(msg)) {
        throw e;
      }
      if (/flow_job|not found|unknown tool|method not found/i.test(msg)) {
        throw new Error(
          `Flow Automator is out of date (missing flow_job tool). Job ${id} may still finish remotely: ${msg.slice(0, 120)}`,
        );
      }
      if (++fails >= 15 || Date.now() - started > limit) {
        throw e;
      }
      continue;
    }

    opts.onWait?.(
      Math.round((Date.now() - started) / 1000),
      job.progress || job.status,
    );

    if (job.status === "done") {
      const rawLink = job.links?.[0];
      if (!rawLink) {
        throw new Error("Flow finished but returned no download link");
      }
      const link = rawLink.startsWith("/")
        ? `${getFlowConfig(overrides).apiUrl}${rawLink}`
        : rawLink;
      const downloadRes = await fetch(link, {
        signal: AbortSignal.timeout(300_000),
      });
      if (!downloadRes.ok) {
        throw new Error(`Flow download ${downloadRes.status}`);
      }
      return {
        buf: Buffer.from(await downloadRes.arrayBuffer()),
        warnings: job.warnings || [],
        jobId: id,
      };
    }

    if (job.status === "failed" || job.status === "cancelled") {
      throw new Error(
        `Flow ${type} ${job.status}: ${job.error || "no reason given"}`,
      );
    }

    if (Date.now() - started > limit) {
      throw new Error(
        `Flow ${type} timed out after ${Math.round(limit / 60_000)} minutes (job ${id} is ${job.status}${job.progress ? `: ${job.progress}` : ""})`,
      );
    }
  }
}

/**
 * Health check against the Flow Automator MCP server (lists 1 recent job; uses zero credits).
 */
export async function flowPing(
  overrides?: FlowConfigOverrides,
): Promise<FlowPingResult> {
  const t0 = Date.now();
  const text = await callFlowTool("flow_list_jobs", { limit: 1 }, overrides);
  return {
    ok: true,
    ms: Date.now() - t0,
    worker: (text.split("\n")[0] || "Flow Automator MCP connected").slice(0, 160),
  };
}

/**
 * Generate one image via Google Flow Automator (zero per-image OpenAI bill; uses Flow credits).
 */
export async function flowImage(
  prompt: string,
  aspect: FlowAspect = "4:5",
  refs: Buffer[] = [],
  refNote = "",
  opts: FlowImageOptions = {},
): Promise<FlowImageResult> {
  const result = await runFlowJob("image", prompt, {
    aspect,
    refs,
    refNote,
    onWait: opts.onWait,
    timeoutMs: opts.timeoutMs,
    pollIntervalMs: opts.pollIntervalMs,
    apiUrl: opts.apiUrl,
    apiKey: opts.apiKey,
  });

  const mimeType = detectImageMime(result.buf);
  return {
    buffer: result.buf,
    png: result.buf,
    mimeType,
    ext: mimeToExt(mimeType),
    costUsd: 0,
    warnings: result.warnings,
    jobId: result.jobId,
  };
}

/**
 * Generate a vertical (or custom aspect) Veo motion clip via Google Flow Automator.
 * Accepts either an absolute file path or an in-memory Buffer as `startImage` (first frame).
 */
export async function flowVideo(
  startImage: string | Buffer | null,
  prompt: string,
  opts: FlowVideoOptions = {},
): Promise<FlowVideoResult> {
  const refs: Buffer[] = [];
  let hasStartFrame = false;

  if (typeof startImage === "string" && startImage.trim()) {
    const trimmedPath = startImage.trim();
    if (!fs.existsSync(trimmedPath)) {
      throw new Error(`Start frame file not found: ${trimmedPath}`);
    }
    refs.push(fs.readFileSync(trimmedPath));
    hasStartFrame = true;
  } else if (Buffer.isBuffer(startImage) && startImage.length > 0) {
    refs.push(startImage);
    hasStartFrame = true;
  }

  if (opts.refs?.length) {
    refs.push(...opts.refs);
  }

  const result = await runFlowJob("video", prompt, {
    aspect: opts.aspect || "9:16",
    refs,
    startFrame: hasStartFrame,
    refNote:
      opts.refNote ||
      (hasStartFrame ? "the first image is the first frame" : undefined),
    onWait: opts.onWait,
    timeoutMs: opts.timeoutMs,
    pollIntervalMs: opts.pollIntervalMs,
    apiUrl: opts.apiUrl,
    apiKey: opts.apiKey,
  });

  return {
    mp4: result.buf,
    costUsd: 0,
    warnings: result.warnings,
    jobId: result.jobId,
  };
}
