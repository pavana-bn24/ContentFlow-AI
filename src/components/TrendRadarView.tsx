"use client";

import React, { useState } from "react";
import {
  ArrowUpRight,
  Clock,
  Film,
  Flame,
  Image as ImageIcon,
  Loader2,
  Radar,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { AssetFormat, BusinessProfile, TrendSignal } from "@/lib/types";

interface Props {
  business: BusinessProfile;
  trends: TrendSignal[];
  scanning: boolean;
  generatingId: string | null;
  onScanTrends: () => Promise<void>;
  onGenerateFromTrend: (
    trendId: string,
    mode: "single" | "campaign",
    format?: AssetFormat,
  ) => Promise<void>;
}

export function TrendRadarView({
  business,
  trends,
  scanning,
  generatingId,
  onScanTrends,
  onGenerateFromTrend,
}: Props) {
  const [filter, setFilter] = useState<"all" | "low_sat" | "live">("all");

  const visible = trends.filter((t) => {
    if (filter === "low_sat") return t.saturation === "low";
    if (filter === "live") return t.isLiveFeed;
    return true;
  });

  const avgVelocity = trends.length
    ? Math.round(
        trends.reduce((s, t) => s + t.velocityScore, 0) / trends.length,
      )
    : 0;
  const lowSatCount = trends.filter((t) => t.saturation === "low").length;
  const liveCount = trends.filter((t) => t.isLiveFeed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
            Trend & Trending Market Radar
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Real-time market signals and viral short-form patterns mapped directly to{" "}
            <span className="font-semibold text-ink">{business.name}</span> ({business.industry}). Trigger a 3–5 second Video + Photo campaign from any trend.
          </p>
        </div>
        <button
          type="button"
          onClick={onScanTrends}
          disabled={scanning}
          className="btn btn-primary"
        >
          {scanning ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          {scanning ? "Scanning Markets..." : "Scan Live Trends"}
        </button>
      </div>

      {/* Market Pulse Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-surface p-4 ring-1 ring-line">
          <div className="text-xs font-semibold text-ink-3">Signals Matched</div>
          <div className="tnum mt-1 font-display text-2xl font-extrabold text-ink">
            {trends.length}
          </div>
          <div className="mt-0.5 text-xs text-ink-2">{business.industry}</div>
        </div>
        <div className="rounded-xl bg-surface p-4 ring-1 ring-line">
          <div className="text-xs font-semibold text-ink-3">Avg Velocity</div>
          <div className="tnum mt-1 font-display text-2xl font-extrabold text-emerald">
            {avgVelocity}/100
          </div>
          <div className="mt-0.5 text-xs text-ink-2">Peak 48h momentum</div>
        </div>
        <div className="rounded-xl bg-surface p-4 ring-1 ring-line">
          <div className="text-xs font-semibold text-ink-3">Low Competition</div>
          <div className="tnum mt-1 font-display text-2xl font-extrabold text-ink">
            {lowSatCount}
          </div>
          <div className="mt-0.5 text-xs text-ink-2">First-mover advantage</div>
        </div>
        <div className="rounded-xl bg-surface p-4 ring-1 ring-line">
          <div className="text-xs font-semibold text-ink-3">Live Feed Signals</div>
          <div className="tnum mt-1 font-display text-2xl font-extrabold text-ink">
            {liveCount}
          </div>
          <div className="mt-0.5 text-xs text-ink-2">News & market RSS</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "all", label: `All Signals (${trends.length})` },
          { id: "low_sat", label: `Low Saturation (${lowSatCount})` },
          { id: "live", label: `Live Market Feeds (${liveCount})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab.id
                ? "bg-ink text-white"
                : "bg-surface text-ink-2 ring-1 ring-line hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Trend Signal Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {visible.map((trend) => {
          const busy = generatingId === trend.id;
          return (
            <article
              key={trend.id}
              className="flex flex-col justify-between rounded-xl bg-surface p-5 ring-1 ring-line transition-shadow hover:shadow-[var(--shadow-card)]"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        trend.isLiveFeed
                          ? "bg-crimson-wash text-crimson"
                          : "bg-emerald-wash text-emerald"
                      }`}
                    >
                      {trend.isLiveFeed ? (
                        <Flame className="size-3" />
                      ) : (
                        <Radar className="size-3" />
                      )}
                      {trend.category}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2 ring-1 ring-line">
                      <Clock className="size-3" /> {trend.peakWindow}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="tnum inline-flex items-center gap-1 text-xs font-bold text-emerald">
                      <TrendingUp className="size-3.5" /> {trend.velocityScore}%
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${
                        trend.saturation === "low"
                          ? "bg-emerald-wash text-emerald"
                          : "bg-amber-wash text-amber"
                      }`}
                    >
                      {trend.saturation} sat.
                    </span>
                  </div>
                </div>

                <h2 className="mt-3 font-display text-lg font-bold leading-snug text-ink">
                  {trend.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                  {trend.marketShift}
                </p>

                <div className="mt-3 rounded-lg bg-surface-2 p-3 ring-1 ring-line">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-ink-3">
                    <span>Winning Hook Angle</span>
                    <span className="tnum text-ink-2">{trend.estimatedReach}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink">
                    &ldquo;{trend.hookAngle}&rdquo;
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-ink-2 ring-1 ring-line">
                      {trend.viralFormat}
                    </span>
                    {trend.hashtags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-medium text-emerald"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                <a
                  href={trend.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink-3 hover:text-ink"
                >
                  {trend.sourceName}
                  <ArrowUpRight className="size-3.5" />
                </a>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(generatingId)}
                    onClick={() =>
                      onGenerateFromTrend(trend.id, "single", "video_reel")
                    }
                    className="btn btn-ghost px-2.5 py-1.5 text-xs"
                  >
                    <Film className="size-3.5" />
                    Video (3-5s)
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(generatingId)}
                    onClick={() =>
                      onGenerateFromTrend(trend.id, "single", "photo_post")
                    }
                    className="btn btn-ghost px-2.5 py-1.5 text-xs"
                  >
                    <ImageIcon className="size-3.5" />
                    Photo
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(generatingId)}
                    onClick={() => onGenerateFromTrend(trend.id, "campaign")}
                    className="btn btn-emerald px-3 py-1.5 text-xs"
                  >
                    {busy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="size-3.5" />
                    )}
                    {busy ? "Building..." : "Video + Photo Pack"}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
