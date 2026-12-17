/**
 * Server-Side HD 1080x1920 H.264 MP4 Reel Assembler powered by FFmpeg.
 * - Uses either an attached Google Flow Veo MP4 clip OR each beat's unique Pinterest scene photos
 *   with smooth Ken Burns motion.
 * - Burns crisp word-synced karaoke captions & scene hooks via ASS subtitles (1080x1920 safe zone).
 * - Muxes ElevenLabs voiceover MP3 (when available) or a synthesized 120 BPM warm groove WAV.
 * - Outputs Instagram Reels / YouTube Shorts / Pinterest Idea Video ready H.264 + AAC MP4 (+faststart).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { BusinessProfile, ContentAsset, VideoBeat } from "./types";

const execFileAsync = promisify(execFile);

export function resolveFfmpegPath(): string | null {
  const binName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const localStatic = path.join(
    process.cwd(),
    "node_modules",
    "ffmpeg-static",
    binName,
  );
  if (fs.existsSync(localStatic)) return localStatic;

  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  return null;
}

function sanitizeSegment(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80) || "asset";
}

function resolveLocalPublicFile(url?: string | null): string | null {
  if (!url || !url.startsWith("/")) return null;
  const normalized = url.startsWith("/api/generated/")
    ? `/generated/${url.slice("/api/generated/".length)}`
    : url;
  const publicRoot = path.resolve(process.cwd(), "public");
  const candidate = path.resolve(publicRoot, normalized.replace(/^\/+/, ""));
  if (!candidate.startsWith(publicRoot + path.sep)) return null;
  return fs.existsSync(candidate) ? candidate : null;
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "::1" ||
      h.endsWith(".local") ||
      /^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function materializeImage(
  url: string | undefined,
  destPath: string,
  fallbackPublicPath: string,
): Promise<string> {
  const local = resolveLocalPublicFile(url);
  if (local) {
    fs.copyFileSync(local, destPath);
    return destPath;
  }
  if (url && isSafeHttpsUrl(url)) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(12_000),
        headers: {
          "User-Agent": "ContentFlowOS/2.1 (+https://contentflow.local)",
        },
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 512 && buf.length < 15 * 1024 * 1024) {
          fs.writeFileSync(destPath, buf);
          return destPath;
        }
      }
    } catch {
      // Fall through to bundled local sample photo
    }
  }
  fs.copyFileSync(fallbackPublicPath, destPath);
  return destPath;
}

/**
 * Generates a clean 120 BPM warm Lo-Fi/House groove WAV (44.1kHz mono 16-bit PCM)
 * matching the Studio Canvas rhythm so exported MP4s always have crisp audio.
 */
function writeGrooveWav(destPath: string, durationSec: number): void {
  const sampleRate = 44100;
  const numSamples = Math.max(sampleRate, Math.ceil(durationSec * sampleRate));
  const pcm = Buffer.alloc(numSamples * 2);

  const chords = [
    [220.0, 261.63, 329.63], // Am
    [174.61, 220.0, 261.63], // F
    [196.0, 246.94, 293.66], // G
    [164.81, 196.0, 246.94], // Em
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatTime = t % 0.5; // 120 BPM quarter-note (0.5s)
    const barIdx = Math.floor(t / 1.0) % chords.length;
    const barTime = t % 1.0;

    // Warm kick drum thump on every beat
    const kickEnv = Math.exp(-beatTime * 18);
    const kickFreq = 44 + 92 * Math.exp(-beatTime * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * beatTime) * kickEnv * 0.34;

    // Subtle off-beat pulse hat
    const offTime = (t + 0.25) % 0.5;
    const hatEnv = Math.exp(-offTime * 65);
    const hat =
      Math.sin(2 * Math.PI * 3800 * t + Math.sin(2 * Math.PI * 1900 * t)) *
      hatEnv *
      0.04;

    // Warm Rhodes-style chord pad
    const chord = chords[barIdx];
    const padEnv = Math.min(1, barTime * 12) * Math.exp(-barTime * 1.4);
    let pad = 0;
    for (const freq of chord) {
      pad += Math.sin(2 * Math.PI * freq * t) * 0.055;
    }
    pad *= padEnv;

    // Smooth fade-out on final 0.4s
    const fadeOut =
      t > durationSec - 0.4
        ? Math.max(0, (durationSec - t) / 0.4)
        : Math.min(1, t / 0.08);

    const mixed = Math.max(-0.95, Math.min(0.95, (kick + hat + pad) * fadeOut));
    pcm.writeInt16LE(Math.round(mixed * 32767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  fs.writeFileSync(destPath, Buffer.concat([header, pcm]));
}

function fmtAssTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.min(99, Math.floor((clamped - Math.floor(clamped)) * 100));
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escAss(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/\\/g, "")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .trim();
}

function wrapAssLines(text: string, maxChars = 24, maxLines = 3): string {
  const words = escAss(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines).join("\\N");
}

function resolveBeatWindows(asset: ContentAsset): Array<{
  beat: VideoBeat;
  startSec: number;
  endSec: number;
  durSec: number;
}> {
  const raw = asset.beats.length > 0 ? asset.beats : [];
  const lastEnd = raw.length > 0 ? Math.max(...raw.map((b) => Number(b.endSec) || 0)) : 0;
  const totalSec = Math.max(6, Number(asset.durationSec) || lastEnd || 10);

  const valid =
    raw.length > 0 &&
    lastEnd > 0.5 &&
    raw.every((b) => typeof b.startSec === "number" && typeof b.endSec === "number" && b.endSec > b.startSec);

  return raw.map((beat, idx) => {
    const startSec = valid ? Math.max(0, beat.startSec) : (idx * totalSec) / raw.length;
    const endSec = valid
      ? idx === raw.length - 1
        ? Math.max(beat.endSec, totalSec)
        : beat.endSec
      : ((idx + 1) * totalSec) / raw.length;
    return {
      beat,
      startSec,
      endSec,
      durSec: Math.max(0.8, endSec - startSec),
    };
  });
}

function buildAssSubtitles(
  asset: ContentAsset,
  business: BusinessProfile,
  windows: ReturnType<typeof resolveBeatWindows>,
): string {
  const handle = `@${business.name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 22)}`;
  const lines: string[] = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Hook,Arial,62,&H00FFFFFF,&H00FFFFFF,&H00121214,&H88000000,-1,0,0,0,100,100,0,0,1,4,2,8,80,80,260,1",
    "Style: Caption,Arial,74,&H00FFFFFF,&H0047E0FD,&H00000000,&H66000000,-1,0,0,0,100,100,1,0,1,6,2,2,70,70,340,1",
    "Style: CTA,Arial,76,&H00FFFFFF,&H0047E0FD,&H00121214,&H99000000,-1,0,0,0,100,100,0,0,1,5,2,5,80,80,100,1",
    "Style: Handle,Arial,34,&H22FFFFFF,&H22FFFFFF,&H00000000,&H66000000,-1,0,0,0,100,100,0,0,1,2,1,1,64,64,90,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  const totalEnd = windows[windows.length - 1]?.endSec || asset.durationSec || 10;
  lines.push(
    `Dialogue: 0,${fmtAssTime(0)},${fmtAssTime(totalEnd)},Handle,,0,0,0,,${escAss(handle)}  ·  ${escAss(asset.cta.slice(0, 34))}`,
  );

  windows.forEach((win, idx) => {
    const isEnd = windows.length > 1 && idx === windows.length - 1;
    if (isEnd) {
      const ctaText = wrapAssLines(asset.cta, 20, 2);
      lines.push(
        `Dialogue: 2,${fmtAssTime(win.startSec)},${fmtAssTime(win.endSec)},CTA,,0,0,0,,${ctaText}\\N{\\fs40\\c&H0047E0FD&}${escAss(handle)} · LINK IN BIO`,
      );
      return;
    }

    // Scene Hook / Headline
    const headline = idx === 0 ? asset.hook : win.beat.headline || asset.hook;
    lines.push(
      `Dialogue: 1,${fmtAssTime(win.startSec)},${fmtAssTime(win.endSec)},Hook,,0,0,0,,${wrapAssLines(headline, 24, 3)}`,
    );

    // Word-synced viral 3-word captions (honors ElevenLabs captionWords timestamps!)
    const aligned = win.beat.captionWords?.length ? win.beat.captionWords : null;
    if (aligned) {
      const chunkSize = 3;
      for (let i = 0; i < aligned.length; i++) {
        const cw = aligned[i];
        const chunkStart = Math.floor(i / chunkSize) * chunkSize;
        const chunk = aligned.slice(chunkStart, chunkStart + chunkSize);
        const startS = Math.max(win.startSec, cw.startMs / 1000);
        const endS = Math.min(
          win.endSec,
          Math.max(startS + 0.12, (aligned[i + 1]?.startMs ?? cw.endMs) / 1000),
        );
        const styled = chunk
          .map((item, j) => {
            const word = escAss(item.word.toUpperCase());
            return chunkStart + j === i
              ? `{\\c&H0047E0FD&}${word}{\\c&H00FFFFFF&}`
              : word;
          })
          .join(" ");
        lines.push(
          `Dialogue: 2,${fmtAssTime(startS)},${fmtAssTime(endS)},Caption,,0,0,0,,${styled}`,
        );
      }
    } else {
      const words = escAss(win.beat.narration || "").split(/\s+/).filter(Boolean);
      if (words.length > 0) {
        const perWord = win.durSec / words.length;
        const chunkSize = 3;
        for (let i = 0; i < words.length; i++) {
          const chunkStart = Math.floor(i / chunkSize) * chunkSize;
          const chunk = words.slice(chunkStart, chunkStart + chunkSize);
          const startS = win.startSec + i * perWord;
          const endS = win.startSec + (i + 1) * perWord;
          const styled = chunk
            .map((w, j) =>
              chunkStart + j === i
                ? `{\\c&H0047E0FD&}${w.toUpperCase()}{\\c&H00FFFFFF&}`
                : w.toUpperCase(),
            )
            .join(" ");
          lines.push(
            `Dialogue: 2,${fmtAssTime(startS)},${fmtAssTime(endS)},Caption,,0,0,0,,${styled}`,
          );
        }
      }
    }
  });

  return lines.join("\n");
}

export interface RenderMp4Result {
  publicUrl: string;
  absPath: string;
  sizeBytes: number;
  durationSec: number;
  encoder: string;
  sourceMode: "flow_veo" | "scene_montage";
}

export async function assembleReelMp4(params: {
  asset: ContentAsset;
  business: BusinessProfile;
}): Promise<RenderMp4Result> {
  const ffmpegPath = resolveFfmpegPath();
  if (!ffmpegPath) {
    throw new Error(
      "FFmpeg binary not available. Run `npm install ffmpeg-static` or set FFMPEG_PATH.",
    );
  }

  const { asset, business } = params;
  const windows = resolveBeatWindows(asset);
  const totalSec = Number(
    (windows[windows.length - 1]?.endSec || asset.durationSec || 10).toFixed(2),
  );

  const safeId = sanitizeSegment(asset.id);
  const stamp = Date.now();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `cf-mp4-${safeId}-`));

  try {
    // 1. Write ASS subtitle file directly inside workDir (relative path avoids Windows libass escaping bugs!)
    const assContent = buildAssSubtitles(asset, business, windows);
    fs.writeFileSync(path.join(workDir, "captions.ass"), assContent, "utf8");

    // 2. Prepare Audio Track (ElevenLabs MP3 if present, else clean 120 BPM groove WAV)
    const localVoice = resolveLocalPublicFile(asset.voiceAudioUrl);
    const audioFile = localVoice
      ? path.join(workDir, "audio.mp3")
      : path.join(workDir, "audio.wav");
    if (localVoice) {
      fs.copyFileSync(localVoice, audioFile);
    } else {
      writeGrooveWav(audioFile, totalSec);
    }

    // 3. Prepare Visual Base Video (Flow Veo MP4 if attached, else smooth 1080x1920 Ken Burns scene montage)
    const localVeo = resolveLocalPublicFile(asset.aiVideoUrl);
    const baseVideoName = "base.mp4";
    let sourceMode: "flow_veo" | "scene_montage" = "scene_montage";

    if (localVeo) {
      sourceMode = "flow_veo";
      fs.copyFileSync(localVeo, path.join(workDir, "veo-in.mp4"));
      await execFileAsync(
        ffmpegPath,
        [
          "-y",
          "-stream_loop",
          "-1",
          "-i",
          "veo-in.mp4",
          "-t",
          String(totalSec),
          "-vf",
          "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p",
          "-an",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          baseVideoName,
        ],
        { cwd: workDir, timeout: 60_000 },
      );
    } else {
      const fallbackPublic = path.resolve(
        process.cwd(),
        "public",
        "sample",
        "bakery.jpg",
      );
      const sceneClipNames: string[] = [];

      for (let i = 0; i < windows.length; i++) {
        const win = windows[i];
        const imgName = `scene-${i}.jpg`;
        await materializeImage(
          win.beat.scenePhotoUrl || asset.photoOverlay.bgPhotoUrl,
          path.join(workDir, imgName),
          fallbackPublic,
        );

        const clipName = `clip-${i}.mp4`;
        const frames = Math.max(24, Math.round(win.durSec * 30));
        const zoomStep = (0.12 / frames).toFixed(5);
        // Subtle zoom-in + dark top/bottom gradient scrim for crisp caption contrast
        const vf = [
          "scale=1200:2134:force_original_aspect_ratio=increase",
          "crop=1200:2134",
          `zoompan=z='min(1.16,1+${zoomStep}*on)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30`,
          "eq=brightness=-0.06:contrast=1.06:saturation=1.08",
          "format=yuv420p",
        ].join(",");

        await execFileAsync(
          ffmpegPath,
          [
            "-y",
            "-i",
            imgName,
            "-vf",
            vf,
            "-t",
            win.durSec.toFixed(2),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            clipName,
          ],
          { cwd: workDir, timeout: 45_000 },
        );
        sceneClipNames.push(clipName);
      }

      const concatList = sceneClipNames.map((f) => `file '${f}'`).join("\n");
      fs.writeFileSync(path.join(workDir, "concat.txt"), concatList, "utf8");

      await execFileAsync(
        ffmpegPath,
        [
          "-y",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          "concat.txt",
          "-c",
          "copy",
          baseVideoName,
        ],
        { cwd: workDir, timeout: 30_000 },
      );
    }

    // 4. Burn ASS karaoke captions + mux audio + faststart into final Instagram-ready HD MP4
    const finalName = "final-hd.mp4";
    await execFileAsync(
      ffmpegPath,
      [
        "-y",
        "-i",
        baseVideoName,
        "-i",
        path.basename(audioFile),
        "-vf",
        "ass=captions.ass",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-shortest",
        "-movflags",
        "+faststart",
        finalName,
      ],
      { cwd: workDir, timeout: 90_000 },
    );

    const outDir = path.resolve(process.cwd(), "public", "generated", safeId);
    fs.mkdirSync(outDir, { recursive: true });
    const outFile = `reel-hd-${stamp}.mp4`;
    const absPath = path.join(outDir, outFile);
    fs.copyFileSync(path.join(workDir, finalName), absPath);
    const stat = fs.statSync(absPath);

    return {
      publicUrl: `/api/generated/${safeId}/${outFile}`,
      absPath,
      sizeBytes: stat.size,
      durationSec: totalSec,
      encoder: "ffmpeg-libx264-1080x1920",
      sourceMode,
    };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
