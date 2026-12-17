/**
 * Automated Editorial Quality Gate & Playbook Loader.
 * Ported from social-growth-ref/web/src/lib/engine.ts (`checks()`) & playbooks/saas/editor.md
 * for ContentFlow OS (Instagram, Pinterest, YouTube Shorts, LinkedIn, X, Facebook).
 */
import fs from "node:fs";
import path from "node:path";
import type {
  BusinessProfile,
  ContentAsset,
  SocialPlatform,
  VideoBeat,
} from "@/lib/types";
import { motionPrompt } from "./flow-engine";

export const PLAYBOOK_NAMES = [
  "post",
  "reel",
  "editor",
  "brand_profile",
  "month_plan",
] as const;

export type PlaybookName = (typeof PLAYBOOK_NAMES)[number];

export interface PlaybookInfo {
  name: PlaybookName;
  exists: boolean;
  bytes: number;
  title: string;
}

const PLAYBOOK_DIR = path.join(process.cwd(), "src", "playbooks");

/**
 * Loads one markdown playbook from `src/playbooks/<name>.md` safely via allowlist.
 */
export function loadPlaybook(name: PlaybookName): string {
  if (!PLAYBOOK_NAMES.includes(name)) {
    throw new Error(`Unknown playbook: ${String(name)}`);
  }
  const filePath = path.join(PLAYBOOK_DIR, `${name}.md`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Playbook file missing: src/playbooks/${name}.md`);
  }
  return fs.readFileSync(filePath, "utf8");
}

export function listAvailablePlaybooks(): PlaybookInfo[] {
  return PLAYBOOK_NAMES.map((name) => {
    const filePath = path.join(PLAYBOOK_DIR, `${name}.md`);
    if (!fs.existsSync(filePath)) {
      return { name, exists: false, bytes: 0, title: name };
    }
    const content = fs.readFileSync(filePath, "utf8");
    const firstHeading =
      content
        .split(/\r?\n/)
        .find((l) => l.trim().startsWith("#"))
        ?.replace(/^#+\s*/, "")
        .trim() || name;
    return {
      name,
      exists: true,
      bytes: Buffer.byteLength(content, "utf8"),
      title: firstHeading,
    };
  });
}

export const AI_TELL_WORDS = [
  "delve",
  "game-changer",
  "game changer",
  "unlock",
  "elevate",
  "seamless",
  "seamlessly",
] as const;

export const CAMERA_MOVES = [
  "Slow push-in",
  "Gentle dolly right",
  "Slow pull-back",
  "Slow tilt up",
  "Gentle dolly left",
  "Slight arc",
  "Locked-off tripod shot",
  "Subtle rack focus",
] as const;

export const BANNED_MOTION_ACTIONS: RegExp =
  /\b(pick(?:s|ing)?\s+up|hand(?:s|ing)?\s+over|hands?\s+(?:fold|pack|pour|cut|tie|open|close|grab)|(?:fold|pack|pour|cut|spin)(?:s|ing)|cutting|spinning|t(?:ies|ying)|(?:open|clos)(?:e|es|ing)\s+(?:a|an|the|it|them|box(?:es)?|door|lid|jar|bag|package|bottle|drawer|laptop)|whip\s+pan|fast\s+(?:zoom|pan|cut|move)|slow[-\s]motion|morph(?:s|ing)?|screen\s+chang(?:e|es|ing)|(?:objects?|items?|products?)\s+(?:appear(?:s|ing)?|disappear(?:s|ing)?|vanish(?:es|ing)?|multipl(?:y|ies|ying)|chang(?:e|es|ing)))\b/i;

const AI_TELL_REGEX =
  /\b(delv(?:e|es|ed|ing)|game[-\s]?chang(?:er|ers|ing)|unlock(?:s|ed|ing)?|elevat(?:e|es|ed|ing)|seamless(?:ly)?)\b/gi;

const GUARANTEE_REGEX = /(?:\bguarantee(?:d|s|ing)?\b|\b100%(?!\w))/gi;

const SYNTHETIC_CLICHE_REGEX =
  /(?:in today['’]s fast-paced world|\bit['’]s not (?:just )?[^,.;\n]{2,36},\s*it['’]s\s+)/gi;

const ENGAGEMENT_BAIT_REGEX =
  /\bcomment\s+["'“”]?((?:yes|me|info|link|below))["'“”]?(?:\s+below)?/gi;

const FILLER_PHRASES: Array<[RegExp, string]> = [
  [/in today['’]s fast-paced world,?\s*/gi, ""],
  [/\bit['’]s not (?:just )?([^,.;\n]{2,36}),\s*it['’]s\s+/gi, "It is "],
  [/\s*—\s*/g, ", "],
  [/\s*–\s*/g, " - "],
];

const AI_WORD_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bdelving\b/gi, "looking closely"],
  [/\bdelves\b/gi, "looks closely"],
  [/\bdelved\b/gi, "looked closely"],
  [/\bdelve\b/gi, "look closely"],
  [/\bgame[-\s]?changers\b/gi, "standouts"],
  [/\bgame[-\s]?changer\b/gi, "real shift"],
  [/\bgame[-\s]?changing\b/gi, "practical"],
  [/\bunlocking\b/gi, "opening up"],
  [/\bunlocks\b/gi, "opens up"],
  [/\bunlocked\b/gi, "opened up"],
  [/\bunlock\b/gi, "open up"],
  [/\belevating\b/gi, "sharpening"],
  [/\belevates\b/gi, "sharpens"],
  [/\belevated\b/gi, "refined"],
  [/\belevate\b/gi, "sharpen"],
  [/\bseamlessly\b/gi, "smoothly"],
  [/\bseamless\b/gi, "smooth"],
  [/\bguaranteeing\b/gi, "standing behind"],
  [/\bguaranteed\b/gi, "built to last"],
  [/\bguarantee(?:s)?\b/gi, "stand behind"],
  [/\b100%(?!\w)/g, "fully"],
];

function preserveCase(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  if (source === source.toUpperCase() && /[A-Z]/.test(source)) {
    return replacement.toUpperCase();
  }
  if (/^[A-Z]/.test(source)) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Removes AI-tell words (`delve`, `game-changer`, `unlock`, `elevate`, `seamless`),
 * guarantee/100% hype claims, em dashes, and synthetic filler phrases while
 * preserving line breaks, hashtags, and natural casing.
 */
export function stripAiTellWords(text: string): string {
  if (!text) return "";
  let out = text;

  for (const [rx, rep] of FILLER_PHRASES) {
    out = out.replace(rx, rep);
  }

  for (const [rx, rep] of AI_WORD_REPLACEMENTS) {
    out = out.replace(rx, (match) => preserveCase(match, rep));
  }

  return out
    .split("\n")
    .map((line) =>
      line
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\s+([,.;!?])/g, "$1")
        .trim(),
    )
    .join("\n")
    .trim();
}

export interface EditorialSceneInput {
  visualPrompt?: string;
  visual_prompt?: string;
  motion?: string;
  onScreenText?: string;
  on_screen_text?: string;
  spoken?: string;
}

export interface EditorialCheckInput {
  type: "post" | "reel";
  instagramCaption?: string;
  instagram_caption?: string;
  instagramHashtags?: string[];
  facebookPost?: string;
  facebook_post?: string;
  facebookHashtags?: string[];
  xPost?: string;
  x_post?: string;
  pinterestDescription?: string;
  linkedinPost?: string;
  linkedin_post?: string;
  youtubeShortsCaption?: string;
  youtube_shorts_caption?: string;
  onImageText?: string;
  on_image_text?: string;
  subText?: string;
  sub_text?: string;
  voScript?: string;
  vo_script?: string;
  durationSec?: number;
  scenes?: EditorialSceneInput[];
  allowLinks?: boolean;
}

export interface EditorialIssue {
  code: string;
  severity: "error" | "warning";
  field: string;
  message: string;
}

export interface EditorialMetrics {
  instagramFirstLineChars: number;
  instagramHashtagCount: number;
  facebookFirstLineChars: number;
  facebookHashtagCount: number;
  onImageWordCount: number;
  voWordCount: number;
  sceneCount: number;
  aiTellMatches: string[];
}

export interface EditorialCheckResult {
  passed: boolean;
  score: number;
  issues: EditorialIssue[];
  metrics: EditorialMetrics;
  summary: string;
}

export interface SceneMotionDirection {
  sceneIndex: number;
  cameraMove: string;
  visualPrompt: string;
  motion: string;
  fullFlowPrompt: string;
  wordCount: number;
}

export interface PolishedAssetCopy {
  hook: string;
  headline: string;
  subheadline: string;
  cta: string;
  onImageHeadline: string;
  onImageSubline: string;
  platformCopy: Record<SocialPlatform, { caption: string; hashtags: string[] }>;
  beats: Array<{
    index: number;
    headline: string;
    subline: string;
    narration: string;
    motion: string;
  }>;
}

export interface AssetAuditReport {
  assetId: string;
  format: ContentAsset["format"];
  check: EditorialCheckResult;
  motionDirections: SceneMotionDirection[];
  polished: PolishedAssetCopy;
}

function wordCount(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function firstLine(value: string): string {
  return (value || "").split(/\r?\n/)[0]?.trim() || "";
}

function extractHashtags(caption: string, extraTags?: string[]): string[] {
  const inline = caption.match(/#[A-Za-z0-9_]+/g) || [];
  const normalized = [
    ...inline,
    ...(extraTags || []).map((t) =>
      t.trim().startsWith("#") ? t.trim() : `#${t.trim().replace(/^#+/, "")}`,
    ),
  ]
    .map((t) => t.trim())
    .filter((t) => t.length > 1);

  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const tag of normalized) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(tag);
    }
  }
  return deduped;
}

function countEmojis(text: string): number {
  const matches = text.match(/\p{Extended_Pictographic}/gu);
  return matches ? matches.length : 0;
}

function isContentAsset(
  input: EditorialCheckInput | ContentAsset,
): input is ContentAsset {
  return (
    typeof input === "object" &&
    input !== null &&
    "platformCopy" in input &&
    "photoOverlay" in input &&
    "beats" in input
  );
}

/**
 * Generates 4 concrete, documentary-style motion directions (each >= 20 words)
 * with a distinct slow steady camera move per scene, gentle natural life,
 * natural atmosphere, and a continuity-safe end frame.
 */
export function buildSceneMotionDirections(
  scenes: Array<
    Partial<VideoBeat> & {
      visualPrompt?: string;
      visual_prompt?: string;
      motion?: string;
      onScreenText?: string;
    }
  >,
  context: {
    businessName?: string;
    industry?: string;
    tone?: string;
    fallbackSubject?: string;
  } = {},
): SceneMotionDirection[] {
  const fallbackSubject =
    context.fallbackSubject ||
    (context.businessName
      ? `${context.businessName} signature product and workspace`
      : "the hero product resting on a clean natural surface");

  const lifeByScene = [
    "Soft morning light drifts gently across the textures while the background stays calmly out of focus.",
    "Faint ambient light shifts subtly across the surface with quiet, natural depth in the softly blurred background.",
    "Gentle airflow stirs delicate edges slightly while background shapes remain calm and softly out of focus.",
    "Warm natural light settles across the hero subject with calm studio stillness throughout the background.",
  ];

  const atmosphereByScene = [
    "Warm documentary daylight, crisp shallow depth of field.",
    "Balanced natural window light, rich authentic textures and clean framing.",
    "Soft directional afternoon light, tactile detail realism.",
    "Golden editorial light, quiet grounded atmosphere with generous negative space.",
  ];

  const endFrameByScene = [
    "Ends slightly closer on the primary subject in the exact same settled position.",
    "Ends cleanly shifted to the right with every object untouched in its original place.",
    "Ends slightly wider, revealing the same calm setting and exact item count.",
    "Ends centered on the hero detail with everything holding steady for the final CTA.",
  ];

  const normalizedScenes = Array.from({ length: 4 }, (_, idx) => scenes[idx] || {});

  return normalizedScenes.map((scene, idx) => {
    const cameraMove = CAMERA_MOVES[idx % CAMERA_MOVES.length];
    const rawVisual = (
      scene.visualPrompt ||
      scene.visual_prompt ||
      [scene.kicker, scene.headline, scene.subline]
        .filter((s) => typeof s === "string" && s.trim())
        .join(", ") ||
      fallbackSubject
    )
      .replace(/\s+/g, " ")
      .trim();
    const visual = stripAiTellWords(rawVisual) || fallbackSubject;

    const existingMotion = (scene.motion || "").trim();
    const existingIsValid =
      wordCount(existingMotion) >= 12 &&
      !BANNED_MOTION_ACTIONS.test(existingMotion);

    const motion = existingIsValid
      ? stripAiTellWords(existingMotion)
      : `${cameraMove} toward ${visual}. ${lifeByScene[idx % lifeByScene.length]} ${atmosphereByScene[idx % atmosphereByScene.length]} ${endFrameByScene[idx % endFrameByScene.length]}`;

    return {
      sceneIndex: idx,
      cameraMove,
      visualPrompt: visual,
      motion,
      fullFlowPrompt: motionPrompt(visual, motion),
      wordCount: wordCount(motion),
    };
  });
}

function normalizeInput(
  input: EditorialCheckInput | ContentAsset,
): EditorialCheckInput {
  if (!isContentAsset(input)) return input;

  const isReel = input.format === "video_reel";
  const ig = input.platformCopy?.instagram;
  const fb = input.platformCopy?.facebook;
  const x = input.platformCopy?.x;
  const pin = input.platformCopy?.pinterest;
  const li = input.platformCopy?.linkedin;
  const yt = input.platformCopy?.youtube_shorts;
  const voScript = (input.beats || [])
    .map((b) => b.narration || "")
    .filter(Boolean)
    .join(" ");

  const motionDirections = isReel
    ? buildSceneMotionDirections(input.beats || [], {
        fallbackSubject: input.headline || input.hook,
      })
    : [];

  return {
    type: isReel ? "reel" : "post",
    instagramCaption: ig?.caption || "",
    instagramHashtags: ig?.hashtags || [],
    facebookPost: fb?.caption || "",
    facebookHashtags: fb?.hashtags || [],
    xPost: x?.caption || "",
    pinterestDescription: pin?.caption || "",
    linkedinPost: li?.caption || "",
    youtubeShortsCaption: yt?.caption || "",
    onImageText: input.photoOverlay?.headline || input.headline || "",
    subText: input.photoOverlay?.subline || input.subheadline || "",
    voScript,
    durationSec: input.durationSec,
    scenes: isReel
      ? (input.beats || []).map((b, i) => ({
          visualPrompt: b.headline || b.subline || input.headline,
          motion: motionDirections[i]?.motion || "",
          onScreenText: b.headline,
          spoken: b.narration,
        }))
      : [],
  };
}

/**
 * Runs Social-growth's strict automated editorial quality checks on either a raw
 * editorial package or a ContentFlow `ContentAsset`.
 */
export function runEditorialChecks(
  rawInput: EditorialCheckInput | ContentAsset,
): EditorialCheckResult {
  const input = normalizeInput(rawInput);
  const issues: EditorialIssue[] = [];

  const igCaption = input.instagramCaption ?? input.instagram_caption ?? "";
  const fbPost = input.facebookPost ?? input.facebook_post ?? "";
  const xPost = input.xPost ?? input.x_post ?? "";
  const pinDesc = input.pinterestDescription ?? "";
  const liPost = input.linkedinPost ?? input.linkedin_post ?? "";
  const ytCaption = input.youtubeShortsCaption ?? input.youtube_shorts_caption ?? "";
  const onImageText = input.onImageText ?? input.on_image_text ?? "";
  const subText = input.subText ?? input.sub_text ?? "";
  const voScript = input.voScript ?? input.vo_script ?? "";
  const scenes = input.scenes || [];

  const igFirst = firstLine(igCaption);
  const fbFirst = firstLine(fbPost);
  const igTags = extractHashtags(igCaption, input.instagramHashtags);
  const fbTags = extractHashtags(fbPost, input.facebookHashtags);
  const onImageWords = wordCount(onImageText);
  const voWords = wordCount(voScript);

  // 1. Instagram checks
  if (!igCaption.trim()) {
    issues.push({
      code: "ig_caption_missing",
      severity: "error",
      field: "instagram_caption",
      message: "Instagram caption is empty.",
    });
  } else {
    if (igFirst.length > 125) {
      issues.push({
        code: "ig_first_line_length",
        severity: "error",
        field: "instagram_caption",
        message: `Instagram first line is ${igFirst.length} chars (must be <= 125 chars to earn the 'more' tap).`,
      });
    }
    if (igTags.length < 3 || igTags.length > 5) {
      issues.push({
        code: "ig_hashtag_count",
        severity: "error",
        field: "instagram_caption",
        message: `Instagram has ${igTags.length} hashtags; needs 3–5 specific CamelCase hashtags.`,
      });
    }
    if (countEmojis(igCaption) > 1) {
      issues.push({
        code: "ig_emoji_excess",
        severity: "warning",
        field: "instagram_caption",
        message: `Instagram caption has ${countEmojis(igCaption)} emojis; keep to at most 1 emoji.`,
      });
    }
  }

  // 2. Facebook checks
  if (fbPost.trim()) {
    if (fbFirst.length > 80) {
      issues.push({
        code: "fb_first_line_length",
        severity: "error",
        field: "facebook_post",
        message: `Facebook first line is ${fbFirst.length} chars (must be <= 80 chars).`,
      });
    }
    if (fbTags.length > 2) {
      issues.push({
        code: "fb_hashtag_count",
        severity: "warning",
        field: "facebook_post",
        message: `Facebook post has ${fbTags.length} hashtags; keep to 0–2 hashtags.`,
      });
    }
  }

  // 3. X, Pinterest, LinkedIn & YouTube Shorts platform limits (Content OS extensions)
  if (xPost.trim() && xPost.length > 280) {
    issues.push({
      code: "x_char_limit",
      severity: "error",
      field: "x_post",
      message: `X post is ${xPost.length} chars (exceeds 280-char hard limit).`,
    });
  }
  if (pinDesc.trim() && pinDesc.length > 500) {
    issues.push({
      code: "pinterest_char_limit",
      severity: "warning",
      field: "pinterest_description",
      message: `Pinterest description is ${pinDesc.length} chars (recommended <= 500 chars).`,
    });
  }
  if (liPost.trim() && firstLine(liPost).length > 140) {
    issues.push({
      code: "linkedin_first_line_length",
      severity: "warning",
      field: "linkedin_post",
      message: `LinkedIn first line is ${firstLine(liPost).length} chars (recommended <= 140 chars).`,
    });
  }
  if (ytCaption.trim() && ytCaption.length > 500) {
    issues.push({
      code: "youtube_shorts_char_limit",
      severity: "warning",
      field: "youtube_shorts_caption",
      message: `YouTube Shorts description is ${ytCaption.length} chars (recommended <= 500 chars).`,
    });
  }

  // 4. On-image word budget (posts)
  if (input.type === "post") {
    if (onImageWords < 3 || onImageWords > 8) {
      issues.push({
        code: "on_image_word_budget",
        severity: "error",
        field: "on_image_text",
        message: `on_image_text has ${onImageWords} words; must be 3–8 words.`,
      });
    }
    if (subText.trim() && wordCount(subText) > 8) {
      issues.push({
        code: "sub_text_word_budget",
        severity: "warning",
        field: "sub_text",
        message: `sub_text has ${wordCount(subText)} words; keep <= 8 words.`,
      });
    }
  }

  // 5. Reel / Video 4-scene & voiceover checks
  if (input.type === "reel") {
    if (scenes.length !== 4) {
      issues.push({
        code: "reel_scene_count",
        severity: "error",
        field: "scenes",
        message: `Reel has ${scenes.length} scenes; needs exactly 4 scenes.`,
      });
    }

    const duration = input.durationSec ?? 30;
    const minVo = duration >= 24 ? 72 : Math.max(18, Math.round(duration * 2.0));
    const maxVo = duration >= 24 ? 88 : Math.round(duration * 3.4);
    if (voWords < minVo || voWords > maxVo) {
      issues.push({
        code: "reel_vo_word_count",
        severity: duration >= 24 ? "error" : "warning",
        field: "vo_script",
        message:
          duration >= 24
            ? `vo_script has ${voWords} words; must be 75–85 spoken words (72–88 acceptable) for a 30s reel.`
            : `vo_script has ${voWords} words; target ${minVo}–${maxVo} spoken words for a ${duration}s reel.`,
      });
    }

    const seenMoves = new Set<string>();
    scenes.forEach((sc, idx) => {
      const motion = (sc.motion || "").trim();
      const onScreen = (sc.onScreenText ?? sc.on_screen_text ?? "").trim();

      if (wordCount(motion) < 12) {
        issues.push({
          code: "reel_motion_vague",
          severity: "error",
          field: `scenes[${idx}].motion`,
          message: `Scene ${idx + 1} motion direction is too short (${wordCount(motion)} words); needs >= 12 words covering camera move, gentle life, atmosphere, and end frame.`,
        });
      }
      if (motion && BANNED_MOTION_ACTIONS.test(motion)) {
        issues.push({
          code: "reel_motion_banned_action",
          severity: "error",
          field: `scenes[${idx}].motion`,
          message: `Scene ${idx + 1} motion includes a banned action (hand manipulation, fast camera move, morphing, or changing screen).`,
        });
      }
      if (onScreen && wordCount(onScreen) > 6) {
        issues.push({
          code: "reel_on_screen_budget",
          severity: "warning",
          field: `scenes[${idx}].on_screen_text`,
          message: `Scene ${idx + 1} on-screen text has ${wordCount(onScreen)} words (target <= 6 words).`,
        });
      }
      const moveKey = CAMERA_MOVES.find((m) =>
        motion.toLowerCase().includes(m.toLowerCase()),
      );
      if (moveKey) {
        if (seenMoves.has(moveKey)) {
          issues.push({
            code: "reel_duplicate_camera_move",
            severity: "warning",
            field: `scenes[${idx}].motion`,
            message: `Scene ${idx + 1} repeats camera move "${moveKey}"; use a different steady move per scene.`,
          });
        }
        seenMoves.add(moveKey);
      }
    });
  }

  // 6. AI-tell words, guarantees, em-dashes, engagement bait, unverified URLs
  const combinedCopy = [
    igCaption,
    fbPost,
    xPost,
    pinDesc,
    liPost,
    ytCaption,
    onImageText,
    subText,
    voScript,
    ...scenes.map((s) => s.spoken || ""),
  ].join(" ");

  const aiTellMatches = Array.from(
    new Set(
      [
        ...(combinedCopy.match(AI_TELL_REGEX) || []),
        ...(combinedCopy.match(GUARANTEE_REGEX) || []),
        ...(combinedCopy.match(SYNTHETIC_CLICHE_REGEX) || []),
      ].map((m) => m.trim().toLowerCase()),
    ),
  );

  if (aiTellMatches.length > 0) {
    issues.push({
      code: "ai_tell_or_guarantee",
      severity: "error",
      field: "copy",
      message: `Remove AI-tell or unverified guarantee wording: ${aiTellMatches.join(", ")}.`,
    });
  }

  if (/—/.test(combinedCopy)) {
    issues.push({
      code: "em_dash_detected",
      severity: "warning",
      field: "copy",
      message: "Em dash (—) detected; replace with a comma or short sentence break.",
    });
  }

  if (ENGAGEMENT_BAIT_REGEX.test(combinedCopy)) {
    ENGAGEMENT_BAIT_REGEX.lastIndex = 0;
    issues.push({
      code: "engagement_bait",
      severity: "error",
      field: "copy",
      message: "Remove engagement bait (e.g., 'comment YES' or 'comment INFO').",
    });
  }
  ENGAGEMENT_BAIT_REGEX.lastIndex = 0;

  if (!input.allowLinks && /https?:\/\//i.test(combinedCopy)) {
    issues.push({
      code: "unverified_link",
      severity: "error",
      field: "copy",
      message: "Remove raw URLs from caption copy (use 'link in bio' or supplied CTA routes).",
    });
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warnCount = issues.filter((i) => i.severity === "warning").length;
  const score = Math.max(0, Math.min(100, 100 - errorCount * 15 - warnCount * 5));
  const passed = errorCount === 0;

  const summary = passed
    ? warnCount === 0
      ? `Passed all editorial quality gates (${score}/100).`
      : `Passed hard gates (${score}/100) with ${warnCount} minor polish suggestion${warnCount === 1 ? "" : "s"}.`
    : `Failed ${errorCount} editorial gate${errorCount === 1 ? "" : "s"} (${score}/100); auto-polish ready.`;

  return {
    passed,
    score,
    issues,
    metrics: {
      instagramFirstLineChars: igFirst.length,
      instagramHashtagCount: igTags.length,
      facebookFirstLineChars: fbFirst.length,
      facebookHashtagCount: fbTags.length,
      onImageWordCount: onImageWords,
      voWordCount: voWords,
      sceneCount: scenes.length,
      aiTellMatches,
    },
    summary,
  };
}

function clampFirstLine(caption: string, maxChars: number): string {
  const lines = caption.split(/\r?\n/);
  if (!lines.length) return "";
  if (lines[0].length <= maxChars) return caption;

  const cut = lines[0].slice(0, maxChars - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const firstPart = (lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim();
  const remainder = lines[0].slice(firstPart.length).trim();
  return [firstPart, remainder, ...lines.slice(1)].filter(Boolean).join("\n");
}

function clampWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length <= maxWords ? words.join(" ") : words.slice(0, maxWords).join(" ");
}

function fallbackHashtags(business?: Partial<BusinessProfile>): string[] {
  const rawName = (business?.name || "ContentFlow")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
  const rawIndustry = (business?.industry || "SmallBusiness")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");

  return [
    `#${rawName || "BrandCraft"}`,
    `#${rawIndustry || "LocalCraft"}`,
    "#BehindTheCraft",
    "#DailyRitual",
  ];
}

function stripEngagementBait(text: string): string {
  return text.replace(ENGAGEMENT_BAIT_REGEX, "tap the link in bio");
}

function limitEmojis(text: string, maxEmojis: number): string {
  let seen = 0;
  return text.replace(/\p{Extended_Pictographic}/gu, (emoji) => {
    seen += 1;
    return seen <= maxEmojis ? emoji : "";
  });
}

function stripInlineHashtags(text: string): { body: string; hadInlineTags: boolean } {
  const hadInlineTags = /#[A-Za-z0-9_]+/.test(text);
  if (!hadInlineTags) return { body: text, hadInlineTags: false };
  const body = text
    .split(/\r?\n/)
    .map((line) => line.replace(/#[A-Za-z0-9_]+/g, "").replace(/[ \t]{2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { body, hadInlineTags: true };
}

function fitTextWithHashtags(
  body: string,
  hashtags: string[],
  maxChars: number,
  separator = "\n\n",
): string {
  const tagLine = hashtags.join(" ").trim();
  if (!tagLine) {
    if (body.length <= maxChars) return body;
    const cut = body.slice(0, Math.max(1, maxChars - 3));
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 16 ? cut.slice(0, lastSpace) : cut).trimEnd() + "...";
  }

  const combined = body ? `${body}${separator}${tagLine}` : tagLine;
  if (combined.length <= maxChars) return combined;

  const budget = maxChars - tagLine.length - separator.length;
  if (budget <= 12) {
    return body.slice(0, Math.max(1, maxChars - 3)).trimEnd() + "...";
  }
  const cut = body.slice(0, budget - 3);
  const lastSpace = cut.lastIndexOf(" ");
  const trimmedBody = (lastSpace > 12 ? cut.slice(0, lastSpace) : cut).trimEnd() + "...";
  return `${trimmedBody}${separator}${tagLine}`;
}

/**
 * Produces an auto-polished version of a ContentFlow `ContentAsset`'s copy and
 * 4-scene motion directions without mutating the input object.
 */
export function polishAssetCopy(
  asset: ContentAsset,
  business?: Partial<BusinessProfile>,
): { polished: PolishedAssetCopy; motionDirections: SceneMotionDirection[] } {
  const cleanHook = stripEngagementBait(stripAiTellWords(asset.hook));
  const cleanHeadline = stripEngagementBait(stripAiTellWords(asset.headline));
  const cleanSubheadline = stripEngagementBait(stripAiTellWords(asset.subheadline));
  const cleanCta = stripEngagementBait(stripAiTellWords(asset.cta));

  const rawOnImage = stripEngagementBait(
    stripAiTellWords(asset.photoOverlay?.headline || cleanHeadline || cleanHook),
  );
  let onImageHeadline = clampWords(rawOnImage, 8);
  if (wordCount(onImageHeadline) < 3) {
    const candidate = [cleanHeadline, cleanHook, `${business?.name || "Fresh"} ${onImageHeadline}`.trim()]
      .find((c) => wordCount(c) >= 3);
    if (candidate) {
      onImageHeadline = clampWords(candidate, 8);
    }
  }

  const rawSubline = stripEngagementBait(
    stripAiTellWords(asset.photoOverlay?.subline || cleanSubheadline),
  );
  const onImageSubline = clampWords(rawSubline, 8);

  const defaults = fallbackHashtags(business);
  const platformCopy = {} as Record<
    SocialPlatform,
    { caption: string; hashtags: string[] }
  >;

  const allPlatforms: SocialPlatform[] = [
    "instagram",
    "pinterest",
    "youtube_shorts",
    "linkedin",
    "x",
    "facebook",
  ];

  for (const platform of allPlatforms) {
    const existing = asset.platformCopy?.[platform];
    let rawCaption = stripEngagementBait(
      stripAiTellWords(existing?.caption || cleanHook),
    );
    rawCaption = rawCaption.replace(/https?:\/\/\S+/gi, "link in bio");

    let hashtags = extractHashtags(rawCaption, existing?.hashtags || []);
    const { body: strippedBody, hadInlineTags } = stripInlineHashtags(rawCaption);
    let body = strippedBody || cleanHook;

    if (platform === "instagram") {
      body = limitEmojis(body, 1);
      body = clampFirstLine(body, 125);
      for (const fallback of defaults) {
        if (hashtags.length >= 3) break;
        if (!hashtags.some((h) => h.toLowerCase() === fallback.toLowerCase())) {
          hashtags.push(fallback);
        }
      }
      hashtags = hashtags.slice(0, 5);
    } else if (platform === "facebook") {
      body = clampFirstLine(body, 80);
      hashtags = hashtags.slice(0, 2);
    } else if (platform === "linkedin") {
      body = clampFirstLine(body, 140);
      hashtags = hashtags.slice(0, 4);
    } else if (platform === "x") {
      hashtags = hashtags.slice(0, 2);
    } else if (platform === "pinterest") {
      hashtags = hashtags.slice(0, 3);
    } else if (platform === "youtube_shorts") {
      hashtags = hashtags.slice(0, 4);
    }

    let caption =
      hadInlineTags && hashtags.length > 0
        ? `${body}\n\n${hashtags.join(" ")}`
        : body;

    if (platform === "x") {
      caption = fitTextWithHashtags(
        body,
        hadInlineTags ? hashtags : [],
        280,
        " ",
      );
    } else if (platform === "pinterest" || platform === "youtube_shorts") {
      caption = fitTextWithHashtags(
        body,
        hadInlineTags ? hashtags : [],
        500,
        "\n\n",
      );
    }

    platformCopy[platform] = { caption, hashtags };
  }

  const motionDirections = buildSceneMotionDirections(asset.beats || [], {
    businessName: business?.name,
    industry: business?.industry,
    tone: business?.tone,
    fallbackSubject: cleanHeadline || cleanHook,
  });

  const beats = (asset.beats || []).map((b, idx) => ({
    index: b.index ?? idx,
    headline: clampWords(stripEngagementBait(stripAiTellWords(b.headline)), 6),
    subline: stripEngagementBait(stripAiTellWords(b.subline)),
    narration: stripEngagementBait(stripAiTellWords(b.narration)),
    motion: motionDirections[idx]?.motion || motionDirections[0].motion,
  }));

  return {
    polished: {
      hook: cleanHook,
      headline: cleanHeadline,
      subheadline: cleanSubheadline,
      cta: cleanCta,
      onImageHeadline,
      onImageSubline,
      platformCopy,
      beats,
    },
    motionDirections,
  };
}

/**
 * Full editorial audit + auto-polish package for a ContentFlow `ContentAsset`.
 */
export function auditContentAsset(
  asset: ContentAsset,
  business?: Partial<BusinessProfile>,
): AssetAuditReport {
  const check = runEditorialChecks(asset);
  const { polished, motionDirections } = polishAssetCopy(asset, business);
  return {
    assetId: asset.id,
    format: asset.format,
    check,
    motionDirections,
    polished,
  };
}
