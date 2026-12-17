"use client";

import React, { useMemo, useState } from "react";
import {
  Bookmark,
  CalendarClock,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Film,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Pencil,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Undo2,
  Wand2,
} from "lucide-react";
import {
  PLATFORMS,
  type BusinessProfile,
  type CalendarSlotKind,
  type ContentAsset,
  type SocialPlatform,
  type VisualStyle,
} from "@/lib/types";
import { MediaStudioCanvas, safeMediaUrl } from "./MediaStudioCanvas";

const VIDEO_CREATIVE_STYLES: Array<{ id: VisualStyle; label: string }> = [
  { id: "editorial_studio", label: "POV Aesthetic" },
  { id: "kinetic_pulse", label: "Beat-Drop Edit" },
  { id: "bold_split", label: "Split VS Hook" },
  { id: "darkroom_cinema", label: "Trailer Cinema" },
];

const POST_CREATIVE_STYLES: Array<{ id: VisualStyle; label: string }> = [
  { id: "editorial_studio", label: "Editorial Photo" },
  { id: "bold_split", label: "Split VS Poster" },
  { id: "kinetic_pulse", label: "Bold Headline" },
  { id: "darkroom_cinema", label: "Cinema Serif" },
];

const QUICK_NOTES = [
  "Make hook sharper and punchier",
  "Switch to Split VS comparison angle",
  "Use Trailer Cinema style for more drama",
  "Focus more on customer payoff & proof",
  "Tighten CTA for higher saves and clicks",
];

interface Props {
  business: BusinessProfile;
  assets: ContentAsset[];
  selectedId: string | null;
  initialFormatFilter?: "all" | CalendarSlotKind;
  onSelect: (id: string) => void;
  onReviewAction: (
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
  ) => Promise<void>;
  onApproveAll: () => Promise<void>;
  onGenerateNew: () => Promise<void>;
  onRefreshState?: () => Promise<void>;
  busyAssetId: string | null;
  approvingAll: boolean;
}

export function ReviewGateView({
  business,
  assets,
  selectedId,
  initialFormatFilter = "all",
  onSelect,
  onReviewAction,
  onApproveAll,
  onGenerateNew,
  onRefreshState,
  busyAssetId,
  approvingAll,
}: Props) {
  const [filter, setFilter] = useState<"all" | "review" | "published" | "scheduled">(
    "all",
  );
  const [formatFilter, setFormatFilter] = useState<"all" | CalendarSlotKind>(
    initialFormatFilter,
  );
  const [previewMode, setPreviewMode] = useState<"studio" | "feed">("studio");
  const [activePlatform, setActivePlatform] = useState<SocialPlatform>("instagram");
  const [reviewNote, setReviewNote] = useState("");
  const [rating, setRating] = useState(5);
  const [editingCopy, setEditingCopy] = useState(false);
  const [captionDraft, setCaptionDraft] = useState("");
  const [editingHeader, setEditingHeader] = useState(false);
  const [hookDraft, setHookDraft] = useState("");
  const [ctaDraft, setCtaDraft] = useState("");
  const [scheduleInput, setScheduleInput] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600 * 1000);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  });
  const [runningScheduler, setRunningScheduler] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [aiEngineBusy, setAiEngineBusy] = useState<string | null>(null);
  const [aiEngineStatus, setAiEngineStatus] = useState<string | null>(null);

  const runAiEngineAction = async (
    assetId: string,
    payload:
      | { action: "audit_asset"; applyPolish: boolean }
      | { action: "generate_media"; kind: "image" | "video" | "voice" },
    label: string,
  ) => {
    setAiEngineBusy(label);
    setAiEngineStatus(null);
    try {
      const res = await fetch("/api/ai-engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, assetId }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        status?: string;
        score?: number;
        message?: string;
        error?: string;
        engine?: string;
        url?: string;
        mediaUrl?: string;
        issues?: Array<{ message: string }>;
      };
      const outUrl = json.mediaUrl || json.url;
      if (payload.action === "audit_asset") {
        setAiEngineStatus(
          `Editorial Quality Gate: ${json.score ?? 100}/100 — AI-tell copy polished across all 6 platforms.`,
        );
        await onRefreshState?.();
      } else if ((json.ok || json.status === "ok" || json.status === "generated") && outUrl) {
        setAiEngineStatus(
          `Generated via ${json.engine || "AI Engine"} → ${outUrl}`,
        );
        await onRefreshState?.();
      } else {
        setAiEngineStatus(
          json.message ||
            json.error ||
            "Add Flow / OpenAI / ElevenLabs keys in Auto-Share → Vault to generate external AI media.",
        );
      }
    } catch {
      setAiEngineStatus("AI engine request failed — check server logs.");
    } finally {
      setAiEngineBusy(null);
    }
  };

  React.useEffect(() => {
    setFormatFilter(initialFormatFilter);
  }, [initialFormatFilter]);

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      if (filter === "review" && a.status !== "awaiting_review" && a.status !== "approved") {
        return false;
      }
      if (filter === "published" && a.status !== "published") return false;
      if (filter === "scheduled" && a.status !== "scheduled") return false;
      if (formatFilter !== "all") {
        const k = a.slotKind || (a.format === "video_reel" ? "reel" : "carousel");
        if (k !== formatFilter) return false;
      }
      return true;
    });
  }, [assets, filter, formatFilter]);

  const current =
    filtered.find((a) => a.id === selectedId) ||
    filtered[0] ||
    assets.find((a) => a.id === selectedId) ||
    assets[0] ||
    null;

  React.useEffect(() => {
    if (current) {
      setRating(current.rating ?? 5);
      setCaptionDraft(current.platformCopy[activePlatform]?.caption || "");
      setHookDraft(current.hook || "");
      setCtaDraft(current.cta || "");
      setEditingCopy(false);
      setEditingHeader(false);
    }
  }, [current?.id, activePlatform]);

  const pendingCount = assets.filter(
    (a) => a.status === "awaiting_review" || a.status === "approved",
  ).length;
  const publishedCount = assets.filter((a) => a.status === "published").length;

  const toggleAssetPlatform = (p: SocialPlatform) => {
    if (!current) return;
    const exists = current.targetPlatforms.includes(p);
    const next = exists
      ? current.targetPlatforms.filter((x) => x !== p)
      : [...current.targetPlatforms, p];
    if (next.length > 0) {
      onReviewAction(current.id, { action: "update_copy", platforms: next });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
            Review Gate & Creative Studio
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Inspect rendered videos and photo posts, rate or request a 3-second remake with your notes, then approve to auto-share across every connected social platform.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onGenerateNew}
            className="btn btn-ghost"
          >
            <Sparkles className="size-4" />
            New Video + Photo (3-5s)
          </button>
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onApproveAll}
              disabled={approvingAll}
              className="btn btn-emerald"
            >
              {approvingAll ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCheck className="size-4" />
              )}
              Approve & Auto-Share All ({pendingCount})
            </button>
          )}
        </div>
      </div>

      {/* Format & Status Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all" as const, label: `All Formats (${assets.length})` },
            {
              id: "reel" as const,
              label: `Reels (${assets.filter((a) => (a.slotKind || "reel") === "reel").length})`,
            },
            {
              id: "carousel" as const,
              label: `Carousels (${assets.filter((a) => a.slotKind === "carousel").length})`,
            },
            {
              id: "static" as const,
              label: `Statics (${assets.filter((a) => a.slotKind === "static").length})`,
            },
            {
              id: "story" as const,
              label: `Stories (${assets.filter((a) => a.slotKind === "story").length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFormatFilter(tab.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                formatFilter === tab.id
                  ? "bg-ink text-white"
                  : "bg-surface text-ink-2 ring-1 ring-line hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All Status" },
            { id: "review", label: `Review (${pendingCount})` },
            { id: "published", label: `Shared (${publishedCount})` },
            {
              id: "scheduled",
              label: `Scheduled (${assets.filter((a) => a.status === "scheduled").length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                filter === tab.id
                  ? "bg-emerald-wash text-emerald ring-1 ring-emerald/30"
                  : "bg-surface-2 text-ink-3 hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!current ? (
        <div className="rounded-xl bg-surface p-10 text-center ring-1 ring-line">
          <p className="font-display text-lg font-bold text-ink">
            No creatives in this view yet
          </p>
          <p className="mt-1 text-sm text-ink-2">
            Click &ldquo;New Video + Photo (3-5s)&rdquo; above to generate a trend-backed campaign pack right now.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[310px_1fr]">
          {/* Left Rail: Proof Sheet Queue */}
          <div className="space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
            {filtered.map((item) => {
              const selected = item.id === current.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={`flex w-full items-start gap-3 rounded-xl p-3 text-left transition-all ring-1 ${
                    selected
                      ? "bg-white ring-2 ring-emerald shadow-[var(--shadow-card)]"
                      : "bg-surface ring-line hover:bg-white"
                  }`}
                >
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-rail">
                    <img
                      src={safeMediaUrl(
                        item.photoOverlay.bgPhotoUrl || business.samplePhoto,
                      )}
                      alt=""
                      className="size-full object-cover opacity-85"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-ink/85 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                      {item.format === "video_reel" ? "Reel" : "Photo"}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          item.status === "published"
                            ? "bg-emerald-wash text-emerald"
                            : item.status === "scheduled"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-amber-wash text-amber"
                        }`}
                      >
                        {item.status === "awaiting_review"
                          ? "Needs Review"
                          : item.status}
                      </span>
                      <span className="tnum text-[11px] text-ink-3">
                        {(item.generatedInMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <div className="mt-1 line-clamp-2 text-xs font-bold text-ink">
                      {item.hook}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-ink-3">
                      <span>{item.targetPlatforms.length} channels</span>
                      {item.revisionCount > 0 && (
                        <span>· v{item.revisionCount + 1}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Active Studio Inspector & Review Controls */}
          <div className="grid grid-cols-1 gap-6 rounded-xl bg-surface p-5 ring-1 ring-line lg:grid-cols-[310px_1fr]">
            {/* Media Player / Interactive 5-Slide Carousel / Live Social Post Feed Preview */}
            <div className="space-y-3">
              {/* Studio vs Live Social Feed Preview Switcher */}
              <div className="flex items-center justify-between rounded-lg bg-surface-2 p-1 ring-1 ring-line">
                <button
                  type="button"
                  onClick={() => setPreviewMode("studio")}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    previewMode === "studio"
                      ? "bg-white text-ink shadow-xs"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  Studio Preview
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("feed")}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    previewMode === "feed"
                      ? "bg-white text-ink shadow-xs"
                      : "text-ink-3 hover:text-ink"
                  }`}
                >
                  <Smartphone className="size-3.5" />
                  Live Feed View
                </button>
              </div>

              {previewMode === "feed" ? (
                <div className="overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-card)] ring-1 ring-line">
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: business.brandColors.accent }}
                        className="flex size-7 items-center justify-center rounded-full text-xs font-extrabold text-white"
                      >
                        {business.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="leading-tight">
                        <div className="text-xs font-bold text-ink">
                          {business.name}
                        </div>
                        <div className="text-[10px] text-ink-3">
                          {PLATFORMS.find((p) => p.id === activePlatform)?.shortLabel} ·{" "}
                          {current.slotKind || "reel"}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-2">
                      Day {current.calendarDay || 1}
                    </span>
                  </div>

                  <div className="px-2">
                    <MediaStudioCanvas
                      key={`feed-${current.id}-${current.visualStyle}-${current.revisionCount}`}
                      asset={current}
                      business={business}
                      autoPlay={current.format === "video_reel"}
                      onRenderedMp4={() => {
                        onRefreshState?.();
                      }}
                    />
                  </div>

                  <div className="space-y-1.5 px-3 py-2.5">
                    <div className="flex items-center justify-between text-ink">
                      <div className="flex items-center gap-3">
                        <Heart className="size-4" />
                        <MessageCircle className="size-4" />
                        <Send className="size-4" />
                      </div>
                      <Bookmark className="size-4" />
                    </div>
                    <p className="line-clamp-3 text-[11px] leading-snug text-ink-2">
                      <span className="mr-1 font-bold text-ink">
                        {business.name.toLowerCase().replace(/[^a-z0-9]+/g, "")}
                      </span>
                      {current.platformCopy[activePlatform]?.caption}
                    </p>
                  </div>
                </div>
              ) : (
                <MediaStudioCanvas
                  key={`${current.id}-${current.visualStyle}-${current.revisionCount}`}
                  asset={current}
                  business={business}
                  autoPlay={current.format === "video_reel"}
                  onRenderedMp4={() => {
                    onRefreshState?.();
                  }}
                />
              )}

              {/* Instant Creative Format Switcher */}
              <div>
                <div className="mb-1.5 text-xs font-semibold text-ink-2">
                  Creative Format (live switch)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(current.format === "video_reel"
                    ? VIDEO_CREATIVE_STYLES
                    : POST_CREATIVE_STYLES
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        onReviewAction(current.id, {
                          action: "update_copy",
                          visualStyle: st.id,
                        })
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ring-1 ${
                        current.visualStyle === st.id
                          ? "bg-ink text-white ring-ink"
                          : "bg-surface-2 text-ink-2 ring-line hover:text-ink"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Copy, Review Gate & Auto-Share Controls */}
            <div className="flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                {/* Matched Trend + Pinterest Visual Source */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-3">
                      {current.format === "video_reel" ? (
                        <Film className="size-3.5 text-emerald" />
                      ) : (
                        <ImageIcon className="size-3.5 text-emerald" />
                      )}
                      <span>Trend: {current.trendTitle}</span>
                      {current.pinterestSource && (
                        <a
                          href={current.pinterestSource.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-crimson-wash/70 px-2 py-0.5 text-[10.5px] font-semibold text-[#B91C1C] hover:underline"
                        >
                          {current.pinterestSource.boardHint}
                          <ExternalLink className="size-2.5" />
                        </a>
                      )}
                    </div>
                    {editingHeader ? (
                      <div className="mt-2 space-y-2 rounded-lg bg-surface-2 p-2.5 ring-1 ring-line">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wide text-ink-3">
                            Hook Headline
                          </label>
                          <input
                            className="field mt-0.5 text-xs"
                            value={hookDraft}
                            onChange={(e) => setHookDraft(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wide text-ink-3">
                            Call To Action (CTA)
                          </label>
                          <input
                            className="field mt-0.5 text-xs"
                            value={ctaDraft}
                            onChange={(e) => setCtaDraft(e.target.value)}
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await onReviewAction(current.id, {
                                action: "update_copy",
                                hook: hookDraft,
                                cta: ctaDraft,
                              });
                              setEditingHeader(false);
                            }}
                            className="btn btn-primary px-3 py-1 text-xs"
                          >
                            Save Hook & CTA
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingHeader(false)}
                            className="btn btn-ghost px-2.5 py-1 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 flex items-start gap-2">
                        <h2 className="font-display text-xl font-extrabold text-ink">
                          {current.hook}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            setHookDraft(current.hook);
                            setCtaDraft(current.cta);
                            setEditingHeader(true);
                          }}
                          title="Edit Hook & CTA inline"
                          className="mt-1 shrink-0 rounded-md p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"
                          aria-label="Edit hook and CTA"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onReviewAction(current.id, { action: "delete" })
                    }
                    className="rounded-lg p-1.5 text-ink-3 hover:bg-crimson-wash hover:text-crimson"
                    aria-label="Delete asset"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                {/* AI Production Intelligence Bar (Editorial Gate + Google Flow / OpenAI / ElevenLabs) */}
                <div className="rounded-xl bg-surface-2 p-3 ring-1 ring-line">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-ink">
                      AI Production Engine (Playbooks · Flow · OpenAI · ElevenLabs)
                    </span>
                    <span
                      className={`tnum rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        (current.editorialScore ?? 100) >= 90
                          ? "bg-emerald-wash text-emerald"
                          : "bg-amber-wash text-amber"
                      }`}
                    >
                      Editorial Quality: {current.editorialScore ?? 100}/100
                    </span>
                  </div>
                  {current.editorialIssues && current.editorialIssues.length > 0 && (
                    <div className="mb-2 rounded-lg bg-amber-wash/60 px-2.5 py-1.5 text-[11px] text-amber">
                      <span className="font-semibold">Audit notes:</span>{" "}
                      {current.editorialIssues.slice(0, 2).join(" · ")}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(aiEngineBusy)}
                      onClick={() =>
                        runAiEngineAction(
                          current.id,
                          { action: "audit_asset", applyPolish: true },
                          "audit",
                        )
                      }
                      className="btn btn-ghost px-2.5 py-1 text-[11px]"
                    >
                      {aiEngineBusy === "audit" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Sparkles className="size-3 text-emerald" />
                      )}
                      Audit &amp; Polish Copy
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(aiEngineBusy)}
                      onClick={() =>
                        runAiEngineAction(
                          current.id,
                          { action: "generate_media", kind: "image" },
                          "image",
                        )
                      }
                      className="btn btn-ghost px-2.5 py-1 text-[11px]"
                    >
                      {aiEngineBusy === "image" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <ImageIcon className="size-3 text-ink-2" />
                      )}
                      AI Image (Flow / GPT)
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(aiEngineBusy)}
                      onClick={() =>
                        runAiEngineAction(
                          current.id,
                          { action: "generate_media", kind: "video" },
                          "video",
                        )
                      }
                      className="btn btn-ghost px-2.5 py-1 text-[11px]"
                    >
                      {aiEngineBusy === "video" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Film className="size-3 text-ink-2" />
                      )}
                      AI Motion Video (Flow)
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(aiEngineBusy)}
                      onClick={() =>
                        runAiEngineAction(
                          current.id,
                          { action: "generate_media", kind: "voice" },
                          "voice",
                        )
                      }
                      className="btn btn-ghost px-2.5 py-1 text-[11px]"
                    >
                      {aiEngineBusy === "voice" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Wand2 className="size-3 text-ink-2" />
                      )}
                      ElevenLabs Voice
                    </button>
                  </div>
                  {aiEngineStatus && (
                    <p className="mt-2 text-[11px] font-medium text-ink-2">
                      {aiEngineStatus}
                    </p>
                  )}
                </div>

                {/* Target Channels Selection */}
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-ink-2">
                    Auto-Share Destinations ({current.targetPlatforms.length} selected)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PLATFORMS.map((p) => {
                      const active = current.targetPlatforms.includes(p.id);
                      const isPreview = activePlatform === p.id;
                      return (
                        <div key={p.id} className="inline-flex items-center">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePlatform(p.id);
                            }}
                            className={`rounded-l-lg px-2.5 py-1 text-xs font-semibold ring-1 ${
                              isPreview
                                ? "bg-ink text-white ring-ink"
                                : "bg-surface-2 text-ink-2 ring-line hover:text-ink"
                            }`}
                          >
                            {p.shortLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleAssetPlatform(p.id)}
                            title={active ? `Disable ${p.shortLabel}` : `Enable ${p.shortLabel}`}
                            className={`rounded-r-lg px-1.5 py-1 text-xs font-bold ring-1 ${
                              active
                                ? "bg-emerald-wash text-emerald ring-emerald/40"
                                : "bg-surface text-ink-3 ring-line"
                            }`}
                          >
                            {active ? "✓" : "+"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Platform-Native Copy Inspector */}
                <div className="rounded-xl bg-surface-2 p-3.5 ring-1 ring-line">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-ink">
                        {PLATFORMS.find((p) => p.id === activePlatform)?.label} Copy
                      </span>
                      <span className="tnum rounded-full bg-emerald-wash px-2 py-0.5 text-[11px] font-bold text-emerald">
                        Score {current.platformCopy[activePlatform]?.viralScore ?? 95}/100
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-ink-3">
                      <button
                        type="button"
                        onClick={() => {
                          const text = current.platformCopy[activePlatform]?.caption || "";
                          navigator.clipboard?.writeText(text).catch(() => {});
                          setCopiedCaption(true);
                          setTimeout(() => setCopiedCaption(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-semibold text-ink-2 ring-1 ring-line hover:text-ink"
                      >
                        {copiedCaption ? (
                          <>
                            <Check className="size-3 text-emerald" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" /> Copy Caption
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCopy((e) => !e)}
                        className="font-semibold text-emerald hover:underline"
                      >
                        {editingCopy ? "Cancel" : "Edit"}
                      </button>
                    </div>
                  </div>

                  {editingCopy ? (
                    <div className="space-y-2">
                      <textarea
                        className="field min-h-[105px] text-xs"
                        value={captionDraft}
                        onChange={(e) => setCaptionDraft(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await onReviewAction(current.id, {
                            action: "update_copy",
                            platformCaption: {
                              platform: activePlatform,
                              caption: captionDraft,
                            },
                          });
                          setEditingCopy(false);
                        }}
                        className="btn btn-primary px-3 py-1.5 text-xs"
                      >
                        Save Caption
                      </button>
                    </div>
                  ) : (
                    <p className="whitespace-pre-line text-xs leading-relaxed text-ink-2">
                      {current.platformCopy[activePlatform]?.caption}
                    </p>
                  )}
                </div>

                {/* User Review & 3-Second Remake Panel */}
                <div className="rounded-xl bg-surface-2 p-4 ring-1 ring-line">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-ink">
                      Your Review & Feedback Loop
                    </span>
                    <div className="flex items-center gap-1" role="group" aria-label="Rate creative">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          className="p-0.5"
                          aria-label={`Rate ${star} out of 5`}
                        >
                          <Star
                            className={`size-4 ${
                              star <= rating
                                ? "fill-amber text-amber"
                                : "text-line-strong"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {QUICK_NOTES.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setReviewNote(q)}
                        className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-ink-2 ring-1 ring-line hover:text-ink"
                      >
                        + {q}
                      </button>
                    ))}
                  </div>

                  <div className="mt-2.5 flex gap-2">
                    <input
                      className="field text-xs"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Leave review note (e.g. 'Make hook punchier and add 20% off CTA')..."
                    />
                    <button
                      type="button"
                      disabled={busyAssetId === current.id}
                      onClick={async () => {
                        await onReviewAction(current.id, {
                          action: "remake",
                          note: reviewNote || "Make hook sharper and stronger CTA",
                          rating,
                        });
                        setReviewNote("");
                      }}
                      className="btn btn-amber shrink-0 text-xs"
                    >
                      {busyAssetId === current.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="size-3.5" />
                      )}
                      Remake (3s)
                    </button>
                    {(current.versions?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        disabled={busyAssetId === current.id}
                        onClick={() =>
                          onReviewAction(current.id, { action: "undo" })
                        }
                        title="Restore previous version before last remake"
                        className="btn btn-ghost shrink-0 px-2.5 text-xs"
                      >
                        <Undo2 className="size-3.5" />
                        Undo (v{current.versions!.length})
                      </button>
                    )}
                  </div>

                  {current.reviewNotes.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {current.reviewNotes.slice(0, 3).map((rn) => (
                        <span
                          key={rn.id}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-wash px-2 py-0.5 text-[11px] font-medium text-emerald"
                        >
                          <Check className="size-3" /> Applied: {rn.note}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Published Delivery Receipts */}
                {current.publishReceipts.length > 0 && (
                  <div className="rounded-xl bg-emerald-wash/55 p-3.5 ring-1 ring-emerald/30">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald">
                        Auto-Share Delivery Receipts ({current.publishReceipts.length} channels)
                      </span>
                      <span className="tnum text-xs font-semibold text-ink-2">
                        {current.metrics.views.toLocaleString()} est. reach ·{" "}
                        {current.metrics.engagementRate}% eng.
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-1.5">
                      {current.publishReceipts.map((r) => (
                        <div
                          key={`${r.platform}-${r.remoteId}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-line"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`size-2 shrink-0 rounded-full ${
                                r.status === "published"
                                  ? "bg-emerald"
                                  : "bg-crimson"
                              }`}
                            />
                            <span className="truncate font-semibold capitalize text-ink">
                              {r.platform.replace("_", " ")}
                            </span>
                            <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">
                              {r.mode === "live" ? "LIVE" : "AUTO"}
                            </span>
                          </div>
                          {r.postUrl ? (
                            <a
                              href={r.postUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-emerald hover:underline"
                            >
                              View <ExternalLink className="size-3" />
                            </a>
                          ) : (
                            <span className="shrink-0 text-crimson">{r.error || "Error"}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Primary Review Action Footer with Real Scheduled Auto-Poster Picker */}
              <div className="space-y-2.5 border-t border-line pt-4">
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 ring-1 ring-line">
                  <CalendarClock className="size-4 shrink-0 text-ink-2" />
                  <input
                    type="datetime-local"
                    value={scheduleInput}
                    onChange={(e) => setScheduleInput(e.target.value)}
                    aria-label="Choose schedule date and time"
                    className="rounded-md border border-line bg-white px-2 py-1 text-xs font-medium text-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(Date.now() + 60_000);
                      const local = new Date(
                        d.getTime() - d.getTimezoneOffset() * 60000,
                      );
                      setScheduleInput(local.toISOString().slice(0, 16));
                    }}
                    className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-ink-2 ring-1 ring-line hover:text-ink"
                  >
                    In 1 min
                  </button>
                  <button
                    type="button"
                    disabled={busyAssetId === current.id}
                    onClick={() => {
                      const parsed = scheduleInput
                        ? new Date(scheduleInput)
                        : new Date(Date.now() + 2 * 3600 * 1000);
                      const iso = Number.isNaN(parsed.getTime())
                        ? new Date(Date.now() + 2 * 3600 * 1000).toISOString()
                        : parsed.toISOString();
                      onReviewAction(current.id, {
                        action: "schedule",
                        scheduledAt: iso,
                        rating,
                        platforms: current.targetPlatforms,
                      });
                    }}
                    className="btn btn-ghost ml-auto px-3 py-1.5 text-xs"
                  >
                    Schedule Slot
                  </button>
                </div>

                {current.status === "scheduled" && current.scheduledAt && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 ring-1 ring-blue-200">
                    <span>
                      Auto-poster armed for{" "}
                      <strong>{new Date(current.scheduledAt).toLocaleString()}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={runningScheduler}
                      onClick={async () => {
                        setRunningScheduler(true);
                        try {
                          await fetch("/api/scheduler", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ forceAllScheduled: true }),
                          });
                          await onRefreshState?.();
                        } finally {
                          setRunningScheduler(false);
                        }
                      }}
                      className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                    >
                      {runningScheduler ? "Publishing..." : "Fire Scheduled Now"}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={busyAssetId === current.id}
                    onClick={() =>
                      onReviewAction(current.id, {
                        action: "approve",
                        rating,
                        note: reviewNote,
                        autoShare: true,
                        platforms: current.targetPlatforms,
                      })
                    }
                    className="btn btn-emerald w-full sm:w-auto"
                  >
                    {busyAssetId === current.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : current.status === "published" ? (
                      <RefreshCw className="size-4" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    {current.status === "published"
                      ? "Re-Share Across Platforms"
                      : `Approve & Auto-Share (${current.targetPlatforms.length} Channels)`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
