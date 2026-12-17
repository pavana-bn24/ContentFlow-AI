"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  BusinessProfile,
  ContentAsset,
  VideoBeat,
  VisualStyle,
} from "@/lib/types";

export function safeMediaUrl(
  url: string | undefined,
  fallback = "/sample/bakery.jpg",
): string {
  if (!url) return fallback;
  if (url.startsWith("/") || url.startsWith("data:")) return url;
  if (url.startsWith("https://")) {
    return `/api/media/proxy?url=${encodeURIComponent(url)}`;
  }
  return fallback;
}

/**
 * Pure client-side Canvas ImageData logo cleaner:
 * Detects flat near-white backgrounds on uploaded logos and feathers them to transparent
 * so brand marks sit cleanly over dark or vibrant photo frames without white box artifacts.
 */
function cleanLogoToCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
  if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return null;
  }
  try {
    const size = 144;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const ctx = off.getContext("2d");
    if (!ctx) return null;

    // Fit logo proportionally inside 144x144
    const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
    const dw = Math.round(img.naturalWidth * scale);
    const dh = Math.round(img.naturalHeight * scale);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round((size - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);

    const frame = ctx.getImageData(0, 0, size, size);
    const data = frame.data;

    // Sample the 4 corners of the drawn image to check if it has a flat bright backdrop
    const sample = (x: number, y: number) => {
      const idx = (y * size + x) * 4;
      return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
    };
    const corners = [
      sample(dx + 1, dy + 1),
      sample(Math.max(dx + 1, dx + dw - 2), dy + 1),
      sample(dx + 1, Math.max(dy + 1, dy + dh - 2)),
      sample(Math.max(dx + 1, dx + dw - 2), Math.max(dy + 1, dy + dh - 2)),
    ];
    const hasWhiteBox = corners.every(
      ([r, g, b, a]) => a > 235 && r > 232 && g > 232 && b > 232,
    );

    if (hasWhiteBox) {
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        const chroma = maxC - minC;
        if (minC > 240 && chroma < 14) {
          data[i + 3] = 0;
        } else if (minC > 218 && chroma < 22) {
          // Smooth feather on anti-aliased edges
          const factor = (240 - minC) / 22;
          data[i + 3] = Math.round(data[i + 3] * Math.max(0, Math.min(1, factor)));
        }
      }
      ctx.putImageData(frame, 0, 0);
    }
    return off;
  } catch {
    return null;
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitFontLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  startSize: number,
  minSize: number,
  fontBuilder: (size: number) => string,
): { fontSize: number; lines: string[] } {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = fontBuilder(size);
    const lines = wrapText(ctx, text, maxWidth);
    const widest = lines.reduce(
      (max, l) => Math.max(max, ctx.measureText(l).width),
      0,
    );
    if (lines.length <= maxLines && widest <= maxWidth) {
      return { fontSize: size, lines };
    }
  }
  ctx.font = fontBuilder(minSize);
  return {
    fontSize: minSize,
    lines: wrapText(ctx, text, maxWidth).slice(0, maxLines),
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  scale = 1,
  panX = 0,
  panY = 0,
  rotateRad = 0,
) {
  if (!img.complete || img.naturalWidth === 0) return;
  const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dr = dw / Math.max(1, dh);
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  let sx = 0;
  let sy = 0;
  if (ir > dr) {
    sw = img.naturalHeight * dr;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dr;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  const cx = dx + dw / 2 + panX;
  const cy = dy + dh / 2 + panY;
  ctx.translate(cx, cy);
  if (rotateRad) ctx.rotate(rotateRad);
  ctx.scale(scale, scale);
  ctx.drawImage(img, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function springOvershoot(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  if (c >= 1) return 1;
  return 1 + Math.sin(c * Math.PI * 1.5) * 0.14 * (1 - c);
}

/**
 * Resolves exact timeline duration & beat boundaries directly from asset.durationSec
 * and beat.startSec / beat.endSec so ElevenLabs voice timing & scene cuts stay 100% locked.
 */
function resolveTimeline(asset: ContentAsset): {
  totalSec: number;
  beats: Array<{ beat: VideoBeat; startSec: number; endSec: number; dur: number }>;
} {
  const rawBeats = asset.beats.length > 0 ? asset.beats : [];
  const lastEnd =
    rawBeats.length > 0
      ? Math.max(...rawBeats.map((b) => Number(b.endSec) || 0))
      : 0;
  const totalSec = Math.max(6, Number(asset.durationSec) || lastEnd || 10);

  if (rawBeats.length === 0) {
    return { totalSec, beats: [] };
  }

  const hasValidRanges =
    lastEnd > 0.5 &&
    rawBeats.every((b) => typeof b.startSec === "number" && typeof b.endSec === "number" && b.endSec > b.startSec);

  const beats = rawBeats.map((beat, idx) => {
    const startSec = hasValidRanges
      ? Math.max(0, beat.startSec)
      : (idx * totalSec) / rawBeats.length;
    const endSec = hasValidRanges
      ? idx === rawBeats.length - 1
        ? Math.max(beat.endSec, totalSec)
        : beat.endSec
      : ((idx + 1) * totalSec) / rawBeats.length;
    const dur = Math.max(0.4, endSec - startSec);
    return { beat, startSec, endSec, dur };
  });

  const finalTotal = Math.max(totalSec, beats[beats.length - 1]?.endSec || totalSec);
  return { totalSec: finalTotal, beats };
}

/**
 * Authentic 2026 Viral Reels Renderer (9:16):
 * - Honors exact asset.durationSec & beat.startSec/endSec (locked to ElevenLabs alignment)
 * - Renders word-accurate spring-pop captions directly from beat.captionWords
 * - 4 live-switchable formats:
 *   - editorial_studio -> "POV Aesthetic" (crisp white Instagram-native pill hook + clean montage)
 *   - kinetic_pulse    -> "Beat-Drop Edit" (120 BPM bass zoom-punch + high-impact display text)
 *   - bold_split       -> "Split VS Hook" (dynamic top/bottom comparison wipe + Them vs Us pills)
 *   - darkroom_cinema  -> "Trailer Cinema" (2.39:1 letterbox bars + italic serif title card)
 */
function drawReelFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  asset: ContentAsset,
  business: BusinessProfile,
  sceneImages: Map<string, HTMLImageElement>,
  fallbackImg: HTMLImageElement | null,
  logoVisual: HTMLCanvasElement | HTMLImageElement | null,
  styleOverride?: VisualStyle,
) {
  const style = styleOverride || asset.visualStyle;
  const timeline = resolveTimeline(asset);
  const totalSec = timeline.totalSec;
  const clampedT = ((tSec % totalSec) + totalSec) % totalSec;

  let sceneIdx = 0;
  for (let i = 0; i < timeline.beats.length; i++) {
    if (clampedT >= timeline.beats[i].startSec) {
      sceneIdx = i;
    }
  }
  const slot = timeline.beats[sceneIdx];
  const beat = slot?.beat || asset.beats[0];
  const prevBeat = sceneIdx > 0 ? timeline.beats[sceneIdx - 1]?.beat : null;
  const isEndCard = timeline.beats.length > 1 && sceneIdx === timeline.beats.length - 1;

  const sceneStart = slot?.startSec ?? 0;
  const sceneDur = slot?.dur ?? totalSec / Math.max(1, asset.beats.length);
  const localT = Math.max(0, clampedT - sceneStart);
  const beatProgress = Math.min(1, Math.max(0, localT / sceneDur));

  // 120 BPM musical pulse (2 beats per second)
  const bpmPhase = (clampedT * 2) % 1;
  const bassPunch = Math.pow(Math.max(0, 1 - bpmPhase * 3.8), 2);

  // Fast whip/zoom-punch entry on scene cuts
  const entryFrac = Math.min(1, localT / 0.24);
  const entryEase = 1 - Math.pow(1 - entryFrac, 3);
  const cutZoomKick = (1 - entryEase) * 0.2;
  const cutFlash = localT < 0.11 ? (1 - localT / 0.11) * 0.3 : 0;
  const whipX = (1 - entryEase) * (sceneIdx % 2 === 0 ? 44 : -44);

  const brandAccent = business.brandColors.accent || "#E11D48";
  const brandPrimary = business.brandColors.primary || "#141416";

  const activePhoto =
    (beat?.scenePhotoUrl && sceneImages.get(beat.scenePhotoUrl)) || fallbackImg;
  const prevPhoto =
    (prevBeat?.scenePhotoUrl && sceneImages.get(prevBeat.scenePhotoUrl)) ||
    activePhoto;

  // Base dark studio layer
  ctx.fillStyle = "#0b0b0d";
  ctx.fillRect(0, 0, w, h);

  const kenBurns = 1.05 + beatProgress * 0.11;
  const totalZoom = kenBurns + cutZoomKick + bassPunch * 0.024;
  const driftX = Math.sin(clampedT * 1.9 + sceneIdx) * 8 + whipX * 0.42;
  const driftY = Math.cos(clampedT * 1.5 + sceneIdx) * 6;
  const subtleTilt = Math.sin(clampedT * 1.3 + sceneIdx) * 0.011;

  // 1. SCENE BACKGROUND RENDER
  if (isEndCard) {
    if (activePhoto) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawCoverImage(ctx, activePhoto, 0, 0, w, h, 1.15 + bassPunch * 0.03, 0, 0);
      ctx.restore();
    }
    const radial = ctx.createRadialGradient(w / 2, h * 0.46, 20, w / 2, h * 0.46, 440);
    radial.addColorStop(0, `${brandAccent}48`);
    radial.addColorStop(0.55, `${brandPrimary}dd`);
    radial.addColorStop(1, "rgba(8,8,10,0.97)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);
  } else if (style === "bold_split") {
    const splitY = Math.round(h * 0.5);
    if (prevPhoto) {
      ctx.save();
      ctx.filter = "grayscale(72%) brightness(0.75)";
      drawCoverImage(ctx, prevPhoto, 0, 0, w, splitY, 1.08 + beatProgress * 0.05, -driftX * 0.5, 0);
      ctx.restore();
    }
    if (activePhoto) {
      drawCoverImage(ctx, activePhoto, 0, splitY, w, h - splitY, totalZoom, driftX * 0.5, 0);
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, splitY - 3, w, 6);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(0,0,0,0.45)");
    grad.addColorStop(0.45, "rgba(0,0,0,0.18)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.18)");
    grad.addColorStop(1, "rgba(0,0,0,0.74)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Safe-zone "OTHERS" vs Brand pill stickers (auto-measured width so brand name never clips)
    ctx.font = "800 13px system-ui, sans-serif";
    const othersLabel = "AVERAGE OPTIONS";
    const othersW = Math.min(w - 56, ctx.measureText(othersLabel).width + 26);
    ctx.fillStyle = "rgba(18,18,22,0.88)";
    drawRoundedRect(ctx, 28, splitY - 46, othersW, 30, 8);
    ctx.fill();
    ctx.fillStyle = "#fca5a5";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(othersLabel, 28 + othersW / 2, splitY - 31);

    const brandLabel = business.name.toUpperCase().slice(0, 22);
    const brandW = Math.min(w - 56, ctx.measureText(brandLabel).width + 28);
    ctx.fillStyle = brandAccent;
    drawRoundedRect(ctx, 28, splitY + 18, brandW, 30, 8);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(brandLabel, 28 + brandW / 2, splitY + 33);
  } else {
    if (prevPhoto && entryFrac < 0.7) {
      drawCoverImage(ctx, prevPhoto, 0, 0, w, h, 1.14, -driftX, 0);
    }
    if (activePhoto) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, entryFrac * 1.6);
      drawCoverImage(ctx, activePhoto, 0, 0, w, h, totalZoom, driftX, driftY, subtleTilt);
      ctx.restore();
    }

    const grade = ctx.createLinearGradient(0, 0, 0, h);
    grade.addColorStop(0, "rgba(8, 8, 12, 0.44)");
    grade.addColorStop(0.32, "rgba(8, 8, 12, 0.08)");
    grade.addColorStop(0.68, "rgba(8, 8, 12, 0.2)");
    grade.addColorStop(1, "rgba(8, 8, 12, 0.8)");
    ctx.fillStyle = grade;
    ctx.fillRect(0, 0, w, h);

    if (style === "darkroom_cinema") {
      const barH = Math.round(90 - bassPunch * 7);
      ctx.fillStyle = "#060608";
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    }
  }

  if (cutFlash > 0.01 && !isEndCard) {
    ctx.fillStyle = `rgba(255,255,255,${cutFlash.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. ULTRA-THIN TOP PROGRESS RAIL (proportional to actual beat count)
  const padX = 28;
  const barTop = style === "darkroom_cinema" ? 20 : 24;
  const segCount = Math.max(1, timeline.beats.length);
  const barW = (w - padX * 2 - (segCount - 1) * 6) / segCount;
  for (let i = 0; i < segCount; i++) {
    const x = padX + i * (barW + 6);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    drawRoundedRect(ctx, x, barTop, barW, 2.5, 2);
    ctx.fill();
    const frac = i < sceneIdx ? 1 : i === sceneIdx ? beatProgress : 0;
    if (frac > 0) {
      ctx.fillStyle = "#ffffff";
      drawRoundedRect(ctx, x, barTop, Math.max(3, barW * frac), 2.5, 2);
      ctx.fill();
    }
  }

  // 3. SAFE-ZONE NATIVE REELS TYPOGRAPHY
  const popScale = springOvershoot(localT / 0.28);
  const safeMaxW = w - 84;

  if (isEndCard) {
    ctx.save();
    ctx.translate(w / 2, h * 0.44);
    ctx.scale(popScale, popScale);

    if (logoVisual) {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.beginPath();
      ctx.arc(0, -84, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -84, 34, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logoVisual, -34, -118, 68, 68);
      ctx.restore();
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, -84, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111113";
      ctx.font = "800 30px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(business.name.slice(0, 1).toUpperCase(), 0, -82);
    }

    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(
      `@${business.name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 22)}`,
      0,
      -34,
    );

    const ctaFit = fitFontLines(
      ctx,
      asset.cta,
      safeMaxW,
      2,
      36,
      24,
      (s) => `800 ${s}px system-ui, sans-serif`,
    );
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${ctaFit.fontSize}px system-ui, sans-serif`;
    const ctaLineH = ctaFit.fontSize + 8;
    ctaFit.lines.forEach((ln, idx) => {
      ctx.fillText(ln, 0, 2 + idx * ctaLineH);
    });

    const btnY = 20 + ctaFit.lines.length * ctaLineH;
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, -135, btnY, 270, 48, 24);
    ctx.fill();
    ctx.fillStyle = "#111113";
    ctx.font = "800 15px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("LINK IN BIO  →", 0, btnY + 24);
    ctx.restore();
  } else if (style === "editorial_studio") {
    const hookText = sceneIdx === 0 ? asset.hook : beat?.headline || asset.hook;
    ctx.save();
    ctx.translate(w / 2, h * 0.21);
    ctx.scale(popScale, popScale);
    const fit = fitFontLines(
      ctx,
      hookText,
      safeMaxW - 24,
      3,
      25,
      19,
      (s) => `700 ${s}px system-ui, sans-serif`,
    );
    ctx.font = `700 ${fit.fontSize}px system-ui, sans-serif`;
    const pillH = fit.fontSize + 12;
    const lineH = pillH + 5;
    const startY = -(fit.lines.length * lineH) / 2;

    fit.lines.forEach((line, i) => {
      const tw = ctx.measureText(line).width;
      const pillW = Math.min(w - 48, tw + 30);
      const y = startY + i * lineH;
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.shadowColor = "rgba(0,0,0,0.22)";
      ctx.shadowBlur = 14;
      drawRoundedRect(ctx, -pillW / 2, y, pillW, pillH, 10);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = "#121214";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(line, 0, y + pillH / 2);
    });
    ctx.restore();
  } else if (style === "darkroom_cinema") {
    const text = sceneIdx === 0 ? asset.hook : beat?.headline || asset.hook;
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
    const trackScale = 0.96 + beatProgress * 0.07;
    ctx.scale(trackScale, trackScale);

    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(
      (beat?.kicker || "FEATURE").toUpperCase().slice(0, 22).split("").join(" "),
      0,
      -42,
    );

    const fit = fitFontLines(
      ctx,
      text,
      safeMaxW,
      3,
      40,
      26,
      (s) => `italic 600 ${s}px Georgia, serif`,
    );
    ctx.font = `italic 600 ${fit.fontSize}px Georgia, serif`;
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 22;
    const lineH = fit.fontSize + 8;
    fit.lines.forEach((line, i) => {
      ctx.fillText(line, 0, -28 + i * lineH);
    });
    ctx.shadowBlur = 0;
    ctx.restore();
  } else {
    const text = sceneIdx === 0 ? asset.hook : beat?.headline || asset.hook;
    const centerY = style === "bold_split" ? h * 0.22 : h * 0.29;
    ctx.save();
    ctx.translate(w / 2, centerY);
    ctx.scale(popScale, popScale);
    const fit = fitFontLines(
      ctx,
      text.toUpperCase(),
      safeMaxW,
      3,
      36,
      24,
      (s) => `900 ${s}px system-ui, sans-serif`,
    );
    ctx.font = `900 ${fit.fontSize}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const lineH = fit.fontSize + 7;
    fit.lines.forEach((line, i) => {
      const y = i * lineH;
      ctx.lineWidth = 7;
      ctx.strokeStyle = "rgba(0,0,0,0.84)";
      ctx.lineJoin = "round";
      ctx.strokeText(line, 0, y);
      ctx.fillStyle = i === fit.lines.length - 1 ? "#ffffff" : "#f8fafc";
      ctx.fillText(line, 0, y);
    });
    ctx.restore();
  }

  // 4. WORD-SYNCED KARAOKE CAPTIONS (honors ElevenLabs beat.captionWords ms timestamps!)
  if (!isEndCard && beat) {
    const aligned = beat.captionWords && beat.captionWords.length > 0 ? beat.captionWords : null;
    let words: string[] = [];
    let activeWordIdx = 0;
    let wordLocalFrac = 0.5;

    if (aligned) {
      words = aligned.map((cw) => cw.word);
      const tMs = clampedT * 1000;
      let idx = aligned.findIndex((cw) => tMs >= cw.startMs && tMs <= cw.endMs);
      if (idx === -1) {
        // Find the latest word whose startMs <= tMs
        idx = 0;
        for (let i = 0; i < aligned.length; i++) {
          if (tMs >= aligned[i].startMs) idx = i;
        }
      }
      activeWordIdx = idx;
      const cw = aligned[idx];
      const durMs = Math.max(80, (cw?.endMs ?? 200) - (cw?.startMs ?? 0));
      wordLocalFrac = Math.min(1, Math.max(0, (tMs - (cw?.startMs ?? 0)) / durMs));
    } else {
      words = (beat.narration || "").trim().split(/\s+/).filter(Boolean);
      if (words.length > 0) {
        const wordFloat = (localT / sceneDur) * words.length;
        activeWordIdx = Math.min(words.length - 1, Math.floor(wordFloat));
        wordLocalFrac = wordFloat - activeWordIdx;
      }
    }

    if (words.length > 0) {
      const chunkSize = 3;
      const chunkStart = Math.floor(activeWordIdx / chunkSize) * chunkSize;
      const chunk = words.slice(chunkStart, chunkStart + chunkSize);

      const capScale = springOvershoot(wordLocalFrac * 2.2);
      const capY = style === "darkroom_cinema" ? h - 180 : h - 192;

      ctx.save();
      ctx.translate(w / 2, capY);
      ctx.scale(capScale, capScale);

      // Fit caption chunk inside safe width so long words never clip left/right
      let capFont = 30;
      const gap = 11;
      let widths: number[] = [];
      let totalW = 0;
      for (; capFont >= 20; capFont -= 2) {
        ctx.font = `900 ${capFont}px system-ui, sans-serif`;
        widths = chunk.map((wd) => ctx.measureText(wd.toUpperCase()).width);
        totalW = widths.reduce((a, b) => a + b, 0) + gap * (chunk.length - 1);
        if (totalW <= safeMaxW) break;
      }

      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      let curX = -totalW / 2;

      chunk.forEach((wd, i) => {
        const globalIdx = chunkStart + i;
        const isActive = globalIdx === activeWordIdx;
        const upper = wd.toUpperCase();
        const tw = widths[i];

        ctx.textAlign = "left";
        ctx.lineWidth = 7;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";
        ctx.strokeText(upper, curX, 0);

        ctx.fillStyle = isActive ? "#FDE047" : "#FFFFFF";
        ctx.fillText(upper, curX, 0);

        curX += tw + gap;
      });
      ctx.restore();
    }
  }

  // 5. SUBTLE REELS HANDLE + AUDIO TICKER AT BOTTOM-LEFT
  if (!isEndCard) {
    const handle = `@${business.name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 22)}`;
    const bottomY = style === "darkroom_cinema" ? h - 54 : h - 58;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 8;
    ctx.fillText(handle, padX, bottomY - 12);

    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = "500 12px system-ui, sans-serif";
    const audioLabel = asset.voiceAudioUrl
      ? `♪ ElevenLabs Voice · ${asset.cta.slice(0, 24)}`
      : `♪ Original Viral Beat · ${asset.cta.slice(0, 26)}`;
    ctx.fillText(audioLabel, padX, bottomY + 10);
    ctx.shadowBlur = 0;

    for (let i = 0; i < 4; i++) {
      const bh = 6 + Math.abs(Math.sin(clampedT * 10 + i * 1.2)) * 14 + bassPunch * 4;
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      drawRoundedRect(ctx, w - padX - 28 + i * 7, bottomY - bh / 2, 3.5, bh, 2);
      ctx.fill();
    }
  }
}

function drawPhotoCreative(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  asset: ContentAsset,
  business: BusinessProfile,
  bgImg: HTMLImageElement | null,
  logoVisual: HTMLCanvasElement | HTMLImageElement | null,
  styleOverride?: VisualStyle,
  slideIndex = 0,
) {
  const style = styleOverride || asset.visualStyle;
  const primary = business.brandColors.primary || "#1C1B18";
  const accent = business.brandColors.accent || "#7A2E3A";
  const ov = asset.photoOverlay;
  const isCarousel = asset.slotKind === "carousel";
  const totalSlides = 5;
  const sIdx = isCarousel ? Math.max(0, Math.min(totalSlides - 1, slideIndex)) : 0;

  const slideContent = (() => {
    if (!isCarousel || sIdx === 0) {
      return {
        kicker: ov.badge.slice(0, 34),
        headline: ov.headline,
        subline: ov.subline,
        cta: `${ov.cta.slice(0, 36)}  →`,
        pill: isCarousel ? "SLIDE 01 / 05 →" : `${ov.statValue} TRENDING`,
        isEnd: false,
      };
    }
    const b1 = asset.beats[1];
    const b2 = asset.beats[2];
    const b3 = asset.beats[3];
    if (sIdx === 1) {
      return {
        kicker: `02 · ${b1?.kicker || "THE SHIFT"}`,
        headline: b1?.headline || "What most buyers miss",
        subline: b1?.narration || b1?.subline || business.targetAudience,
        cta: "Swipe to see the fix  →",
        pill: "SLIDE 02 / 05 →",
        isEnd: false,
      };
    }
    if (sIdx === 2) {
      return {
        kicker: `03 · ${b2?.kicker || "OUR EDGE"}`,
        headline:
          b2?.headline || business.uniqueValue.split(/\s+/).slice(0, 6).join(" "),
        subline: b2?.narration || business.offer,
        cta: "Swipe for real proof  →",
        pill: "SLIDE 03 / 05 →",
        isEnd: false,
      };
    }
    if (sIdx === 3) {
      return {
        kicker: `04 · WHY ${business.name.toUpperCase().slice(0, 18)}`,
        headline: `Built for ${business.targetAudience.split(",")[0].slice(0, 28)}`,
        subline: business.offer.slice(0, 95),
        cta: "Final slide: your next step  →",
        pill: "SLIDE 04 / 05 →",
        isEnd: false,
      };
    }
    return {
      kicker: "05 · SAVE & SHARE",
      headline: b3?.headline || ov.cta,
      subline: b3?.subline || `${business.name} · Tap link in bio`,
      cta: `${ov.cta.slice(0, 36)}  →`,
      pill: "SLIDE 05 / 05 ✓",
      isEnd: true,
    };
  })();

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, w, h);

  if (slideContent.isEnd) {
    if (bgImg) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      drawCoverImage(ctx, bgImg, 0, 0, w, h, 1.08, 0, 0);
      ctx.restore();
    }
    const endGrad = ctx.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.45, 520);
    endGrad.addColorStop(0, `${accent}48`);
    endGrad.addColorStop(1, "rgba(14,15,17,0.94)");
    ctx.fillStyle = endGrad;
    ctx.fillRect(0, 0, w, h);
  } else if (style === "bold_split" || sIdx === 2) {
    const splitY = Math.round(h * 0.5);
    if (bgImg) drawCoverImage(ctx, bgImg, 0, 0, w, splitY, 1.05 + sIdx * 0.02, 0, 0);
    const topFade = ctx.createLinearGradient(0, 0, 0, splitY);
    topFade.addColorStop(0, "rgba(10,12,14,0.48)");
    topFade.addColorStop(0.5, "rgba(10,12,14,0.05)");
    topFade.addColorStop(1, "rgba(10,12,14,0.42)");
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, w, splitY);

    ctx.fillStyle = primary;
    ctx.fillRect(0, splitY, w, h - splitY);
    ctx.fillStyle = accent;
    ctx.fillRect(0, splitY - 5, w, 6);
  } else {
    if (bgImg) {
      drawCoverImage(ctx, bgImg, 0, 0, w, h, 1.04 + sIdx * 0.03, sIdx * 10 - 15, 0);
    }
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, "rgba(10, 12, 14, 0.65)");
    scrim.addColorStop(0.35, "rgba(10, 12, 14, 0.22)");
    scrim.addColorStop(0.62, "rgba(10, 12, 14, 0.68)");
    scrim.addColorStop(1, "rgba(10, 12, 14, 0.95)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);

    if (style === "darkroom_cinema") {
      ctx.fillStyle = "rgba(6,6,8,0.85)";
      ctx.fillRect(0, 0, w, 34);
      ctx.fillRect(0, h - 34, w, 34);
    } else {
      const glow = ctx.createRadialGradient(w * 0.88, h * 0.14, 20, w * 0.88, h * 0.14, 280);
      glow.addColorStop(0, `${accent}44`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }
  }

  ctx.strokeStyle = "rgba(255,255,255,0.24)";
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 26, 26, w - 52, h - 52, 22);
  ctx.stroke();

  const pad = 54;
  ctx.fillStyle = "rgba(15, 17, 19, 0.76)";
  drawRoundedRect(ctx, pad, pad, 340, 56, 28);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (logoVisual) {
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.arc(pad + 28, pad + 28, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pad + 28, pad + 28, 17, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoVisual, pad + 11, pad + 11, 34, 34);
    ctx.restore();
  } else {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(pad + 28, pad + 28, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(business.name.slice(0, 1).toUpperCase(), pad + 28, pad + 29);
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(business.name.slice(0, 22), pad + 56, pad + 21);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "500 13px system-ui, sans-serif";
  ctx.fillText(business.industry.slice(0, 26), pad + 56, pad + 39);

  ctx.fillStyle = accent;
  drawRoundedRect(ctx, w - pad - 178, pad + 10, 178, 36, 18);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(slideContent.pill, w - pad - 89, pad + 28);

  const cardTop = slideContent.isEnd
    ? Math.round(h * 0.34)
    : style === "bold_split" || sIdx === 2
      ? Math.round(h * 0.53)
      : Math.round(h * 0.52);
  const cardH = h - cardTop - 44;

  if (style !== "bold_split" && sIdx !== 2 && !slideContent.isEnd) {
    ctx.fillStyle = "rgba(15, 17, 20, 0.74)";
    drawRoundedRect(ctx, pad - 12, cardTop - 14, w - (pad - 12) * 2, cardH, 24);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.font = "700 13px system-ui, sans-serif";
  const badgeText = slideContent.kicker.toUpperCase().slice(0, 34);
  const bw = Math.min(w - pad * 2, ctx.measureText(badgeText).width + 26);
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  drawRoundedRect(ctx, pad + 6, cardTop + 8, bw, 30, 15);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, pad + 19, cardTop + 23);

  const headFit = fitFontLines(
    ctx,
    slideContent.headline,
    w - pad * 2 - 20,
    3,
    44,
    28,
    (s) =>
      style === "darkroom_cinema"
        ? `italic 700 ${s}px Georgia, serif`
        : `800 ${s}px system-ui, sans-serif`,
  );
  ctx.font =
    style === "darkroom_cinema"
      ? `italic 700 ${headFit.fontSize}px Georgia, serif`
      : `800 ${headFit.fontSize}px system-ui, sans-serif`;
  ctx.textBaseline = "top";
  const headLineH = headFit.fontSize + 8;
  headFit.lines.forEach((line, i) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillText(line, pad + 6, cardTop + 50 + i * headLineH);
  });

  const subY = cardTop + 50 + headFit.lines.length * headLineH + 12;
  ctx.font = "500 19px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  const subLines = wrapText(ctx, slideContent.subline, w - pad * 2 - 20).slice(0, 3);
  subLines.forEach((line, i) => {
    ctx.fillText(line, pad + 6, subY + i * 26);
  });

  if (isCarousel) {
    const dotY = h - 146;
    const totalW = totalSlides * 18;
    for (let i = 0; i < totalSlides; i++) {
      ctx.fillStyle = i === sIdx ? "#ffffff" : "rgba(255,255,255,0.32)";
      drawRoundedRect(
        ctx,
        w / 2 - totalW / 2 + i * 18,
        dotY,
        i === sIdx ? 14 : 7,
        7,
        3.5,
      );
      ctx.fill();
    }
  }

  const ctaY = h - 118;
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, pad + 6, ctaY, w - (pad + 6) * 2, 56, 14);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(slideContent.cta.slice(0, 42), w / 2, ctaY + 28);
}

/**
 * 120 BPM modern Lo-Fi / House groove step synced to Reel beat cuts
 */
function triggerGrooveStep(
  ctx: AudioContext,
  step: number,
  dest?: AudioNode,
) {
  const now = ctx.currentTime;
  const target = dest || ctx.destination;

  if (step % 2 === 0) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(132, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  if (step % 2 === 1) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(4200, now);
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  if (step % 4 === 0) {
    const chords = [
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
      [164.81, 196.0, 246.94], // Em
    ];
    const chord = chords[Math.floor(step / 4) % chords.length];
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.68);
    });
  }
}

interface Props {
  asset: ContentAsset;
  business: BusinessProfile;
  styleOverride?: VisualStyle;
  compact?: boolean;
  autoPlay?: boolean;
  onRenderedMp4?: (mp4Url: string) => void;
}

export function MediaStudioCanvas({
  asset,
  business,
  styleOverride,
  compact = false,
  autoPlay = false,
  onRenderedMp4,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const sceneImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const fallbackImgRef = useRef<HTMLImageElement | null>(null);
  const logoVisualRef = useRef<HTMLCanvasElement | HTMLImageElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const [playing, setPlaying] = useState(autoPlay);
  const [muted, setMuted] = useState(true);
  const [currentSec, setCurrentSec] = useState(0.45);
  const [slideIdx, setSlideIdx] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [renderingMp4, setRenderingMp4] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [assetsLoaded, setAssetsLoaded] = useState(0);
  const [localMp4Url, setLocalMp4Url] = useState<string | null>(
    asset.renderedMp4Url || null,
  );
  const [viewMode, setViewMode] = useState<"canvas" | "hd_mp4" | "flow_veo">(
    asset.renderedMp4Url ? "hd_mp4" : asset.aiVideoUrl ? "flow_veo" : "canvas",
  );

  const activeStyle: VisualStyle = styleOverride || asset.visualStyle;
  const isVideo = asset.format === "video_reel";
  const isCarousel = !isVideo && asset.slotKind === "carousel";
  const hdMp4Url = localMp4Url || asset.renderedMp4Url || null;
  const hasHdMp4 = Boolean(hdMp4Url);
  const hasAiVideo = Boolean(asset.aiVideoUrl);
  const activeMp4Url =
    viewMode === "hd_mp4" && hdMp4Url
      ? hdMp4Url
      : viewMode === "flow_veo" && asset.aiVideoUrl
        ? asset.aiVideoUrl
        : null;
  const viewAiVideo = Boolean(activeMp4Url);
  const hasVoice = Boolean(asset.voiceAudioUrl);
  const durationSec = resolveTimeline(asset).totalSec;
  const canvasW = isVideo ? 540 : 800;
  const canvasH = isVideo ? 960 : 1000;

  useEffect(() => {
    setSlideIdx(0);
    setCurrentSec(0.45);
    setLocalMp4Url(asset.renderedMp4Url || null);
    setViewMode(
      asset.renderedMp4Url ? "hd_mp4" : asset.aiVideoUrl ? "flow_veo" : "canvas",
    );
  }, [asset.id, asset.aiVideoUrl, asset.renderedMp4Url]);

  // Sync ElevenLabs <audio> element with play/mute/scrub when present
  useEffect(() => {
    const audio = voiceAudioRef.current;
    if (!audio || !hasVoice || viewAiVideo) return;
    audio.muted = muted;
    if (playing) {
      if (Math.abs(audio.currentTime - currentSec) > 0.35) {
        audio.currentTime = Math.min(currentSec, audio.duration || currentSec);
      }
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [playing, muted, hasVoice, viewAiVideo]);

  // Preload unique multi-scene Pinterest images via same-origin proxy (zero CORS taint)
  useEffect(() => {
    let cancelled = false;
    const urls = new Set<string>();
    if (asset.photoOverlay.bgPhotoUrl) urls.add(asset.photoOverlay.bgPhotoUrl);
    asset.beats.forEach((b) => {
      if (b.scenePhotoUrl) urls.add(b.scenePhotoUrl);
    });

    const loadOne = (rawUrl: string, onDone: (img: HTMLImageElement) => void) => {
      const img = new Image();
      img.onload = () => {
        if (!cancelled) {
          onDone(img);
          setAssetsLoaded((n) => n + 1);
        }
      };
      img.onerror = () => {
        if (!cancelled && rawUrl !== "/sample/bakery.jpg") {
          const fb = new Image();
          fb.onload = () => {
            if (!cancelled) {
              onDone(fb);
              setAssetsLoaded((n) => n + 1);
            }
          };
          fb.src = "/sample/bakery.jpg";
        }
      };
      img.src = safeMediaUrl(rawUrl);
    };

    const primary =
      asset.photoOverlay.bgPhotoUrl || business.samplePhoto || "/sample/bakery.jpg";
    loadOne(primary, (img) => {
      fallbackImgRef.current = img;
    });

    urls.forEach((u) => {
      loadOne(u, (img) => {
        sceneImagesRef.current.set(u, img);
      });
    });

    if (business.logoDataUrl) {
      const logo = new Image();
      logo.onload = () => {
        if (!cancelled) {
          logoVisualRef.current = cleanLogoToCanvas(logo) || logo;
          setAssetsLoaded((n) => n + 1);
        }
      };
      logo.src = business.logoDataUrl;
    } else {
      logoVisualRef.current = null;
    }

    return () => {
      cancelled = true;
    };
  }, [asset, business.samplePhoto, business.logoDataUrl]);

  const playGrooveBeat = useCallback(
    (stepIndex: number) => {
      if (muted || !isVideo || hasVoice) return;
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtor) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtor();
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") ctx.resume();
        triggerGrooveStep(ctx, stepIndex);
      } catch {
        // Ignore browser autoplay restrictions
      }
    },
    [muted, isVideo, hasVoice],
  );

  const renderCanvasFrame = useCallback(
    (ctx: CanvasRenderingContext2D, sec: number, sIdx: number) => {
      if (isVideo) {
        drawReelFrame(
          ctx,
          canvasW,
          canvasH,
          sec,
          asset,
          business,
          sceneImagesRef.current,
          fallbackImgRef.current,
          logoVisualRef.current,
          activeStyle,
        );
      } else {
        const slidePhotoUrl =
          isCarousel && asset.beats[sIdx % Math.max(1, asset.beats.length)]?.scenePhotoUrl
            ? asset.beats[sIdx % asset.beats.length].scenePhotoUrl
            : asset.photoOverlay.bgPhotoUrl;
        const leadImg =
          (slidePhotoUrl && sceneImagesRef.current.get(slidePhotoUrl)) ||
          fallbackImgRef.current;
        drawPhotoCreative(
          ctx,
          canvasW,
          canvasH,
          asset,
          business,
          leadImg,
          logoVisualRef.current,
          activeStyle,
          sIdx,
        );
      }
    },
    [asset, business, activeStyle, isVideo, isCarousel, canvasW, canvasH],
  );

  // Draw current frame
  useEffect(() => {
    if (viewAiVideo) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderCanvasFrame(ctx, currentSec, slideIdx);
  }, [renderCanvasFrame, currentSec, slideIdx, assetsLoaded, viewAiVideo]);

  // 60fps rhythmic playback locked to actual asset duration & beat timestamps
  const prevStepRef = useRef(-1);
  useEffect(() => {
    if (!isVideo || !playing || viewAiVideo) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    lastTickRef.current = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setCurrentSec((prev) => {
        const audio = voiceAudioRef.current;
        if (hasVoice && audio && !audio.paused && !Number.isNaN(audio.currentTime)) {
          return audio.currentTime % durationSec;
        }
        const next = (prev + dt) % durationSec;
        const beatStep = Math.floor(next * 4);
        if (beatStep !== prevStepRef.current) {
          prevStepRef.current = beatStep;
          playGrooveBeat(beatStep);
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isVideo, playing, playGrooveBeat, durationSec, hasVoice, viewAiVideo]);

  // Server-side FFmpeg 1080x1920 H.264 MP4 assembly (with burned karaoke captions + audio)
  const handleRenderHdMp4 = async () => {
    setRenderingMp4(true);
    setExportNote(null);
    try {
      const res = await fetch(`/api/assets/${asset.id}/render-mp4`, {
        method: "POST",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        mp4Url?: string;
        sizeBytes?: number;
        elapsedMs?: number;
        error?: string;
      };
      if (res.ok && json.ok && json.mp4Url) {
        setLocalMp4Url(json.mp4Url);
        setViewMode("hd_mp4");
        setExportNote(
          `1080×1920 H.264 MP4 ready (${((json.sizeBytes || 0) / 1024 / 1024).toFixed(2)} MB · ${((json.elapsedMs || 0) / 1000).toFixed(1)}s)`,
        );
        onRenderedMp4?.(json.mp4Url);
      } else {
        setExportNote(json.error || "HD MP4 render failed");
      }
    } catch {
      setExportNote("HD MP4 render request failed");
    } finally {
      setRenderingMp4(false);
    }
  };

  // Export all 5 Carousel slides sequentially as PNGs
  const handleExportAllSlides = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !isCarousel) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    setExporting(true);
    const slug = business.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    for (let i = 0; i < 5; i++) {
      renderCanvasFrame(ctx, 0, i);
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}-carousel-slide-0${i + 1}.png`;
      a.click();
      await new Promise((r) => setTimeout(r, 180));
    }
    renderCanvasFrame(ctx, 0, slideIdx);
    setExportNote("Exported all 5 Carousel slides (PNG)");
    setExporting(false);
  };

  // Export HD WebM Video (or direct MP4 download if HD/Flow MP4 is active) OR Studio PNG
  const handleExport = async () => {
    if (activeMp4Url) {
      const a = document.createElement("a");
      a.href = activeMp4Url;
      a.download = `${business.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${viewMode === "hd_mp4" ? "hd-1080x1920" : "veo"}-reel.mp4`;
      a.click();
      setExportNote("H.264 MP4 downloaded");
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    setExporting(true);
    setExportNote(null);

    try {
      if (!isVideo) {
        const url = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = url;
        a.download = `${business.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${isCarousel ? `slide-${slideIdx + 1}` : "post"}.png`;
        a.click();
        setExportNote(
          isCarousel ? `Slide ${slideIdx + 1} PNG exported` : "Studio PNG exported",
        );
        setExporting(false);
        return;
      }

      if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
        throw new Error("MediaRecorder unavailable");
      }

      const videoStream = canvas.captureStream(30);
      const tracks = [...videoStream.getVideoTracks()];

      let exportAudioCtx: AudioContext | null = null;
      let dest: MediaStreamAudioDestinationNode | null = null;
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtor) {
          exportAudioCtx = new AudioCtor();
          dest = exportAudioCtx.createMediaStreamDestination();
          tracks.push(...dest.stream.getAudioTracks());
        }
      } catch {
        // Proceed with video-only export if audio context is unavailable
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm";

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 4_200_000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      setPlaying(false);
      setExportPct(0);
      const ctx = canvas.getContext("2d")!;
      const totalExportMs = durationSec * 1000;
      recorder.start();
      const startPerf = performance.now();
      let lastExportStep = -1;

      await new Promise<void>((resolve) => {
        const renderPass = (now: number) => {
          const elapsed = now - startPerf;
          const progress = Math.min(1, elapsed / totalExportMs);
          const simSec = progress * durationSec;
          setExportPct(Math.round(progress * 100));
          if (exportAudioCtx && dest) {
            const st = Math.floor(simSec * 4);
            if (st !== lastExportStep) {
              lastExportStep = st;
              triggerGrooveStep(exportAudioCtx, st, dest);
            }
          }
          renderCanvasFrame(ctx, simSec, slideIdx);
          if (progress < 1) requestAnimationFrame(renderPass);
          else resolve();
        };
        requestAnimationFrame(renderPass);
      });

      recorder.stop();
      const blob = await donePromise;
      exportAudioCtx?.close().catch(() => {});
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `${business.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-reel.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
      setExportNote(
        `HD Reel exported (${durationSec.toFixed(0)}s real-time with synced audio)`,
      );
    } catch {
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${business.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-frame.png`;
      a.click();
      setExportNote("Key frame PNG exported");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Switch between HD 1080x1920 MP4, Flow Veo MP4 & Studio Canvas whenever an MP4 is available */}
      {(hasHdMp4 || hasAiVideo) && !compact && (
        <div className="flex items-center gap-1 rounded-lg bg-surface-2 p-1 ring-1 ring-line">
          {hasHdMp4 && (
            <button
              type="button"
              onClick={() => setViewMode("hd_mp4")}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                viewMode === "hd_mp4"
                  ? "bg-ink text-white"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Film className="size-3" />
              HD MP4
            </button>
          )}
          {hasAiVideo && (
            <button
              type="button"
              onClick={() => setViewMode("flow_veo")}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                viewMode === "flow_veo"
                  ? "bg-ink text-white"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              <Film className="size-3" />
              Flow Veo
            </button>
          )}
          <button
            type="button"
            onClick={() => setViewMode("canvas")}
            className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
              viewMode === "canvas"
                ? "bg-ink text-white"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <Sparkles className="size-3" />
            Studio Canvas
          </button>
        </div>
      )}

      {hasVoice && asset.voiceAudioUrl && (
        <audio
          ref={voiceAudioRef}
          src={asset.voiceAudioUrl}
          loop
          preload="auto"
          className="hidden"
        />
      )}

      <div
        className={`relative overflow-hidden rounded-xl bg-[#0c0c0e] ring-1 ring-line ${
          isVideo ? "aspect-[9/16]" : "aspect-[4/5]"
        } ${compact ? "mx-auto max-h-[300px]" : "w-full"}`}
      >
        {activeMp4Url ? (
          <video
            key={activeMp4Url}
            src={activeMp4Url}
            controls
            autoPlay
            loop
            playsInline
            muted={muted}
            className="h-full w-full object-cover"
          />
        ) : (
          <>
            <canvas
              ref={canvasRef}
              width={canvasW}
              height={canvasH}
              className="h-full w-full object-contain"
            />

            {isVideo && (
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pause reel preview" : "Play reel preview"}
                className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors hover:bg-black/15"
              >
                {!playing && (
                  <span className="flex size-12 items-center justify-center rounded-full bg-white/95 text-ink shadow-lg">
                    <Play className="ml-0.5 size-5 fill-current" />
                  </span>
                )}
              </button>
            )}

            {isCarousel && !compact && (
              <>
                <button
                  type="button"
                  onClick={() => setSlideIdx((s) => (s + 4) % 5)}
                  aria-label="Previous carousel slide"
                  className="absolute left-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/75"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((s) => (s + 1) % 5)}
                  aria-label="Next carousel slide"
                  className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/75"
                >
                  <ChevronRight className="size-4" />
                </button>
              </>
            )}

            <div className="pointer-events-none absolute left-2.5 top-8 flex items-center gap-1.5">
              <span className="rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur-xs">
                {isVideo
                  ? `REEL · ${durationSec.toFixed(0)}s · ${hasVoice ? "ELEVENLABS VOICE" : "120 BPM"}`
                  : isCarousel
                    ? `CAROUSEL · SLIDE ${slideIdx + 1}/5`
                    : "PHOTO POST · 4:5"}
              </span>
            </div>
          </>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-2.5 py-2 ring-1 ring-line">
          {activeMp4Url ? (
            <span className="text-xs font-medium text-ink-2">
              {viewMode === "hd_mp4"
                ? "1080×1920 H.264 MP4 (Captions + Audio)"
                : "Google Flow Veo Clip (MP4)"}
            </span>
          ) : isVideo ? (
            <div className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="flex size-8 items-center justify-center rounded-lg bg-ink text-white hover:bg-zinc-800"
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing ? (
                  <Pause className="size-3.5" />
                ) : (
                  <Play className="ml-0.5 size-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrentSec(0);
                  if (voiceAudioRef.current) voiceAudioRef.current.currentTime = 0;
                  setPlaying(true);
                }}
                className="flex size-8 items-center justify-center rounded-lg border border-line bg-white text-ink-2 hover:text-ink"
                aria-label="Restart"
              >
                <RotateCcw className="size-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={durationSec}
                step={0.1}
                value={Math.min(durationSec, currentSec)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setPlaying(false);
                  setCurrentSec(val);
                  if (voiceAudioRef.current) voiceAudioRef.current.currentTime = val;
                }}
                aria-label="Scrub video timeline"
                className="h-1.5 flex-1 cursor-pointer accent-ink"
              />
              <span className="tnum text-xs font-semibold text-ink-2">
                {currentSec.toFixed(1)}s
              </span>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                title={
                  muted
                    ? hasVoice
                      ? "Unmute ElevenLabs Voiceover"
                      : "Unmute 120 BPM Reel Beat"
                    : "Mute Audio"
                }
                className="flex size-8 items-center justify-center rounded-lg border border-line bg-white text-ink-2 hover:text-ink"
                aria-label={muted ? "Unmute audio" : "Mute audio"}
              >
                {muted ? (
                  <VolumeX className="size-3.5" />
                ) : (
                  <Volume2 className="size-3.5 text-emerald" />
                )}
              </button>
            </div>
          ) : isCarousel ? (
            <div className="flex flex-1 items-center gap-1.5">
              {[0, 1, 2, 3, 4].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  className={`tnum rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                    slideIdx === idx
                      ? "bg-ink text-white"
                      : "bg-white text-ink-2 ring-1 ring-line hover:text-ink"
                  }`}
                >
                  0{idx + 1}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs font-medium text-ink-2">
              800×1000 AI-Designed Studio PNG
            </span>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {isVideo && (
              <button
                type="button"
                onClick={handleRenderHdMp4}
                disabled={renderingMp4}
                title="Assemble Instagram-ready 1080x1920 H.264 MP4 with burned captions & audio on server"
                className="btn btn-primary px-2.5 py-1.5 text-xs"
              >
                {renderingMp4 ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Encoding MP4...
                  </>
                ) : (
                  <>
                    <Film className="size-3.5" />
                    {hasHdMp4 ? "Re-Render MP4" : "Render HD MP4"}
                  </>
                )}
              </button>
            )}
            {isCarousel && (
              <button
                type="button"
                onClick={handleExportAllSlides}
                disabled={exporting}
                className="btn btn-primary px-2.5 py-1.5 text-xs"
              >
                <Download className="size-3.5" />
                All 5 PNGs
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="btn btn-ghost px-2.5 py-1.5 text-xs"
            >
              {exporting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  {isVideo ? `Rendering ${exportPct}%` : "Rendering..."}
                </>
              ) : (
                <>
                  <Download className="size-3.5" />
                  {activeMp4Url
                    ? "Download MP4"
                    : isVideo
                      ? "Export WebM"
                      : isCarousel
                        ? `Slide ${slideIdx + 1}`
                        : "Export PNG"}
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {exportNote && (
        <p className="text-xs font-medium text-emerald">{exportNote}</p>
      )}
    </div>
  );
}
