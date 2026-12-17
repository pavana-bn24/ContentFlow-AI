"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { BusinessProfile, ContentAsset, TileCardTheme } from "@/lib/types";
import { safeMediaUrl } from "./MediaStudioCanvas";

const FALLBACK_PHOTOS = [
  "/sample/bakery.jpg",
  "/sample/cafe.jpg",
  "/sample/boutique.jpg",
  "/sample/fitness.jpg",
  "/sample/dental.jpg",
  "/sample/realty.jpg",
];

function shortPosterTitle(hook: string): string {
  const words = hook.replace(/["“”]/g, "").trim().split(/\s+/);
  return words.slice(0, 5).join(" ");
}

function posterBadge(asset: ContentAsset): string {
  const h = asset.hook.toLowerCase();
  if (h.includes("gta 6")) return "GTA 6";
  if (h.includes("doomsday")) return "DOOMSDAY";
  if (h.includes("movie") || h.includes("spoiler") || h.includes("post-credits")) return "CINEMA";
  if (asset.slotKind === "carousel") return "01/05";
  if (asset.slotKind === "story") return "STORY";
  if (asset.slotKind === "static") return "DROP";
  return "REEL";
}

/**
 * Full AI-Designed Mini Social Post Card (NEVER a plain raw photo!):
 * Every tile on the 3D Content Globe and Calendar displays designed post typography,
 * editorial overlays, trend badges, and brand styling matching real AI-generated social creatives.
 */
export function MiniEditorialTile({
  asset,
  business,
  index,
  size = "globe",
  onClick,
  onMouseEnter,
  onMouseLeave,
}: {
  asset: ContentAsset;
  business: BusinessProfile;
  index: number;
  size?: "globe" | "slot" | "flyer";
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) {
  const theme: TileCardTheme = asset.cardTheme || "photo";
  const [imgFailed, setImgFailed] = useState(false);

  const primaryUrl = asset.photoOverlay?.bgPhotoUrl || business.samplePhoto;
  const photoUrl = imgFailed
    ? FALLBACK_PHOTOS[index % FALLBACK_PHOTOS.length]
    : safeMediaUrl(primaryUrl, FALLBACK_PHOTOS[index % FALLBACK_PHOTOS.length]);

  const isVideo = asset.format === "video_reel";
  const isPublished = asset.status === "published";
  const isSplit = index % 3 === 1;
  const badge = posterBadge(asset);
  const headline = shortPosterTitle(asset.hook);

  const globeShape =
    index % 4 === 0 ? "h-[38px] w-[32px]" : "h-[34px] w-[34px]";

  const sizeClass =
    size === "slot"
      ? "h-full w-full rounded-[5px]"
      : size === "flyer"
        ? "h-[40px] w-[38px] rounded-[4px] shadow-[0_8px_20px_rgba(0,0,0,0.22)]"
        : `${globeShape} rounded-[3.5px] shadow-[0_3px_10px_rgba(0,0,0,0.18)]`;

  const themePal: Record<
    Exclude<TileCardTheme, "photo">,
    { bg: string; fg: string; accent: string; chipBg: string }
  > = {
    burgundy: {
      bg: "#6E1828",
      fg: "#FFF8F9",
      accent: "#FBCFE8",
      chipBg: "rgba(255,255,255,0.16)",
    },
    charcoal: {
      bg: "#18181B",
      fg: "#FAFAFA",
      accent: "#E4E4E7",
      chipBg: "rgba(255,255,255,0.14)",
    },
    cream: {
      bg: "#F3EFE7",
      fg: "#1B1A17",
      accent: "#6E1828",
      chipBg: "rgba(27,26,23,0.08)",
    },
    indigo: {
      bg: "#312E81",
      fg: "#EEF2FF",
      accent: "#C7D2FE",
      chipBg: "rgba(255,255,255,0.16)",
    },
    emerald: {
      bg: "#14493A",
      fg: "#ECFDF5",
      accent: "#A7F3D0",
      chipBg: "rgba(255,255,255,0.16)",
    },
  };

  if (theme === "photo") {
    return (
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={(e) => {
          if (onClick && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onClick();
          }
        }}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        className={`group relative overflow-hidden bg-[#18181b] ring-1 ring-black/15 transition-transform ${
          onClick ? "cursor-pointer hover:scale-[1.06]" : ""
        } ${sizeClass}`}
      >
        {isSplit && size === "slot" ? (
          // Split AI Ad Card Layout: Top 55% Photo + Bottom 45% Designer Brand Block with Bold Text
          <div className="flex h-full w-full flex-col">
            <div className="relative h-[54%] w-full overflow-hidden">
              <img
                src={photoUrl}
                alt={asset.hook}
                draggable={false}
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
            </div>
            <div
              style={{ backgroundColor: business.brandColors.primary || "#1C1B18" }}
              className="flex flex-1 flex-col justify-between p-[4px] text-white"
            >
              <span className="line-clamp-2 text-[5.3px] font-extrabold leading-[1.12] tracking-tight text-white">
                {headline}
              </span>
              <span
                style={{ backgroundColor: business.brandColors.accent || "#7A2E3A" }}
                className="inline-block w-fit rounded-[2px] px-1 py-[0.5px] text-[3.8px] font-bold uppercase tracking-wider text-white"
              >
                {badge}
              </span>
            </div>
          </div>
        ) : (
          // Editorial Poster Cover Layout: Full-bleed Photo + Scrim + Top Tag + Bold Poster Headline
          <>
            <img
              src={photoUrl}
              alt={asset.hook}
              draggable={false}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/35" />

            {/* Top-left AI Post Tag */}
            {size === "slot" && (
              <span
                style={{ backgroundColor: business.brandColors.accent || "#7A2E3A" }}
                className="pointer-events-none absolute left-1 top-1 rounded-[2.5px] px-1 py-[1px] text-[4.2px] font-extrabold uppercase tracking-wider text-white shadow-xs"
              >
                {badge}
              </span>
            )}

            {/* Bold Designed Post Typography on the Image */}
            <div className="pointer-events-none absolute inset-x-1 bottom-1 flex flex-col gap-[1px]">
              <span
                className={`line-clamp-2 font-extrabold leading-[1.1] tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                  size === "slot" ? "text-[5.8px]" : "text-[4.2px]"
                }`}
              >
                {headline}
              </span>
              {size === "slot" && (
                <span className="line-clamp-1 text-[4.2px] font-medium uppercase tracking-wider text-white/80">
                  {business.name.slice(0, 14)}
                </span>
              )}
            </div>
          </>
        )}

        {/* Top-right Video/Carousel Badge */}
        {isVideo && size === "slot" && (
          <span className="pointer-events-none absolute right-1 top-1 flex size-3 items-center justify-center rounded-full bg-white/95 shadow-xs">
            <span className="ml-[1px] block border-y-[2.2px] border-l-[3.5px] border-y-transparent border-l-zinc-900" />
          </span>
        )}
        {!isVideo && size === "slot" && (
          <span className="pointer-events-none absolute right-1 top-1 flex size-3 items-center justify-center rounded-[3px] bg-white/90 shadow-xs">
            <span className="size-1.5 rounded-[1px] border border-zinc-900" />
          </span>
        )}
        {isPublished && size === "slot" && (
          <span className="pointer-events-none absolute bottom-1 right-1 size-1.5 rounded-full bg-emerald ring-1 ring-white" />
        )}
      </div>
    );
  }

  const pal = themePal[theme];
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ backgroundColor: pal.bg, color: pal.fg }}
      className={`group relative flex flex-col justify-between overflow-hidden p-[5px] ring-1 ring-black/15 transition-transform ${
        onClick ? "cursor-pointer hover:scale-[1.06]" : ""
      } ${sizeClass}`}
    >
      {/* Subtle photo watermark texture inside graphic cards for rich AI-poster look */}
      <img
        src={photoUrl}
        alt=""
        draggable={false}
        onError={() => setImgFailed(true)}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.14] mix-blend-luminosity"
      />

      <div className="relative flex items-center justify-between gap-0.5">
        <span
          style={{ backgroundColor: pal.chipBg, color: pal.accent }}
          className="rounded-[2px] px-1 py-[0.5px] text-[4.2px] font-extrabold uppercase tracking-wider"
        >
          {badge}
        </span>
        {isPublished && size === "slot" && (
          <span className="size-1.5 rounded-full bg-emerald" />
        )}
      </div>

      <div
        className={`relative line-clamp-3 font-extrabold leading-[1.12] tracking-tight ${
          size === "slot" ? "text-[6px]" : "text-[4.6px]"
        }`}
      >
        {headline}
      </div>

      <div className="relative flex items-center justify-between">
        <span
          style={{ color: pal.accent }}
          className="truncate text-[4px] font-semibold uppercase tracking-wider"
        >
          {business.name.slice(0, 12)}
        </span>
        <span
          style={{ backgroundColor: pal.accent }}
          className="h-[1.5px] w-2.5 rounded-full"
        />
      </div>
    </div>
  );
}

interface GlobePoint {
  asset: ContentAsset;
  index: number;
  x: number;
  y: number;
  z: number;
}

interface Props {
  assets: ContentAsset[];
  landedIds: Set<string>;
  business: BusinessProfile;
  sorting: boolean;
  statusText: string;
  globeRef: React.RefObject<HTMLDivElement | null>;
  onSelectAsset: (asset: ContentAsset) => void;
}

export function ContentGlobe3D({
  assets,
  landedIds,
  business,
  sorting,
  statusText,
  globeRef,
  onSelectAsset,
}: Props) {
  const [rotY, setRotY] = useState(0);
  const [rotX, setRotX] = useState(-0.16);
  const [hovered, setHovered] = useState<ContentAsset | null>(null);

  const draggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const hoveredRef = useRef(false);
  const sortingRef = useRef(sorting);
  sortingRef.current = sorting;

  const visibleTiles = useMemo(() => {
    const unlanded = assets.filter((a) => !landedIds.has(a.id));
    if (sorting && unlanded.length > 0) return unlanded;
    return assets.slice(0, 56);
  }, [assets, landedIds, sorting]);

  const points = useMemo<GlobePoint[]>(() => {
    const n = Math.max(1, visibleTiles.length);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return visibleTiles.map((asset, i) => {
      const y = 1 - ((i + 0.5) / n) * 2;
      const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const shell = 0.88 + ((i * 17) % 10) * 0.018;
      return {
        asset,
        index: i,
        x: Math.cos(theta) * rAtY * shell,
        y: y * shell,
        z: Math.sin(theta) * rAtY * shell,
      };
    });
  }, [visibleTiles]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!draggingRef.current && !hoveredRef.current) {
        const speed = sortingRef.current ? 1.45 : 0.28;
        setRotY((r) => r + dt * speed);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const radius = 148;

  const projected = useMemo(() => {
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    return points
      .map((pt) => {
        const x1 = pt.x * cosY - pt.z * sinY;
        const z1 = pt.x * sinY + pt.z * cosY;
        const y2 = pt.y * cosX - z1 * sinX;
        const z2 = pt.y * sinX + z1 * cosX;

        const perspective = 520 / (520 - z2 * radius);
        const sx = x1 * radius * perspective;
        const sy = y2 * radius * perspective;
        const depth = (z2 + 1) / 2;
        const scale = 0.68 + depth * 0.42;
        const opacity = 0.54 + depth * 0.46;
        const zIndex = Math.round(depth * 90);

        return { ...pt, sx, sy, scale, opacity, zIndex };
      })
      .sort((a, b) => a.zIndex - b.zIndex);
  }, [points, rotY, rotX]);

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div
        ref={globeRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          lastMouseRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const dx = e.clientX - lastMouseRef.current.x;
          const dy = e.clientY - lastMouseRef.current.y;
          lastMouseRef.current = { x: e.clientX, y: e.clientY };
          setRotY((r) => r + dx * 0.008);
          setRotX((r) => Math.max(-0.9, Math.min(0.9, r + dy * 0.008)));
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerLeave={() => {
          draggingRef.current = false;
        }}
        className="relative isolate z-0 h-[340px] w-[340px] cursor-grab active:cursor-grabbing sm:h-[370px] sm:w-[370px]"
        aria-label="Interactive 3D Content Globe"
      >
        {projected.map((p) => (
          <div
            key={p.asset.id}
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              zIndex: p.zIndex,
              opacity: p.opacity,
              transform: `translate3d(${p.sx - 17}px, ${p.sy - 19}px, 0) scale(${p.scale})`,
              willChange: "transform",
            }}
          >
            <MiniEditorialTile
              asset={p.asset}
              business={business}
              index={p.index}
              size="globe"
              onClick={() => onSelectAsset(p.asset)}
              onMouseEnter={() => {
                hoveredRef.current = true;
                setHovered(p.asset);
              }}
              onMouseLeave={() => {
                hoveredRef.current = false;
                setHovered(null);
              }}
            />
          </div>
        ))}

        {/* Rich Hover Post + Catchy Caption Preview */}
        {hovered && !sorting && (
          <div className="pointer-events-none absolute inset-x-4 bottom-0 z-[110] mx-auto max-w-[290px] rounded-xl bg-white/95 px-3 py-2 text-left shadow-[var(--shadow-card)] ring-1 ring-line backdrop-blur-xs">
            <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-ink-3">
              <span>{hovered.slotKind || "reel"} · Day {hovered.calendarDay || 1}</span>
              <span className="text-emerald">Click to view post</span>
            </div>
            <div className="mt-0.5 line-clamp-1 text-[11.5px] font-bold text-ink">
              {hovered.hook}
            </div>
            <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-ink-2">
              {hovered.platformCopy.instagram?.caption?.replace(/\n+/g, " ")}
            </div>
          </div>
        )}
      </div>

      <p className="mt-3 text-[12px] font-normal tracking-tight text-ink-3">
        {statusText}
      </p>
    </div>
  );
}
