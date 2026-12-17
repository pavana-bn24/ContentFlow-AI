/**
 * Unified AI Asset Gateway + Direct Provider Client.
 * Ported from social-growth-ref/web/src/lib/ai.ts for ContentFlow OS.
 *
 * Supports:
 * 1. n8n AI Asset Gateway (`aiGatewayUrl` / `aiGatewayKey` from encrypted vault or `AI_GATEWAY_URL` / `AI_GATEWAY_KEY`)
 * 2. Direct OpenAI Chat JSON, Vision JSON, and `gpt-image-1` (`openaiApiKey` or `OPENAI_API_KEY`)
 * 3. Google Flow → OpenAI `gpt-image-1` fallback for images
 * 4. ElevenLabs `eleven_v4` TTS with character & word alignment (`elevenlabsApiKey` or `ELEVENLABS_API_KEY`)
 */
import { openSecret } from "@/lib/crypto";
import { readState } from "@/lib/store";
import type { CaptionWord } from "@/lib/types";
import {
  detectImageMime,
  flowImage,
  isFlowConfigured,
  mimeToExt,
  type FlowAspect,
} from "./flow-engine";

export interface AiCredentials {
  aiGatewayUrl: string;
  aiGatewayKey: string;
  openaiApiKey: string;
  elevenlabsApiKey: string;
  elevenlabsVoiceId: string;
}

export interface ChatUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
}

export type ImageSize =
  | "1024x1024"
  | "1024x1536"
  | "1536x1024"
  | "4:5"
  | "2:3"
  | "9:16"
  | "16:9";

export interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

export interface ChatJsonResult<T> {
  data: T;
  costUsd: number;
  engine: string;
  provider: "gateway" | "openai";
}

export interface GeneratedImageResult {
  buffer: Buffer;
  png: Buffer;
  mimeType: "image/png" | "image/webp" | "image/jpeg";
  ext: "png" | "webp" | "jpg";
  costUsd: number;
  engine: "flow" | "openai";
  provider: "flow" | "gateway" | "openai";
  warnings: string[];
}

export interface TtsResult {
  mp3: Buffer;
  alignment: Alignment;
  words: WordTiming[];
  captionWords: CaptionWord[];
  durationSec: number;
  costUsd: number;
  model: string;
  provider: "gateway" | "elevenlabs";
}

export class MissingCredentialsError extends Error {
  readonly code = "MISSING_CREDENTIALS";
  readonly missing: string[];

  constructor(message: string, missing: string[] = []) {
    super(message);
    this.name = "MissingCredentialsError";
    this.missing = missing;
  }
}

export function getAiCredentials(): AiCredentials {
  let vault: Record<string, string> = {};
  try {
    vault = readState().encryptedVault || {};
  } catch {
    vault = {};
  }

  return {
    aiGatewayUrl: (
      openSecret(vault.aiGatewayUrl) ||
      process.env.AI_GATEWAY_URL ||
      ""
    )
      .trim()
      .replace(/\/+$/, ""),
    aiGatewayKey: (
      openSecret(vault.aiGatewayKey) ||
      process.env.AI_GATEWAY_KEY ||
      ""
    ).trim(),
    openaiApiKey: (
      openSecret(vault.openaiApiKey) ||
      process.env.OPENAI_API_KEY ||
      ""
    ).trim(),
    elevenlabsApiKey: (
      openSecret(vault.elevenlabsApiKey) ||
      process.env.ELEVENLABS_API_KEY ||
      ""
    ).trim(),
    elevenlabsVoiceId: (
      openSecret(vault.elevenlabsVoiceId) ||
      process.env.TTS_VOICE_ID ||
      "EXAVITQu4vr4xnSDxMaL"
    ).trim(),
  };
}

export function isGatewayConfigured(): boolean {
  return Boolean(getAiCredentials().aiGatewayUrl);
}

export function isOpenAiConfigured(): boolean {
  return Boolean(getAiCredentials().openaiApiKey);
}

export function isElevenLabsConfigured(): boolean {
  return Boolean(getAiCredentials().elevenlabsApiKey);
}

async function callGateway<T>(
  body: Record<string, unknown>,
  timeoutMs = 300_000,
): Promise<T> {
  const { aiGatewayUrl, aiGatewayKey } = getAiCredentials();
  if (!aiGatewayUrl) {
    throw new MissingCredentialsError(
      "AI Gateway URL is not configured (set aiGatewayUrl in Vault or AI_GATEWAY_URL env).",
      ["aiGatewayUrl"],
    );
  }

  const res = await fetch(aiGatewayUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(aiGatewayKey ? { "x-qw-key": aiGatewayKey } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`AI gateway ${res.status}: ${text.slice(0, 300)}`);
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`AI gateway returned non-JSON: ${text.slice(0, 200)}`);
  }
}

export function parseModelJson<T>(raw: string): T {
  const withoutFence = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const cleaned = withoutFence.replace(/\s*—\s*/g, ", ").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const objIdx = cleaned.indexOf("{");
    const arrIdx = cleaned.indexOf("[");
    const isArrayFirst = arrIdx !== -1 && (objIdx === -1 || arrIdx < objIdx);
    const match = isArrayFirst
      ? cleaned.match(/\[[\s\S]*\]/)
      : cleaned.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error("Model did not return valid JSON");
    }
    return JSON.parse(match[0]) as T;
  }
}

function estimateChatCost(model: string, usage?: ChatUsage | null): number {
  const u = usage || {};
  const [pin, pout] = /mini|4o-mini/i.test(model) ? [0.25, 2] : [1.25, 10];
  return ((u.prompt_tokens || 0) * pin + (u.completion_tokens || 0) * pout) / 1e6;
}

async function executeOpenAiChatDirect(
  request: Record<string, unknown>,
  timeoutMs = 180_000,
): Promise<{ content: string; usage: ChatUsage | null }> {
  const { openaiApiKey } = getAiCredentials();
  if (!openaiApiKey) {
    throw new MissingCredentialsError(
      "OpenAI API key is not configured (set openaiApiKey in Vault or OPENAI_API_KEY env).",
      ["openaiApiKey"],
    );
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openaiApiKey}`,
    },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`OpenAI chat ${res.status}: ${text.slice(0, 300)}`);
  }

  const parsed = JSON.parse(text) as {
    choices?: Array<{ message?: { content?: string | null } }>;
    usage?: ChatUsage;
  };
  const content = parsed.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI chat returned empty content");
  }
  return { content, usage: parsed.usage || null };
}

/**
 * Structured JSON chat completion via n8n AI Asset Gateway or direct OpenAI API.
 * Retries transient failures up to 3 times.
 */
export async function chatJson<T = Record<string, unknown>>(
  system: string,
  user: string,
  opts: { model?: string; preferDirect?: boolean; maxRetries?: number } = {},
): Promise<ChatJsonResult<T>> {
  const useGateway = isGatewayConfigured() && !opts.preferDirect;
  const useDirect = isOpenAiConfigured();

  if (!useGateway && !useDirect) {
    throw new MissingCredentialsError(
      "Configure AI Gateway (aiGatewayUrl) or OpenAI API key (openaiApiKey) in Vault or environment.",
      ["aiGatewayUrl", "openaiApiKey"],
    );
  }

  const model =
    opts.model ||
    process.env.AI_TEXT_MODEL ||
    (useGateway ? "gpt-5-mini" : "gpt-4o-mini");

  const request: Record<string, unknown> = {
    model,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };

  if (/^(gpt-5|o\d)/.test(model)) {
    request.max_completion_tokens = 16000;
  } else {
    request.temperature = 0.7;
  }

  const maxAttempts = Math.max(1, opts.maxRetries ?? 3);
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (useGateway) {
        try {
          const r = await callGateway<{
            content: string | null;
            usage: ChatUsage | null;
            error: unknown;
          }>({ type: "chat", request });
          if (!r.content) {
            throw new Error(
              `Model returned no content: ${JSON.stringify(r.error).slice(0, 300)}`,
            );
          }
          return {
            data: parseModelJson<T>(r.content),
            costUsd: estimateChatCost(model, r.usage),
            engine: model,
            provider: "gateway",
          };
        } catch (gwErr) {
          if (!useDirect) throw gwErr;
          // Automatic fallback to direct OpenAI API when gateway fails
          const directModel = opts.model || process.env.AI_TEXT_MODEL || "gpt-4o-mini";
          const directReq: Record<string, unknown> = {
            ...request,
            model: directModel,
          };
          if (!/^(gpt-5|o\d)/.test(directModel)) {
            delete directReq.max_completion_tokens;
            directReq.temperature = 0.7;
          }
          const r = await executeOpenAiChatDirect(directReq);
          return {
            data: parseModelJson<T>(r.content),
            costUsd: estimateChatCost(directModel, r.usage),
            engine: directModel,
            provider: "openai",
          };
        }
      }

      const r = await executeOpenAiChatDirect(request);
      return {
        data: parseModelJson<T>(r.content),
        costUsd: estimateChatCost(model, r.usage),
        engine: model,
        provider: "openai",
      };
    } catch (e) {
      lastErr = e;
      if (e instanceof MissingCredentialsError) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (/\b(400|401|403|404)\b/.test(msg)) break;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 4000 * attempt * attempt));
      }
    }
  }

  throw new Error(
    `Chat JSON failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`.slice(
      0,
      600,
    ),
  );
}

/**
 * Vision JSON completion over one or more image buffers via n8n Gateway or direct OpenAI API.
 */
export async function visionJson<T = Record<string, unknown>>(
  system: string,
  user: string,
  images: Buffer[],
  opts: { model?: string; preferDirect?: boolean; detail?: "low" | "high" | "auto" } = {},
): Promise<ChatJsonResult<T>> {
  const useGateway = isGatewayConfigured() && !opts.preferDirect;
  const useDirect = isOpenAiConfigured();

  if (!useGateway && !useDirect) {
    throw new MissingCredentialsError(
      "Configure AI Gateway (aiGatewayUrl) or OpenAI API key (openaiApiKey) for vision analysis.",
      ["aiGatewayUrl", "openaiApiKey"],
    );
  }

  const model =
    opts.model ||
    process.env.AI_TEXT_MODEL ||
    (useGateway ? "gpt-5-mini" : "gpt-4o-mini");

  const imageBlocks = images.map((buf) => ({
    type: "image_url",
    image_url: {
      url: `data:${detectImageMime(buf)};base64,${buf.toString("base64")}`,
      detail: opts.detail || "low",
    },
  }));

  const request: Record<string, unknown> = {
    model,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: [{ type: "text", text: user }, ...imageBlocks] },
    ],
  };

  if (/^(gpt-5|o\d)/.test(model)) {
    request.max_completion_tokens = 16000;
  }

  const maxAttempts = 2;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (useGateway) {
        try {
          const r = await callGateway<{
            content: string | null;
            usage: ChatUsage | null;
            error: unknown;
          }>({ type: "chat", request });
          if (!r.content) {
            throw new Error(
              `Vision model returned no content: ${JSON.stringify(r.error).slice(0, 300)}`,
            );
          }
          return {
            data: parseModelJson<T>(r.content),
            costUsd: estimateChatCost(model, r.usage),
            engine: model,
            provider: "gateway",
          };
        } catch (gwErr) {
          if (!useDirect) throw gwErr;
          const directModel = opts.model || process.env.AI_TEXT_MODEL || "gpt-4o-mini";
          const directReq: Record<string, unknown> = {
            ...request,
            model: directModel,
          };
          if (!/^(gpt-5|o\d)/.test(directModel)) {
            delete directReq.max_completion_tokens;
          }
          const r = await executeOpenAiChatDirect(directReq);
          return {
            data: parseModelJson<T>(r.content),
            costUsd: estimateChatCost(directModel, r.usage),
            engine: directModel,
            provider: "openai",
          };
        }
      }

      const r = await executeOpenAiChatDirect(request);
      return {
        data: parseModelJson<T>(r.content),
        costUsd: estimateChatCost(model, r.usage),
        engine: model,
        provider: "openai",
      };
    } catch (e) {
      lastErr = e;
      if (e instanceof MissingCredentialsError) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (/\b(400|401|403|404)\b/.test(msg)) break;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2000 * attempt));
      }
    }
  }

  throw new Error(
    `Vision JSON failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`.slice(
      0,
      600,
    ),
  );
}

function sizeToFlowAspect(size: ImageSize): FlowAspect {
  if (size === "4:5") return "4:5";
  if (size === "2:3") return "2:3";
  if (size === "9:16" || size === "1024x1536") return "9:16";
  if (size === "16:9" || size === "1536x1024") return "16:9";
  return "1:1";
}

function sizeToOpenAiSize(
  size: ImageSize,
): "1024x1024" | "1024x1536" | "1536x1024" {
  if (size === "4:5" || size === "2:3" || size === "9:16" || size === "1024x1536") {
    return "1024x1536";
  }
  if (size === "16:9" || size === "1536x1024") {
    return "1536x1024";
  }
  return "1024x1024";
}

async function generateOpenAiImageDirect(
  prompt: string,
  oaSize: "1024x1024" | "1024x1536" | "1536x1024",
  model: string,
  quality: "low" | "medium" | "high" = "high",
): Promise<Buffer> {
  const { openaiApiKey } = getAiCredentials();
  if (!openaiApiKey) {
    throw new MissingCredentialsError(
      "OpenAI API key is not configured for gpt-image-1.",
      ["openaiApiKey"],
    );
  }

  const callApi = async (m: string) => {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiApiKey}`,
      },
      body: JSON.stringify({
        model: m,
        prompt,
        size: oaSize,
        quality,
      }),
      signal: AbortSignal.timeout(180_000),
    });

    const raw = await res.text();
    if (!res.ok) {
      throw new Error(`OpenAI image ${res.status}: ${raw.slice(0, 300)}`);
    }

    const parsed = JSON.parse(raw) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = parsed.data?.[0];
    if (item?.b64_json) {
      return Buffer.from(item.b64_json, "base64");
    }
    if (item?.url) {
      const imgRes = await fetch(item.url, { signal: AbortSignal.timeout(60_000) });
      if (!imgRes.ok) throw new Error(`OpenAI image download ${imgRes.status}`);
      return Buffer.from(await imgRes.arrayBuffer());
    }
    throw new Error("OpenAI image generation returned no image data");
  };

  try {
    return await callApi(model);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (model !== "gpt-image-1" && /does not exist|invalid_value|model/i.test(msg)) {
      return await callApi("gpt-image-1");
    }
    throw err;
  }
}

/**
 * Generates one image: Google Flow first (zero per-image OpenAI bill), with automatic
 * fallback to OpenAI `gpt-image-1` via n8n AI Gateway or direct OpenAI API.
 */
export async function generateImage(
  prompt: string,
  size: ImageSize = "4:5",
  opts: {
    refs?: Buffer[];
    refNote?: string;
    engine?: "auto" | "flow" | "openai";
    model?: string;
    quality?: "low" | "medium" | "high";
    preferDirect?: boolean;
  } = {},
): Promise<GeneratedImageResult> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    throw new Error("Image generation prompt cannot be empty");
  }

  const canFlow =
    opts.engine !== "openai" &&
    process.env.IMAGE_ENGINE !== "openai" &&
    isFlowConfigured();
  const canGateway = isGatewayConfigured() && !opts.preferDirect;
  const canOpenAi = isOpenAiConfigured();

  if (!canFlow && !canGateway && !canOpenAi) {
    throw new MissingCredentialsError(
      "No image AI provider configured. Add Google Flow (flowApiUrl/flowApiKey), AI Gateway (aiGatewayUrl), or OpenAI API key (openaiApiKey) in Vault or env.",
      ["flowApiUrl", "flowApiKey", "aiGatewayUrl", "openaiApiKey"],
    );
  }

  let flowError: unknown = null;
  if (canFlow) {
    try {
      const r = await flowImage(
        cleanPrompt,
        sizeToFlowAspect(size),
        opts.refs || [],
        opts.refNote || "",
      );
      return {
        buffer: r.buffer,
        png: r.png,
        mimeType: r.mimeType,
        ext: r.ext,
        costUsd: 0,
        engine: "flow",
        provider: "flow",
        warnings: r.warnings,
      };
    } catch (err) {
      flowError = err;
      if (opts.engine === "flow" || (!canGateway && !canOpenAi)) {
        throw err;
      }
    }
  }

  const oaSize = sizeToOpenAiSize(size);
  const model = opts.model || process.env.AI_IMAGE_MODEL || "gpt-image-1";
  const quality = opts.quality || "high";
  const costUsd = oaSize === "1024x1024" ? 0.133 : 0.2;
  const fallbackWarnings = flowError
    ? [
        `Google Flow fallback to OpenAI: ${flowError instanceof Error ? flowError.message : String(flowError)}`,
      ]
    : [];

  if (canGateway) {
    try {
      let r = await callGateway<{ b64: string | null; error: unknown }>({
        type: "image",
        prompt: cleanPrompt,
        size: oaSize,
        model,
        quality,
      });
      if (
        !r.b64 &&
        model !== "gpt-image-1" &&
        /does not exist|invalid_value|model/i.test(JSON.stringify(r.error || ""))
      ) {
        r = await callGateway<{ b64: string | null; error: unknown }>({
          type: "image",
          prompt: cleanPrompt,
          size: oaSize,
          model: "gpt-image-1",
          quality,
        });
      }
      if (!r.b64) {
        throw new Error(
          `Gateway image generation failed: ${JSON.stringify(r.error).slice(0, 300)}`,
        );
      }
      const buf = Buffer.from(r.b64, "base64");
      const mimeType = detectImageMime(buf);
      return {
        buffer: buf,
        png: buf,
        mimeType,
        ext: mimeToExt(mimeType),
        costUsd,
        engine: "openai",
        provider: "gateway",
        warnings: fallbackWarnings,
      };
    } catch (gwErr) {
      if (!canOpenAi) throw gwErr;
      fallbackWarnings.push(
        `AI Gateway fallback to direct OpenAI: ${gwErr instanceof Error ? gwErr.message : String(gwErr)}`,
      );
    }
  }

  const buf = await generateOpenAiImageDirect(cleanPrompt, oaSize, model, quality);
  const mimeType = detectImageMime(buf);
  return {
    buffer: buf,
    png: buf,
    mimeType,
    ext: mimeToExt(mimeType),
    costUsd,
    engine: "openai",
    provider: "openai",
    warnings: fallbackWarnings,
  };
}

/**
 * Converts ElevenLabs character-level alignment into word-level timing spans.
 */
export function alignmentToWords(alignment: Alignment): WordTiming[] {
  const words: WordTiming[] = [];
  let cur: WordTiming | null = null;
  const chars = alignment.characters || [];
  const starts = alignment.character_start_times_seconds || [];
  const ends = alignment.character_end_times_seconds || [];

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      if (cur) words.push(cur);
      cur = null;
      continue;
    }
    const s: number = starts[i] ?? cur?.end ?? 0;
    const e: number = ends[i] ?? s;
    if (!cur) {
      cur = { text: ch, start: s, end: e };
    } else {
      cur.text += ch;
      cur.end = e;
    }
  }
  if (cur) words.push(cur);
  return words;
}

/**
 * Converts ElevenLabs alignment directly into ContentFlow `CaptionWord[]` (millisecond timestamps).
 */
export function alignmentToCaptionWords(alignment: Alignment): CaptionWord[] {
  return alignmentToWords(alignment).map((w) => ({
    word: w.text,
    startMs: Math.round(w.start * 1000),
    endMs: Math.round(w.end * 1000),
  }));
}

function synthesizeFallbackAlignment(text: string): Alignment {
  const chars = Array.from(text);
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  const estDuration = Math.max(3, wordCount / 2.6);
  const perChar = chars.length > 0 ? estDuration / chars.length : 0.05;
  return {
    characters: chars,
    character_start_times_seconds: chars.map((_, i) => Number((i * perChar).toFixed(3))),
    character_end_times_seconds: chars.map((_, i) =>
      Number(((i + 1) * perChar).toFixed(3)),
    ),
  };
}

/**
 * ElevenLabs `eleven_v4` TTS with character & word alignment.
 * Uses n8n AI Gateway when configured, or direct ElevenLabs `/with-timestamps` API.
 */
export async function textToSpeech(
  text: string,
  opts: {
    voiceId?: string;
    modelId?: string;
    preferDirect?: boolean;
  } = {},
): Promise<TtsResult> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error("Voiceover text cannot be empty");
  }

  const creds = getAiCredentials();
  const voiceId = opts.voiceId || creds.elevenlabsVoiceId || "EXAVITQu4vr4xnSDxMaL";
  const modelId = opts.modelId || process.env.TTS_MODEL || "eleven_v4";
  const useGateway = isGatewayConfigured() && !opts.preferDirect;
  const useDirect = isElevenLabsConfigured();

  if (!useGateway && !useDirect) {
    throw new MissingCredentialsError(
      "Configure ElevenLabs API key (elevenlabsApiKey) or AI Gateway (aiGatewayUrl) for voiceover generation.",
      ["elevenlabsApiKey", "aiGatewayUrl"],
    );
  }

  if (useGateway) {
    try {
      const r = await callGateway<{
        b64: string | null;
        alignment: Alignment | null;
        error?: unknown;
      }>({
        type: "tts",
        text: cleanText,
        voice_id: voiceId,
        model_id: modelId,
      });
      if (!r.b64) {
        throw new Error(
          `Gateway voice generation failed: ${JSON.stringify(r.error || "no audio returned").slice(0, 300)}`,
        );
      }
      const alignment = r.alignment || synthesizeFallbackAlignment(cleanText);
      const words = alignmentToWords(alignment);
      const durationSec =
        alignment.character_end_times_seconds[
          alignment.character_end_times_seconds.length - 1
        ] || (words.length ? words[words.length - 1].end : 0);

      return {
        mp3: Buffer.from(r.b64, "base64"),
        alignment,
        words,
        captionWords: alignmentToCaptionWords(alignment),
        durationSec: Number(durationSec.toFixed(2)),
        costUsd: (cleanText.length / 1000) * 0.3,
        model: modelId,
        provider: "gateway",
      };
    } catch (gwErr) {
      if (!useDirect) throw gwErr;
    }
  }

  const callElevenLabs = async (mId: string) => {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": creds.elevenlabsApiKey,
        },
        body: JSON.stringify({
          text: cleanText,
          model_id: mId,
        }),
        signal: AbortSignal.timeout(120_000),
      },
    );

    const raw = await res.text();
    if (!res.ok) {
      throw new Error(`ElevenLabs ${res.status}: ${raw.slice(0, 300)}`);
    }

    const parsed = JSON.parse(raw) as {
      audio_base64?: string;
      alignment?: Alignment | null;
      normalized_alignment?: Alignment | null;
    };
    if (!parsed.audio_base64) {
      throw new Error("ElevenLabs returned no audio_base64");
    }
    return {
      mp3: Buffer.from(parsed.audio_base64, "base64"),
      alignment:
        parsed.alignment ||
        parsed.normalized_alignment ||
        synthesizeFallbackAlignment(cleanText),
      modelUsed: mId,
    };
  };

  let resPayload: { mp3: Buffer; alignment: Alignment; modelUsed: string };
  try {
    resPayload = await callElevenLabs(modelId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      modelId === "eleven_v4" &&
      /\b(400|404|422)\b/.test(msg) &&
      /model|unsupported|not_found/i.test(msg)
    ) {
      resPayload = await callElevenLabs("eleven_multilingual_v2");
    } else {
      throw err;
    }
  }

  const words = alignmentToWords(resPayload.alignment);
  const durationSec =
    resPayload.alignment.character_end_times_seconds[
      resPayload.alignment.character_end_times_seconds.length - 1
    ] || (words.length ? words[words.length - 1].end : 0);

  return {
    mp3: resPayload.mp3,
    alignment: resPayload.alignment,
    words,
    captionWords: alignmentToCaptionWords(resPayload.alignment),
    durationSec: Number(durationSec.toFixed(2)),
    costUsd: (cleanText.length / 1000) * 0.3,
    model: resPayload.modelUsed,
    provider: "elevenlabs",
  };
}
