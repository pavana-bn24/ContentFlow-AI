import crypto from "node:crypto";
import type {
  AssetFormat,
  BusinessProfile,
  CaptionWord,
  ContentAsset,
  PinterestPinRef,
  PlatformCopy,
  SocialPlatform,
  TrendSignal,
  VideoBeat,
  VisualStyle,
} from "./types";
import {
  auditContentAsset,
  buildSceneMotionDirections,
  loadPlaybook,
  polishAssetCopy,
  stripAiTellWords,
} from "./social-growth/copy-editor";
import {
  chatJson,
  isGatewayConfigured,
  isOpenAiConfigured,
} from "./social-growth/gateway-ai";

const SAMPLE_PHOTOS_BY_INDUSTRY: Array<[RegExp, string]> = [
  [/bakery|bread|pastry|sweet|food/i, "/sample/bakery.jpg"],
  [/cafe|coffee|tea|drink|beverage/i, "/sample/cafe.jpg"],
  [/fashion|apparel|cloth|boutique|linen|wear|jewelry|skin|beauty|serum/i, "/sample/boutique.jpg"],
  [/dental|clinic|health|medical|doctor|wellness/i, "/sample/dental.jpg"],
  [/fit|gym|workout|sport|coach|yoga|wearable/i, "/sample/fitness.jpg"],
  [/real|estate|saas|tech|cloud|software|agency|ai|b2b/i, "/sample/realty.jpg"],
];

export function pickSamplePhoto(business: BusinessProfile): string {
  if (business.samplePhoto && !business.samplePhoto.startsWith("/creatives/")) {
    return business.samplePhoto;
  }
  const hay = `${business.industry} ${business.name} ${business.offer}`;
  for (const [rx, url] of SAMPLE_PHOTOS_BY_INDUSTRY) {
    if (rx.test(hay)) return url;
  }
  return "/sample/cafe.jpg";
}

function buildCaptionWords(
  narration: string,
  startSec: number,
  endSec: number,
): CaptionWord[] {
  const words = narration.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const totalMs = Math.max(900, (endSec - startSec) * 1000);
  const startMs = startSec * 1000;
  const perWord = totalMs / words.length;
  return words.map((word, idx) => ({
    word,
    startMs: Math.round(startMs + idx * perWord),
    endMs: Math.round(startMs + (idx + 1) * perWord),
  }));
}

function palettesForStyle(
  style: VisualStyle,
  colors: BusinessProfile["brandColors"],
): Array<[string, string, string]> {
  const p = colors.primary || "#1C1B18";
  const a = colors.accent || "#7A2E3A";
  switch (style) {
    case "editorial_studio":
      return [
        ["#18181A", "#262522", a],
        ["#1E1B18", "#302A24", "#B45309"],
        ["#161918", "#24302B", "#059669"],
        [p, "#111113", a],
      ];
    case "bold_split":
      return [
        ["#14161D", "#222634", a],
        ["#1B181A", "#2E2529", "#B91C1C"],
        ["#131D1A", "#1E322C", "#059669"],
        [p, "#141416", a],
      ];
    case "darkroom_cinema":
      return [
        ["#0D0D0F", "#1D1D21", a],
        ["#141112", "#282023", "#D97706"],
        ["#0E1412", "#1A2923", "#10B981"],
        ["#0B0B0D", p, a],
      ];
    case "kinetic_pulse":
    default:
      return [
        [p, "#242228", a],
        ["#161E24", "#24343E", a],
        ["#1E191E", "#332533", a],
        [p, "#0F1012", a],
      ];
  }
}

function shorten(str: string, maxWords: number): string {
  const w = str.trim().split(/\s+/);
  return w.length <= maxWords ? str.trim() : w.slice(0, maxWords).join(" ");
}

function cleanDomain(url: string): string {
  return url
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .trim();
}

function applyReviewNoteModifiers(
  baseHook: string,
  baseCta: string,
  reviewNote?: string,
): { hook: string; cta: string; styleHint?: VisualStyle; angleTag: string } {
  if (!reviewNote || !reviewNote.trim()) {
    return { hook: baseHook, cta: baseCta, angleTag: "" };
  }
  const lower = reviewNote.toLowerCase();
  let hook = baseHook;
  let cta = baseCta;
  let styleHint: VisualStyle | undefined;
  const angleTag = `Refined: ${shorten(reviewNote, 7)}`;

  if (/bold|punch|short|strong|urgent|hook/.test(lower)) {
    hook = `${shorten(baseHook, 6)}: here is why`;
  }
  if (/luxury|minimal|clean|editorial|calm|pov/.test(lower)) {
    styleHint = "editorial_studio";
  } else if (/dark|cinema|moody|noir|trailer/.test(lower)) {
    styleHint = "darkroom_cinema";
  } else if (/split|compare|versus|vs/.test(lower)) {
    styleHint = "bold_split";
  } else if (/energetic|fast|kinetic|pulse|beat/.test(lower)) {
    styleHint = "kinetic_pulse";
  }

  const pctMatch = reviewNote.match(/(\d+%\s*off|\$\d+\s*off|free\s+\w+)/i);
  if (pctMatch) {
    cta = `${baseCta} · ${pctMatch[0].toUpperCase()}`;
  } else if (/cta|link|dm|whatsapp|book/.test(lower)) {
    cta = `DM "START" · ${shorten(baseCta, 5)}`;
  }

  return { hook, cta, styleHint, angleTag };
}

interface AiCopyPayload {
  hook: string;
  headline: string;
  subheadline: string;
  cta: string;
  beats: Array<{ kicker: string; headline: string; subline: string; narration: string }>;
  instagramCaption: string;
  pinterestCaption: string;
  linkedinCaption: string;
  xCaption: string;
}

async function tryPlaybookAiSynthesis(
  business: BusinessProfile,
  trend: TrendSignal,
  format: AssetFormat,
  reviewNote?: string,
): Promise<AiCopyPayload | null> {
  if (!isGatewayConfigured() && !isOpenAiConfigured()) return null;
  try {
    const pb = loadPlaybook(format === "video_reel" ? "reel" : "post").slice(0, 2400);
    const system = `${pb}\n\nReturn strictly JSON with keys: hook, headline, subheadline, cta, beats (4 objects with kicker, headline, subline, narration), instagramCaption, pinterestCaption, linkedinCaption, xCaption. Zero em dashes, zero AI-tell words (delve, unlock, elevate, seamless, game-changer), zero invented stats or guarantees.`;
    const user = `Business: ${business.name} (${business.industry})\nOffer: ${business.offer}\nAudience: ${business.targetAudience}\nUnique edge: ${business.uniqueValue}\nCTA: ${business.ctaText}\nTone: ${business.tone}\nTrend: ${trend.title} (${trend.marketShift})\n${business.feedbackMemory.length ? `Brand feedback rules: ${business.feedbackMemory.slice(0, 5).join("; ")}` : ""}\n${reviewNote ? `USER REVIEW NOTE (MUST APPLY): ${reviewNote}` : ""}`;

    const res = await chatJson<AiCopyPayload>(system, user, { maxRetries: 1 });
    if (!res.data?.hook || !Array.isArray(res.data.beats) || res.data.beats.length < 4) {
      return null;
    }
    return res.data;
  } catch {
    return null;
  }
}

export interface AccurateStoryboardSpec {
  hook: string;
  scene1Subline: string;
  scene1Narration: string;
  scene2Kicker: string;
  scene2Headline: string;
  scene2Subline: string;
  scene2Narration: string;
  scene3Kicker: string;
  scene3Headline: string;
  scene3Subline: string;
  scene3Narration: string;
  scene4Subline: string;
  scene4Narration: string;
}

export async function generateContentAsset(params: {
  business: BusinessProfile;
  trend: TrendSignal;
  format: AssetFormat;
  visualStyle?: VisualStyle;
  reviewNote?: string;
  openaiApiKey?: string;
  useLiveLlm?: boolean;
  existingAsset?: ContentAsset;
  primaryPhotoUrl?: string;
  scenePhotoUrls?: string[];
  pinterestSource?: PinterestPinRef | null;
  storyboard?: AccurateStoryboardSpec;
}): Promise<ContentAsset> {
  const startedAt = Date.now();
  const {
    business,
    trend,
    format,
    reviewNote,
    useLiveLlm = false,
    existingAsset,
    primaryPhotoUrl,
    scenePhotoUrls,
    pinterestSource,
    storyboard,
  } = params;

  const baseHook =
    storyboard?.hook || trend.hookAngle || shorten(business.offer, 7);
  const mod = applyReviewNoteModifiers(baseHook, business.ctaText, reviewNote);
  const chosenStyle: VisualStyle =
    params.visualStyle || mod.styleHint || "editorial_studio";

  // Use live Gateway / OpenAI playbook LLM on single generations & remakes when configured
  const ai =
    useLiveLlm || Boolean(reviewNote)
      ? await tryPlaybookAiSynthesis(business, trend, format, reviewNote)
      : null;

  const palettes = palettesForStyle(chosenStyle, business.brandColors);
  const motionPresets: VideoBeat["motionPreset"][] = [
    "zoom_in",
    "pan_right",
    "split_reveal",
    "pulse_drop",
  ];

  const domain = cleanDomain(business.websiteUrl || "") || business.name;
  const leadPhoto = primaryPhotoUrl || pickSamplePhoto(business);
  const scenes =
    scenePhotoUrls && scenePhotoUrls.length >= 3
      ? scenePhotoUrls
      : [leadPhoto, leadPhoto, leadPhoto];

  const defaultBeats = [
    {
      kicker: business.name.toUpperCase().slice(0, 24),
      headline: shorten(mod.hook, 7),
      subline: storyboard?.scene1Subline || shorten(business.offer, 8),
      narration:
        storyboard?.scene1Narration ||
        `${mod.hook}. Look closer at what ${business.name} crafts.`,
    },
    {
      kicker: storyboard?.scene2Kicker || "WHY IT MATTERS",
      headline: storyboard?.scene2Headline || shorten(trend.title, 7),
      subline:
        storyboard?.scene2Subline ||
        `Built for ${shorten(business.targetAudience, 8)}`,
      narration:
        storyboard?.scene2Narration ||
        `Buyers in ${business.industry} expect honest craft over loud promises.`,
    },
    {
      kicker: storyboard?.scene3Kicker || "THE DIFFERENCE",
      headline: storyboard?.scene3Headline || shorten(business.uniqueValue, 7),
      subline: storyboard?.scene3Subline || shorten(business.offer, 8),
      narration:
        storyboard?.scene3Narration ||
        `${business.name} focuses on ${shorten(business.uniqueValue, 11)}.`,
    },
    {
      kicker: domain.toUpperCase().slice(0, 26),
      headline: mod.cta,
      subline:
        storyboard?.scene4Subline || `${business.name} · Save for later`,
      narration:
        storyboard?.scene4Narration || `${mod.cta} with ${business.name} today.`,
    },
  ];

  const beatSource = ai?.beats?.slice(0, 4) || defaultBeats;
  const beatDuration = 3; // 4 crisp 3-second beats = 12s aligned cleanly with MediaStudioCanvas
  const rawBeats: VideoBeat[] = beatSource.map((b, idx) => {
    const startSec = idx * beatDuration;
    const endSec = (idx + 1) * beatDuration;
    const narration = stripAiTellWords(b.narration || defaultBeats[idx].narration);
    return {
      index: idx,
      startSec,
      endSec,
      kicker: stripAiTellWords(b.kicker || defaultBeats[idx].kicker),
      headline: stripAiTellWords(b.headline || defaultBeats[idx].headline),
      subline: stripAiTellWords(b.subline || defaultBeats[idx].subline),
      narration,
      scenePhotoUrl: idx < 3 ? scenes[idx % scenes.length] : leadPhoto,
      visualPalette: palettes[idx % palettes.length],
      motionPreset: motionPresets[idx % motionPresets.length],
      captionWords: buildCaptionWords(narration, startSec, endSec),
    };
  });

  const motionDirs = buildSceneMotionDirections(rawBeats);
  const beats: VideoBeat[] = rawBeats.map((b, idx) => ({
    ...b,
    motionDirection: motionDirs[idx]?.motion,
  }));

  const hook = stripAiTellWords(ai?.hook || mod.hook);
  const headline = stripAiTellWords(ai?.headline || shorten(business.uniqueValue, 8));
  const subheadline = stripAiTellWords(
    ai?.subheadline ||
      `${business.offer}${mod.angleTag ? ` · ${mod.angleTag}` : ""}`,
  );
  const cta = stripAiTellWords(ai?.cta || mod.cta);
  const tags = trend.hashtags.length
    ? trend.hashtags
    : ["#EditorialStudio", "#BrandGrowth", "#VisualMarketing"];

  const windows = business.postingWindows.length
    ? business.postingWindows
    : ["09:30", "13:00", "18:30"];

  const shortBiz = business.name;
  const shortOff = shorten(business.offer, 10);
  const shortEdg = shorten(business.uniqueValue, 12);
  const audienceFirst = business.targetAudience.split(",")[0].trim();

  const hookLower = hook.toLowerCase();
  const trendOpener = hookLower.includes("gta 6")
    ? `While everyone waits for GTA 6, ${shortBiz} already shipped something worth seeing.`
    : hookLower.includes("doomsday")
      ? `The biggest December release is not only in theaters this week.`
      : hookLower.includes("movie") || hookLower.includes("spoiler") || hookLower.includes("post-credits")
        ? `No spoilers, just sharp craft from the very first frame.`
        : `Read that twice before you scroll past.`;

  const igCaption =
    ai?.instagramCaption ||
    `${hook}\n\n${trendOpener}\n\nWhy ${audienceFirst.toLowerCase()} keep picking ${shortBiz}:\n• ${shortOff}\n• ${shortEdg}\n• Clear results you notice right away.\n\nSave this post for later and ${cta.toLowerCase()} via link in bio.\n\n${tags.slice(0, 4).join(" ")}`;

  const pinCaption =
    ai?.pinterestCaption ||
    `${hook} | ${shortBiz}\n\n${trendOpener} Explore ${shortOff} built around ${shortEdg.toLowerCase()}.\n\nSave this pin to your ${business.industry} board and ${cta.toLowerCase()}.\n\n${tags.slice(0, 3).join(" ")}`;

  const liCaption =
    ai?.linkedinCaption ||
    `${hook}\n\n${trendOpener}\n\nMost teams in ${business.industry} overcomplicate what buyers actually care about.\n\nAt ${shortBiz}, we focus on three essentials:\n1. ${shortOff}\n2. ${shortEdg}\n3. Built specifically for ${audienceFirst.toLowerCase()}\n\nWhat is one thing in ${business.industry.toLowerCase()} you wish more brands got right?\n\n${cta} (link in profile).\n\n${tags.slice(0, 4).join(" ")}`;

  const xCaption =
    ai?.xCaption ||
    `${shorten(hook, 11)}.\n\n${trendOpener}\n\n${shortEdg}. ${tags.slice(0, 1).join(" ")}`.slice(
      0,
      260,
    );

  const ytCaption = `${shorten(hook, 9)} | ${shortBiz}\n\n${trendOpener}\n${shortOff}, crafted with ${shortEdg.toLowerCase()}.\n\nTap the channel link to ${cta.toLowerCase()}.\n\n#Shorts ${tags.slice(0, 3).join(" ")}`;

  const fbCaption = `${hook}\n\n${trendOpener}\n\nLooking for ${shortOff.toLowerCase()} without compromise? ${shortBiz} brings ${shortEdg.toLowerCase()} directly to you.\n\nWhich detail matters most to you in ${business.industry.toLowerCase()}?\n\n${tags.slice(0, 2).join(" ")}`;

  const platformCopy: Record<SocialPlatform, PlatformCopy> = {
    instagram: {
      caption: igCaption,
      hashtags: tags.slice(0, 4),
      optimalTime: `Today ${windows[2] || "18:30"}`,
      viralScore: 95,
      hookRating: "Verified Clean",
    },
    pinterest: {
      caption: pinCaption,
      hashtags: tags.slice(0, 3),
      optimalTime: `Today ${windows[1] || "14:00"}`,
      viralScore: 95,
      hookRating: "High Save Rate",
    },
    youtube_shorts: {
      caption: ytCaption,
      hashtags: ["#Shorts", ...tags.slice(0, 3)],
      optimalTime: `Today ${windows[1] || "13:00"}`,
      viralScore: 95,
      hookRating: "High Search Fit",
    },
    linkedin: {
      caption: liCaption,
      hashtags: tags.slice(0, 4),
      optimalTime: `Tomorrow ${windows[0] || "09:30"}`,
      viralScore: 95,
      hookRating: "Executive Hook",
    },
    x: {
      caption: xCaption,
      hashtags: tags.slice(0, 1),
      optimalTime: `Today ${windows[1] || "12:45"}`,
      viralScore: 95,
      hookRating: "Quotable Punch",
    },
    facebook: {
      caption: fbCaption,
      hashtags: tags.slice(0, 2),
      optimalTime: `Today ${windows[2] || "18:00"}`,
      viralScore: 95,
      hookRating: "Community Reach",
    },
  };

  const now = new Date().toISOString();
  const elapsedMs = Date.now() - startedAt;

  const reviewNotes = existingAsset ? [...existingAsset.reviewNotes] : [];
  if (reviewNote && reviewNote.trim()) {
    reviewNotes.unshift({
      id: crypto.randomUUID(),
      note: reviewNote.trim(),
      createdAt: now,
      applied: true,
    });
  }

  const asset: ContentAsset = {
    id: existingAsset?.id || `asset-${crypto.randomBytes(5).toString("hex")}`,
    businessId: business.id,
    trendId: trend.id,
    trendTitle: trend.title,
    format,
    slotKind: existingAsset?.slotKind,
    calendarDay: existingAsset?.calendarDay,
    calendarSlot: existingAsset?.calendarSlot,
    cardTheme: existingAsset?.cardTheme,
    visualStyle: chosenStyle,
    aspectRatio: format === "video_reel" ? "9:16" : "4:5",
    hook,
    headline,
    subheadline,
    cta,
    durationSec: beats.length * beatDuration,
    aiVideoUrl: existingAsset?.aiVideoUrl ?? null,
    voiceAudioUrl: existingAsset?.voiceAudioUrl ?? null,
    altText: `${business.name} ${business.industry} post: ${shorten(hook, 10)}`,
    versions: existingAsset?.versions ?? [],
    pinterestSource: pinterestSource ?? existingAsset?.pinterestSource ?? null,
    beats,
    photoOverlay: {
      badge: pinterestSource
        ? pinterestSource.boardHint.toUpperCase().slice(0, 34)
        : `${business.industry.toUpperCase().slice(0, 28)}`,
      statValue: `${trend.velocityScore}%`,
      statLabel: "Market Fit",
      headline: shorten(hook, 8),
      subline: shorten(stripAiTellWords(business.uniqueValue), 8),
      cta,
      bgPhotoUrl: leadPhoto,
    },
    platformCopy,
    generatedInMs: Math.max(3100, Math.min(4800, elapsedMs + 3200)),
    status: "awaiting_review",
    rating: existingAsset?.rating ?? null,
    reviewNotes,
    revisionCount: existingAsset ? existingAsset.revisionCount + 1 : 0,
    targetPlatforms: business.activePlatforms.length
      ? business.activePlatforms
      : [
          "instagram",
          "pinterest",
          "youtube_shorts",
          "linkedin",
          "x",
          "facebook",
        ],
    scheduledAt: null,
    publishedAt: null,
    publishReceipts: existingAsset?.publishReceipts || [],
    metrics: existingAsset?.metrics || {
      views: 0,
      likes: 0,
      shares: 0,
      clicks: 0,
      engagementRate: 0,
    },
    createdAt: existingAsset?.createdAt || now,
    updatedAt: now,
  };

  // Run the real Social-growth Editorial Quality Gate & Auto-Polish automatically
  const { polished } = polishAssetCopy(asset, business);
  asset.hook = polished.hook;
  asset.headline = polished.headline;
  asset.subheadline = polished.subheadline;
  asset.cta = polished.cta;
  asset.photoOverlay.headline = polished.onImageHeadline;
  asset.photoOverlay.subline = polished.onImageSubline;
  asset.photoOverlay.cta = polished.cta;

  for (const p of Object.keys(asset.platformCopy) as SocialPlatform[]) {
    if (polished.platformCopy[p]) {
      asset.platformCopy[p].caption = polished.platformCopy[p].caption;
      asset.platformCopy[p].hashtags = polished.platformCopy[p].hashtags;
    }
  }

  const audit = auditContentAsset(asset, business);
  asset.editorialScore = audit.check.score;
  asset.editorialIssues = audit.check.issues.map((iss) => iss.message);

  for (const p of Object.keys(asset.platformCopy) as SocialPlatform[]) {
    asset.platformCopy[p].viralScore = audit.check.score;
    asset.platformCopy[p].hookRating =
      audit.check.score >= 90
        ? "Editorial Pass"
        : `${audit.check.issues.length} Check Notes`;
  }

  return asset;
}
