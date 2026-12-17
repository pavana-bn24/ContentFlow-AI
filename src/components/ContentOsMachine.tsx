"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Radar,
  Share2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type {
  ActivityEvent,
  AssetFormat,
  BusinessProfile,
  CalendarSlotKind,
  ContentAsset,
  PlatformConnection,
  SocialPlatform,
  TrendSignal,
  VaultSecrets,
  VisualStyle,
} from "@/lib/types";
import { ContentGlobe3D, MiniEditorialTile } from "./ContentGlobe3D";
import { BusinessDnaView } from "./BusinessDnaView";
import { TrendRadarView } from "./TrendRadarView";
import { ReviewGateView } from "./ReviewGateView";
import { ConnectionsVaultView } from "./ConnectionsVaultView";
import {
  AccountWorkspacesView,
  type AuthBootstrapInfo,
} from "./AccountWorkspacesView";

type DrawerId = null | "brand" | "trends" | "review" | "share" | "account";

interface MachineBootstrap {
  business: BusinessProfile;
  trends: TrendSignal[];
  assets: ContentAsset[];
  connections: PlatformConnection[];
  activities: ActivityEvent[];
  stats: {
    totalRuns: number;
    avgGenerationMs: number;
    autoSharedCount: number;
    approvalRate: number;
  };
  vaultStatus: Record<string, { configured: boolean; masked: string }>;
  auth?: AuthBootstrapInfo;
  presets: Array<
    Pick<
      BusinessProfile,
      | "name"
      | "industry"
      | "websiteUrl"
      | "offer"
      | "targetAudience"
      | "uniqueValue"
      | "ctaText"
      | "tone"
      | "brandColors"
      | "samplePhoto"
    >
  >;
}

interface FlyingCard {
  id: string;
  asset: ContentAsset;
  index: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  rot: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SLOT_LABELS = ["Reel", "Reel", "Carousel", "Story"] as const;

function getMonthMeta(year: number, monthIndex: number) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthName = MONTH_NAMES[monthIndex];
  const weekdayOf = (day: number) => WEEKDAYS[new Date(year, monthIndex, day).getDay()];
  return { year, monthIndex, monthName, daysInMonth, weekdayOf };
}

export function ContentOsMachine() {
  const [data, setData] = useState<MachineBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [drawer, setDrawer] = useState<DrawerId>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [reviewFormatFilter, setReviewFormatFilter] = useState<"all" | CalendarSlotKind>("all");

  // Real-world calendar state (auto-synced to today's actual year & month, with Prev/Next month switcher)
  const todayRef = useRef(new Date());
  const [calYear, setCalYear] = useState(() => todayRef.current.getFullYear());
  const [calMonth, setCalMonth] = useState(() => todayRef.current.getMonth());
  const monthMeta = useMemo(
    () => getMonthMeta(calYear, calMonth),
    [calYear, calMonth],
  );
  const isCurrentMonth =
    calYear === todayRef.current.getFullYear() &&
    calMonth === todayRef.current.getMonth();
  const todayDay = todayRef.current.getDate();

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  // Inline Autonomous Business Prompt Bar
  const [businessPrompt, setBusinessPrompt] = useState("");
  const [phaseLabel, setPhaseLabel] = useState<string>("Sorting...");

  // 3D Content Globe live sorting state
  const [sorting, setSorting] = useState(false);
  const [landedIds, setLandedIds] = useState<Set<string>>(new Set());
  const [flyers, setFlyers] = useState<FlyingCard[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [scanningTrends, setScanningTrends] = useState(false);
  const [generatingTrendId, setGeneratingTrendId] = useState<string | null>(null);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);

  // Drag-and-Drop Calendar Scheduling state
  const [draggedAssetId, setDraggedAssetId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const globeRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const sortTimersRef = useRef<number[]>([]);
  const hasAutoSortedRef = useRef(false);

  const registerSlotRef = useCallback(
    (key: string) => (el: HTMLDivElement | null) => {
      if (el) slotRefs.current.set(key, el);
      else slotRefs.current.delete(key);
    },
    [],
  );

  const clearSortTimers = useCallback(() => {
    sortTimersRef.current.forEach((id) => window.clearTimeout(id));
    sortTimersRef.current = [];
  }, []);

  /**
   * Signature 3.8–4.4s 3D Content Globe sorting choreography matching the Instagram Reel:
   * Tiles peel off the orbiting sphere and fly smoothly into Dec 1–16 and Dec 17–31 slots
   * while the 6 top KPIs increment live!
   */
  const playGlobeSortAnimation = useCallback(
    (assetsToSort: ContentAsset[]) => {
      clearSortTimers();
      setSorting(true);
      setPhaseLabel("Sorting...");
      setLandedIds(new Set());
      setFlyers([]);

      const ordered = [...assetsToSort].sort((a, b) => {
        const da = a.calendarDay ?? 1;
        const db = b.calendarDay ?? 1;
        const bucketA = da <= 16 ? da * 2 : (da - 16) * 2 + 1;
        const bucketB = db <= 16 ? db * 2 : (db - 16) * 2 + 1;
        return bucketA - bucketB;
      });

      const totalWindowMs = 3600;
      const stepMs = totalWindowMs / Math.max(1, ordered.length);

      ordered.forEach((asset, idx) => {
        const launchDelay = Math.round(idx * stepMs);
        const tId = window.setTimeout(() => {
          const day = asset.calendarDay ?? ((idx % 31) + 1);
          const slot = asset.calendarSlot ?? (idx % 4);
          const slotKey = `${day}-${slot}`;
          const targetEl = slotRefs.current.get(slotKey);
          const globeEl = globeRef.current;

          if (targetEl && globeEl) {
            const gRect = globeEl.getBoundingClientRect();
            const tRect = targetEl.getBoundingClientRect();
            const startX =
              gRect.left + gRect.width / 2 - 16 + ((idx % 5) - 2) * 18;
            const startY =
              gRect.top + gRect.height / 2 - 20 + (((idx * 3) % 5) - 2) * 18;
            const dx = tRect.left + tRect.width / 2 - 16 - startX;
            const dy = tRect.top + tRect.height / 2 - 20 - startY;
            const rot = dx < 0 ? -10 : 10;

            const flyId = `${asset.id}-${Date.now()}-${idx}`;
            setFlyers((prev) => [
              ...prev.slice(-14),
              { id: flyId, asset, index: idx, startX, startY, dx, dy, rot },
            ]);

            const landId = window.setTimeout(() => {
              setLandedIds((prev) => {
                const next = new Set(prev);
                next.add(asset.id);
                return next;
              });
              setFlyers((prev) => prev.filter((f) => f.id !== flyId));
            }, 460);
            sortTimersRef.current.push(landId);
          } else {
            setLandedIds((prev) => {
              const next = new Set(prev);
              next.add(asset.id);
              return next;
            });
          }
        }, launchDelay);
        sortTimersRef.current.push(tId);
      });

      const doneId = window.setTimeout(() => {
        setLandedIds(new Set(assetsToSort.map((a) => a.id)));
        setFlyers([]);
        setSorting(false);
        setPhaseLabel("Sorted");
      }, totalWindowMs + 560);
      sortTimersRef.current.push(doneId);
    },
    [clearSortTimers],
  );

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as MachineBootstrap;
      setData(json);
      if (json.assets[0]) {
        setSelectedAssetId((prev) => prev || json.assets[0].id);
      }
      if (!hasAutoSortedRef.current && json.assets.length > 0) {
        hasAutoSortedRef.current = true;
        window.setTimeout(() => {
          playGlobeSortAnimation(json.assets);
        }, 400);
      } else {
        setLandedIds(new Set(json.assets.map((a) => a.id)));
      }
    } finally {
      setLoading(false);
    }
  }, [playGlobeSortAnimation]);

  useEffect(() => {
    fetchState();
    return () => clearSortTimers();
  }, [fetchState, clearSortTimers]);

  // Live background scheduler heartbeat: fires due scheduled posts automatically
  const hasScheduled = Boolean(
    data?.assets.some((a) => a.status === "scheduled"),
  );
  useEffect(() => {
    if (!hasScheduled) return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch("/api/scheduler", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (Array.isArray(json.publishedIds) && json.publishedIds.length > 0 && json.assets) {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  assets: json.assets,
                  activities: json.activities || prev.activities,
                  stats: json.stats || prev.stats,
                }
              : prev,
          );
          setToast(
            `Scheduled auto-poster published ${json.publishedIds.length} due post${json.publishedIds.length > 1 ? "s" : ""} across channels.`,
          );
        }
      } catch {
        // Non-fatal background check
      }
    }, 20_000);
    return () => window.clearInterval(id);
  }, [hasScheduled]);

  const handleMoveAsset = useCallback(
    async (assetId: string, targetDay: number, targetSlot: number) => {
      if (!data) return;
      const dragged = data.assets.find((a) => a.id === assetId);
      if (!dragged) return;
      if (dragged.calendarDay === targetDay && dragged.calendarSlot === targetSlot) {
        return;
      }

      const oldDay = dragged.calendarDay;
      const oldSlot = dragged.calendarSlot;
      const occupant = data.assets.find(
        (a) =>
          a.id !== assetId &&
          a.calendarDay === targetDay &&
          a.calendarSlot === targetSlot,
      );

      // Optimistic instant move / swap
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          assets: prev.assets.map((a) => {
            if (a.id === assetId) {
              return { ...a, calendarDay: targetDay, calendarSlot: targetSlot };
            }
            if (occupant && a.id === occupant.id && typeof oldDay === "number" && typeof oldSlot === "number") {
              return { ...a, calendarDay: oldDay, calendarSlot: oldSlot };
            }
            return a;
          }),
        };
      });

      setToast(
        occupant
          ? `Swapped Day ${oldDay} ↔ Day ${targetDay} on calendar.`
          : `Moved post to ${monthMeta.monthName} ${targetDay}.`,
      );

      try {
        const res = await fetch(`/api/assets/${assetId}/move`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ calendarDay: targetDay, calendarSlot: targetSlot }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.assets) {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    assets: json.assets,
                    activities: json.activities || prev.activities,
                  }
                : prev,
            );
          }
        }
      } catch {
        fetchState();
      }
    },
    [data, fetchState, monthMeta.monthName],
  );

  /**
   * Full Autonomous Intelligence Run:
   * Takes ANY business typed by the user -> analyzes live web trends (News + Reddit + Google Trends)
   * -> fetches niche photography -> creates bespoke Video Reels & Photo Posts -> flies them from the 3D Globe!
   */
  const runAutonomousIntelligence = async (customPrompt?: string) => {
    const promptToRun = (customPrompt ?? businessPrompt).trim();
    setDrawer(null);
    setToast(null);
    setSorting(true);
    setLandedIds(new Set());
    setPhaseLabel(
      promptToRun
        ? "Analyzing live trends & generating visuals..."
        : "Analyzing trends & sorting...",
    );

    try {
      const res = await fetch("/api/intelligence/autopilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessPrompt: promptToRun || undefined,
          daysInMonth: monthMeta.daysInMonth,
        }),
      });
      const json = await res.json();
      if (res.ok && data) {
        const nextAssets = json.assets as ContentAsset[];
        setData({
          ...data,
          business: json.business || data.business,
          trends: json.trends || data.trends,
          assets: nextAssets,
          connections: json.connections || data.connections,
          activities: json.activities || data.activities,
          stats: json.stats || data.stats,
        });
        if (nextAssets[0]) setSelectedAssetId(nextAssets[0].id);
        if (promptToRun) setBusinessPrompt("");
        playGlobeSortAnimation(nextAssets);
        setToast(
          `${json.business?.name}: ${json.trends?.length || 7} live trends analyzed · ${nextAssets.length} videos & photos generated.`,
        );
      } else {
        setSorting(false);
      }
    } catch {
      setSorting(false);
    }
  };

  const handleSaveBusiness = async (
    patch: Partial<BusinessProfile> & { rescanTrends?: boolean },
  ) => {
    const res = await fetch("/api/business", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (res.ok && data) {
      setData({
        ...data,
        business: json.business,
        trends: json.trends || data.trends,
        connections: json.connections || data.connections,
        activities: json.activities || data.activities,
      });
    }
  };

  const handleScanTrends = async () => {
    setScanningTrends(true);
    try {
      const res = await fetch("/api/trends", { method: "POST" });
      const json = await res.json();
      if (res.ok && data) {
        setData({
          ...data,
          trends: json.trends,
          activities: json.activities || data.activities,
        });
      }
    } finally {
      setScanningTrends(false);
    }
  };

  const handleGenerateFromTrend = async (
    trendId: string,
    mode: "single" | "campaign",
    format?: AssetFormat,
  ) => {
    setGeneratingTrendId(trendId);
    try {
      const res = await fetch("/api/machine/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, trendId, format }),
      });
      const json = await res.json();
      if (res.ok && data) {
        const created = (json.created as ContentAsset[]).map((a, idx) => ({
          ...a,
          calendarDay: a.calendarDay ?? 17 + idx,
          calendarSlot: a.calendarSlot ?? (a.format === "video_reel" ? 0 : 2),
          slotKind: a.slotKind ?? (a.format === "video_reel" ? "reel" : "carousel"),
          cardTheme: a.cardTheme ?? (idx % 2 === 0 ? "photo" : "burgundy"),
        }));
        const nextAssets = [...created, ...data.assets];
        setData({
          ...data,
          assets: nextAssets,
          trends: json.trends || data.trends,
          activities: json.activities || data.activities,
          stats: json.stats || data.stats,
        });
        setLandedIds((prev) => {
          const next = new Set(prev);
          created.forEach((c) => next.add(c.id));
          return next;
        });
        if (created[0]) setSelectedAssetId(created[0].id);
        setDrawer("review");
      }
    } finally {
      setGeneratingTrendId(null);
    }
  };

  const handleReviewAction = async (
    assetId: string,
    payload: {
      action:
        | "approve"
        | "remake"
        | "undo"
        | "schedule"
        | "share_now"
        | "update_copy"
        | "delete";
      note?: string;
      rating?: number;
      visualStyle?: VisualStyle;
      platforms?: SocialPlatform[];
      scheduledAt?: string;
      autoShare?: boolean;
      hook?: string;
      cta?: string;
      platformCaption?: { platform: SocialPlatform; caption: string };
    },
  ) => {
    setBusyAssetId(assetId);
    try {
      const res = await fetch(`/api/assets/${assetId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({
          ...data,
          business: json.business || data.business,
          assets: json.assets || data.assets,
          activities: json.activities || data.activities,
          stats: json.stats || data.stats,
        });
        if (payload.action === "delete") {
          setSelectedAssetId((json.assets as ContentAsset[])[0]?.id || null);
        } else if (payload.action === "approve" || payload.action === "share_now") {
          setToast(
            `Auto-shared across ${json.asset?.publishReceipts?.length || 6} platforms.`,
          );
        } else if (payload.action === "remake") {
          setToast(
            `Remade in ${(json.asset?.generatedInMs / 1000 || 3.4).toFixed(1)}s using your note.`,
          );
        } else if (payload.action === "undo") {
          setToast("Restored previous version before last remake.");
        } else if (payload.action === "schedule" && json.asset?.scheduledAt) {
          setToast(
            `Scheduled for ${new Date(json.asset.scheduledAt).toLocaleString()} — auto-poster armed.`,
          );
        }
      }
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleApproveAll = async () => {
    setApprovingAll(true);
    try {
      const res = await fetch("/api/assets/approve-all", { method: "POST" });
      const json = await res.json();
      if (res.ok && data) {
        setData({
          ...data,
          assets: json.assets,
          activities: json.activities,
          stats: json.stats,
        });
        setToast(
          `Auto-shared ${json.sharedAssets} posts to ${json.totalChannels} social endpoints.`,
        );
      }
    } finally {
      setApprovingAll(false);
    }
  };

  const handleUpdateConnection = async (payload: {
    platform?: SocialPlatform;
    connected?: boolean;
    autoPublishEnabled?: boolean;
    handle?: string;
    secrets?: Partial<VaultSecrets>;
  }) => {
    const res = await fetch("/api/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok && data) {
      setData({
        ...data,
        connections: json.connections || data.connections,
        business: json.business || data.business,
        activities: json.activities || data.activities,
        vaultStatus: json.vaultStatus || data.vaultStatus,
      });
    }
  };

  const slotMap = useMemo(() => {
    const map = new Map<string, { asset: ContentAsset; index: number }>();
    if (!data) return map;
    data.assets.forEach((asset, index) => {
      if (!landedIds.has(asset.id)) return;
      if (typeof asset.calendarDay === "number" && typeof asset.calendarSlot === "number") {
        map.set(`${asset.calendarDay}-${asset.calendarSlot}`, { asset, index });
      }
    });
    return map;
  }, [data, landedIds]);

  const liveKpis = useMemo(() => {
    if (!data) {
      return { total: 0, reels: 0, carousels: 0, statics: 0, stories: 0, days: 0 };
    }
    const landed = data.assets.filter((a) => landedIds.has(a.id));
    let reels = 0;
    let carousels = 0;
    let statics = 0;
    let stories = 0;
    const daysSet = new Set<number>();

    for (const a of landed) {
      const k = a.slotKind || (a.format === "video_reel" ? "reel" : "carousel");
      if (k === "reel") reels++;
      else if (k === "carousel") carousels++;
      else if (k === "static") statics++;
      else stories++;
      if (typeof a.calendarDay === "number") daysSet.add(a.calendarDay);
    }
    return { total: landed.length, reels, carousels, statics, stories, days: daysSet.size };
  }, [data, landedIds]);

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <p className="text-xs font-medium text-ink-3">Sorting...</p>
      </div>
    );
  }

  const pendingReviewCount = data.assets.filter(
    (a) => a.status === "awaiting_review" || a.status === "approved",
  ).length;
  const scheduledCount = data.assets.filter((a) => a.status === "scheduled").length;
  const publishedCount = data.assets.filter((a) => a.status === "published").length;
  const connectedCount = data.connections.filter((c) => c.connected).length;

  const renderDayCard = (day: number) => {
    const weekday = monthMeta.weekdayOf(day);
    const isToday = isCurrentMonth && day === todayDay;
    const filledSlots = [0, 1, 2, 3].filter((s) => slotMap.has(`${day}-${s}`));
    const dayCount = filledSlots.length;
    const allPublished =
      dayCount > 0 &&
      filledSlots.every((s) => slotMap.get(`${day}-${s}`)?.asset.status === "published");

    return (
      <div
        key={day}
        className={`flex flex-col rounded-[9px] bg-[#fbfbfa] p-1.5 transition-colors hover:bg-white ${
          isToday
            ? "ring-1.5 ring-blue-dot/70 bg-white"
            : "ring-1 ring-[#e8e8e4] hover:ring-[#d6d6d0]"
        }`}
      >
        {/* Exact Day Header matching uploaded photo: • 17 Thu   [2] */}
        <div className="mb-1.5 flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1">
            <span
              className={`size-[5px] rounded-full ${
                isToday
                  ? "bg-blue-dot"
                  : allPublished
                    ? "bg-emerald"
                    : dayCount > 0
                      ? "bg-[#d9466e]"
                      : "bg-[#d4d4ce]"
              }`}
            />
            <span className="tnum text-[10.5px] font-semibold text-ink">
              {day}
            </span>
            <span className="text-[9.5px] font-normal text-ink-3">
              {weekday}
            </span>
          </div>
          <span
            className={`tnum flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-1 text-[9px] font-semibold ${
              allPublished
                ? "bg-emerald-wash text-emerald"
                : dayCount > 0
                  ? "bg-[#fce7ec] text-[#d9466e]"
                  : "text-ink-3/65"
            }`}
          >
            {dayCount}
          </span>
        </div>

        {/* 2x2 Content Slot Grid (Reel / Reel / Carousel / Story) with Drag-and-Drop */}
        <div className="grid flex-1 grid-cols-2 gap-[4px]">
          {[0, 1, 2, 3].map((slotIdx) => {
            const key = `${day}-${slotIdx}`;
            const entry = slotMap.get(key);
            const isDropTarget = dropTargetKey === key && Boolean(draggedAssetId);
            const isBeingDragged = Boolean(entry && draggedAssetId === entry.asset.id);
            return (
              <div
                key={key}
                ref={registerSlotRef(key)}
                data-slot={key}
                draggable={Boolean(entry && !sorting)}
                onDragStart={(e) => {
                  if (!entry || sorting) return;
                  setDraggedAssetId(entry.asset.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", entry.asset.id);
                }}
                onDragEnd={() => {
                  setDraggedAssetId(null);
                  setDropTargetKey(null);
                }}
                onDragOver={(e) => {
                  if (!draggedAssetId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dropTargetKey !== key) setDropTargetKey(key);
                }}
                onDragLeave={() => {
                  if (dropTargetKey === key) setDropTargetKey(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain") || draggedAssetId;
                  setDraggedAssetId(null);
                  setDropTargetKey(null);
                  if (id) handleMoveAsset(id, day, slotIdx);
                }}
                className={`relative aspect-square overflow-hidden rounded-[5px] transition-all ${
                  isDropTarget
                    ? "ring-2 ring-emerald bg-emerald-wash/45 scale-[1.03]"
                    : entry
                      ? `animate-slot-pop bg-transparent ${isBeingDragged ? "opacity-40 scale-95" : "cursor-grab active:cursor-grabbing"}`
                      : "slot-grid-bg flex items-center justify-center border border-[#e5e5e0]"
                }`}
              >
                {entry ? (
                  <MiniEditorialTile
                    asset={entry.asset}
                    business={data.business}
                    index={entry.index}
                    size="slot"
                    onClick={() => {
                      setReviewFormatFilter("all");
                      setSelectedAssetId(entry.asset.id);
                      setDrawer("review");
                    }}
                  />
                ) : (
                  <span className="select-none text-[8px] font-normal text-[#a5a59e]">
                    {isDropTarget ? "Drop" : SLOT_LABELS[slotIdx]}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="relative min-h-screen bg-canvas text-ink">
      {/* Live Flying Card Portal Overlay */}
      <div className="pointer-events-none fixed inset-0 z-[150] overflow-hidden">
        {flyers.map((f) => (
          <div
            key={f.id}
            className="animate-flyer absolute"
            style={
              {
                left: `${f.startX}px`,
                top: `${f.startY}px`,
                "--dx": `${f.dx}px`,
                "--dy": `${f.dy}px`,
                "--rot": `${f.rot}deg`,
              } as React.CSSProperties
            }
          >
            <MiniEditorialTile
              asset={f.asset}
              business={data.business}
              index={f.index}
              size="flyer"
            />
          </div>
        ))}
      </div>

      {/* Pure Open-Canvas Editorial Workspace matching the Instagram Reel */}
      <div className="mx-auto flex min-h-screen max-w-[1660px] flex-col px-5 pb-6 pt-5 sm:px-7">
        {/* TOP ROW: Pure Open Editorial Header matching exact reference photo (clean airy right canvas!) */}
        <header className="flex flex-col justify-between gap-3 pb-4 lg:flex-row lg:items-start">
          {/* Left: Exact Title & Clean Light-Weight KPI Counters */}
          <div>
            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-ink-3">
              <span className="size-1.5 rounded-full bg-ink-3/60" />
              <span>Planned by ContentFlow AI · {data.business.name}</span>
            </div>

            <div className="mt-0.5 flex items-center gap-2">
              <h1 className="text-[1.85rem] font-normal leading-tight tracking-[-0.02em] text-ink sm:text-[2.15rem]">
                Planning my{" "}
                <span className="font-editorial-italic font-normal text-ink">
                  {monthMeta.monthName}
                </span>{" "}
                content
              </h1>
              <div className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-white/75 p-0.5 ring-1 ring-line/80">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex size-5 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                <span className="tnum px-1 text-[10px] font-medium text-ink-3">
                  {monthMeta.year}
                </span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="flex size-5 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
                  aria-label="Next month"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-2 sm:gap-x-10">
              {[
                { label: "TOTAL", value: liveKpis.total, fmt: "all" as const },
                { label: "REELS", value: liveKpis.reels, fmt: "reel" as const },
                { label: "CAROUSELS", value: liveKpis.carousels, fmt: "carousel" as const },
                { label: "STATICS", value: liveKpis.statics, fmt: "static" as const },
                { label: "STORIES", value: liveKpis.stories, fmt: "story" as const },
                { label: "DAYS PLANNED", value: liveKpis.days, fmt: null },
              ].map((kpi) =>
                kpi.fmt ? (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={() => {
                      setReviewFormatFilter(kpi.fmt);
                      setDrawer("review");
                    }}
                    title={`Preview all ${kpi.label.toLowerCase()}`}
                    className="group text-left transition-opacity hover:opacity-75"
                  >
                    <div className="text-[9px] font-medium uppercase tracking-[0.09em] text-ink-3 group-hover:text-ink">
                      {kpi.label}
                    </div>
                    <div className="tnum mt-0.5 text-[1.7rem] font-light leading-none tracking-tight text-ink">
                      {kpi.value}
                    </div>
                  </button>
                ) : (
                  <div key={kpi.label}>
                    <div className="text-[9px] font-medium uppercase tracking-[0.09em] text-ink-3">
                      {kpi.label}
                    </div>
                    <div className="tnum mt-0.5 text-[1.7rem] font-light leading-none tracking-tight text-ink">
                      {kpi.value}
                    </div>
                  </div>
                ),
              )}
            </div>
          </div>

          {/* Right: Pure airy whitespace with only an ultra-quiet inline toast when an action finishes */}
          <div className="flex items-start justify-end pt-1">
            {toast && (
              <div className="flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-ink-2 ring-1 ring-line">
                <span className="size-1.5 rounded-full bg-emerald" />
                <span>{toast}</span>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="text-ink-3 hover:text-ink"
                  aria-label="Dismiss status"
                >
                  <X className="size-3" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* EXACT 3-ZONE HORIZONTAL WORKSPACE: [Dec 1–16]  [3D Content Globe]  [Dec 17–31] */}
        <main className="grid flex-1 grid-cols-1 items-center gap-6 xl:grid-cols-[minmax(0,1fr)_370px_minmax(0,1fr)]">
          {/* LEFT CALENDAR HALF: Month 1–16 */}
          <section aria-label={`${monthMeta.monthName} 1 to 16 calendar`}>
            <div className="mb-2 flex items-center gap-1.5 px-0.5 text-[11px] font-medium text-ink-2">
              <span className="size-1.5 rounded-full bg-[#d9466e]" />
              <span>{monthMeta.monthName} 1–16</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from({ length: 16 }, (_, i) => i + 1).map((day) =>
                renderDayCard(day),
              )}
            </div>
          </section>

          {/* CENTER STAGE: Interactive 3D Content Globe + Quiet Command Dock */}
          <section
            aria-label="3D Content Globe"
            className="flex flex-col items-center justify-center py-2"
          >
            <ContentGlobe3D
              assets={data.assets}
              landedIds={landedIds}
              business={data.business}
              sorting={sorting}
              statusText={
                sorting
                  ? phaseLabel
                  : draggedAssetId
                    ? "Drop on any calendar slot to reschedule"
                    : "Sorted · Click to review · Drag tiles to reschedule"
              }
              globeRef={globeRef}
              onSelectAsset={(asset) => {
                setSelectedAssetId(asset.id);
                setDrawer("review");
              }}
            />

            {/* Whisper-quiet frosted intelligence bar neatly centered beneath the globe */}
            <div className="mt-4 flex w-full max-w-[356px] flex-col items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAutonomousIntelligence();
                }}
                className="flex w-full items-center gap-1 rounded-full bg-white/90 p-1 pl-3 shadow-[var(--shadow-card)] ring-1 ring-line transition-shadow focus-within:ring-line-strong"
              >
                <Sparkles className="size-3 shrink-0 text-ink-3" />
                <input
                  value={businessPrompt}
                  onChange={(e) => setBusinessPrompt(e.target.value)}
                  placeholder="Enter your business to automate..."
                  className="w-full bg-transparent text-[11.5px] text-ink placeholder:text-ink-3 focus:outline-none"
                  aria-label="Enter your business to analyze trends and generate content"
                />
                <button
                  type="submit"
                  disabled={sorting}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
                >
                  {sorting ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <>
                      Run
                      <ArrowRight className="size-2.5" />
                    </>
                  )}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px] font-medium text-ink-3">
                <button
                  type="button"
                  onClick={() => setDrawer("brand")}
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <Building2 className="size-2.5" />
                  Brand
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer("trends")}
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <Radar className="size-2.5" />
                  Trends ({data.trends.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer("review")}
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <Layers className="size-2.5" />
                  Review ({pendingReviewCount})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer("share")}
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <Share2 className="size-2.5" />
                  Share ({connectedCount}/6)
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer("account")}
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <Users className="size-2.5" />
                  {data.auth?.user ? data.auth.user.name.split(" ")[0] : "Workspaces"}
                </button>
                {pendingReviewCount > 0 && !sorting && (
                  <button
                    type="button"
                    onClick={handleApproveAll}
                    disabled={approvingAll}
                    className="inline-flex items-center gap-1 font-semibold text-emerald hover:text-emerald/80"
                  >
                    {approvingAll ? (
                      <Loader2 className="size-2.5 animate-spin" />
                    ) : (
                      <CheckCheck className="size-2.5" />
                    )}
                    Auto-Share All
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* RIGHT CALENDAR HALF: Month 17–End */}
          <section
            aria-label={`${monthMeta.monthName} 17 to ${monthMeta.daysInMonth} calendar`}
          >
            <div className="mb-2 flex items-center justify-between px-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-2">
                <span className="size-1.5 rounded-full bg-blue-dot" />
                <span>
                  {monthMeta.monthName} 17–{monthMeta.daysInMonth}
                </span>
              </div>
              <span className="tnum text-[10.5px] text-ink-3">
                {scheduledCount > 0
                  ? `${scheduledCount} scheduled · ${publishedCount} shared`
                  : publishedCount > 0
                    ? `${publishedCount} auto-shared`
                    : `${data.trends.length} live trends`}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from(
                { length: Math.max(0, monthMeta.daysInMonth - 16) },
                (_, i) => i + 17,
              ).map((day) => renderDayCard(day))}
            </div>
          </section>
        </main>
      </div>

      {/* SLIDE-OVER INTELLIGENCE & STUDIO DRAWERS */}
      {drawer && (
        <div
          className="fixed inset-0 z-[200] flex justify-end bg-black/25 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawer(null);
          }}
        >
          <div className="relative flex h-full w-full max-w-[1060px] flex-col bg-canvas shadow-[var(--shadow-lift)] ring-1 ring-line">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-5 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "review" as const, label: "Video/Photo Studio & Review", icon: Layers },
                  { id: "trends" as const, label: "Live Trend Intelligence", icon: Radar },
                  { id: "brand" as const, label: "Business DNA", icon: Building2 },
                  { id: "share" as const, label: "Auto-Share & API Vault", icon: Share2 },
                  { id: "account" as const, label: "Account & Workspaces", icon: Users },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = drawer === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDrawer(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-ink text-white"
                          : "bg-surface-2 text-ink-2 hover:text-ink"
                      }`}
                    >
                      <Icon className="size-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-ink-2 hover:bg-line hover:text-ink"
                aria-label="Close drawer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {drawer === "brand" && (
                <BusinessDnaView
                  business={data.business}
                  presets={data.presets}
                  onSave={async (patch) => {
                    await handleSaveBusiness(patch);
                  }}
                  onRunMachine={() => runAutonomousIntelligence()}
                  runningMachine={sorting}
                />
              )}

              {drawer === "trends" && (
                <TrendRadarView
                  business={data.business}
                  trends={data.trends}
                  scanning={scanningTrends}
                  generatingId={generatingTrendId}
                  onScanTrends={handleScanTrends}
                  onGenerateFromTrend={handleGenerateFromTrend}
                />
              )}

              {drawer === "review" && (
                <ReviewGateView
                  business={data.business}
                  assets={data.assets}
                  selectedId={selectedAssetId}
                  initialFormatFilter={reviewFormatFilter}
                  onSelect={setSelectedAssetId}
                  onReviewAction={handleReviewAction}
                  onApproveAll={handleApproveAll}
                  onGenerateNew={() => runAutonomousIntelligence()}
                  onRefreshState={fetchState}
                  busyAssetId={busyAssetId}
                  approvingAll={approvingAll}
                />
              )}

              {drawer === "share" && (
                <ConnectionsVaultView
                  connections={data.connections}
                  assets={data.assets}
                  vaultStatus={data.vaultStatus}
                  onUpdateConnection={handleUpdateConnection}
                />
              )}

              {drawer === "account" && data.auth && (
                <AccountWorkspacesView
                  auth={data.auth}
                  vaultStatus={data.vaultStatus}
                  onOpenVault={() => setDrawer("share")}
                  onWorkspaceChanged={async (msg) => {
                    hasAutoSortedRef.current = false;
                    setSelectedAssetId(null);
                    setDrawer(null);
                    setToast(msg);
                    await fetchState();
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
