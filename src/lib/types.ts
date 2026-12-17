export type SocialPlatform =
  | "instagram"
  | "pinterest"
  | "youtube_shorts"
  | "linkedin"
  | "x"
  | "facebook";

export type VisualStyle =
  | "editorial_studio"
  | "kinetic_pulse"
  | "bold_split"
  | "darkroom_cinema";

export type AssetFormat = "video_reel" | "photo_post";

export type CalendarSlotKind = "reel" | "carousel" | "static" | "story";

export type TileCardTheme =
  | "burgundy"
  | "charcoal"
  | "cream"
  | "indigo"
  | "emerald"
  | "photo";

export type AssetStatus =
  | "generating"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "publishing"
  | "published"
  | "scheduled"
  | "failed";

export interface PlatformMeta {
  id: SocialPlatform;
  label: string;
  shortLabel: string;
  aspect: "9:16" | "2:3" | "4:5" | "16:9" | "1:1";
  supportsVideo: boolean;
  supportsPhoto: boolean;
  color: string;
  maxChars: number;
}

export const PLATFORMS: PlatformMeta[] = [
  {
    id: "instagram",
    label: "Instagram Reels & Feed",
    shortLabel: "Instagram",
    aspect: "9:16",
    supportsVideo: true,
    supportsPhoto: true,
    color: "#E1306C",
    maxChars: 2200,
  },
  {
    id: "pinterest",
    label: "Pinterest Pins & Idea Video",
    shortLabel: "Pinterest",
    aspect: "2:3",
    supportsVideo: true,
    supportsPhoto: true,
    color: "#E60023",
    maxChars: 500,
  },
  {
    id: "youtube_shorts",
    label: "YouTube Shorts",
    shortLabel: "YouTube",
    aspect: "9:16",
    supportsVideo: true,
    supportsPhoto: false,
    color: "#DC2626",
    maxChars: 500,
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    shortLabel: "LinkedIn",
    aspect: "16:9",
    supportsVideo: true,
    supportsPhoto: true,
    color: "#0A66C2",
    maxChars: 3000,
  },
  {
    id: "x",
    label: "X (Twitter)",
    shortLabel: "X",
    aspect: "16:9",
    supportsVideo: true,
    supportsPhoto: true,
    color: "#18181B",
    maxChars: 280,
  },
  {
    id: "facebook",
    label: "Facebook Page & Reels",
    shortLabel: "Facebook",
    aspect: "4:5",
    supportsVideo: true,
    supportsPhoto: true,
    color: "#1877F2",
    maxChars: 2000,
  },
];

export interface PinterestPinRef {
  id: string;
  imageUrl: string;
  title: string;
  sourceUrl: string;
  boardHint: string;
}

export interface BusinessProfile {
  id: string;
  name: string;
  industry: string;
  websiteUrl: string;
  offer: string;
  targetAudience: string;
  uniqueValue: string;
  ctaText: string;
  tone: "bold" | "editorial" | "energetic" | "founder_authentic" | "luxury";
  language: string;
  brandColors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  logoDataUrl: string | null;
  samplePhoto: string;
  pinterestPins: PinterestPinRef[];
  activePlatforms: SocialPlatform[];
  autopilotEnabled: boolean;
  autoShareOnApprove: boolean;
  postingWindows: string[];
  feedbackMemory: string[];
  websiteInsights: string[];
  updatedAt: string;
}

export interface TrendSignal {
  id: string;
  title: string;
  category: string;
  marketShift: string;
  velocityScore: number; // 0-100
  saturation: "low" | "medium" | "rising";
  peakWindow: string;
  viralFormat: string;
  hookAngle: string;
  hashtags: string[];
  sourceName: string;
  sourceUrl: string;
  isLiveFeed: boolean;
  businessFitScore: number; // 0-100
  estimatedReach: string;
  detectedAt: string;
}

export interface CaptionWord {
  word: string;
  startMs: number;
  endMs: number;
}

export interface VideoBeat {
  index: number;
  startSec: number;
  endSec: number;
  kicker: string;
  headline: string;
  subline: string;
  narration: string;
  scenePhotoUrl?: string;
  sceneVideoUrl?: string;
  motionDirection?: string;
  visualPalette: [string, string, string];
  motionPreset: "zoom_in" | "pan_right" | "pulse_drop" | "split_reveal";
  captionWords: CaptionWord[];
}

export interface PlatformCopy {
  caption: string;
  hashtags: string[];
  optimalTime: string;
  viralScore: number;
  hookRating: string;
}

export interface ReviewNote {
  id: string;
  note: string;
  rating?: number;
  createdAt: string;
  applied: boolean;
}

export interface PublishReceipt {
  platform: SocialPlatform;
  status: "published" | "scheduled" | "failed";
  mode: "live" | "studio_sim";
  remoteId: string;
  postUrl: string;
  publishedAt: string;
  error?: string;
}

export interface CreativeAdMeta {
  bgWatermark?: [string, string];
  highlightWord?: string;
  taglineLeft?: string;
  taglineRight?: string;
  trapSubtitle?: string;
  splitLeftLabel?: string;
  splitRightLabel?: string;
  streetStops?: Array<{ title: string; subtitle: string; icon: "ads" | "leads" | "ai" | "chat" | "reel" | "brand" }>;
  clarityPillars?: [string, string, string];
  strikethroughWord?: string;
  leverageWord?: string;
}

export interface ContentAsset {
  id: string;
  businessId: string;
  trendId: string;
  trendTitle: string;
  format: AssetFormat;
  slotKind?: CalendarSlotKind;
  calendarDay?: number; // 1..31
  calendarSlot?: number; // 0..3 (0=Reel1, 1=Reel2, 2=Carousel, 3=Story)
  cardTheme?: TileCardTheme;
  visualStyle: VisualStyle;
  creativeMeta?: CreativeAdMeta;
  aspectRatio: "9:16" | "4:5" | "1:1" | "16:9";
  hook: string;
  headline: string;
  subheadline: string;
  cta: string;
  durationSec: number;
  aiVideoUrl?: string | null;
  renderedMp4Url?: string | null;
  voiceAudioUrl?: string | null;
  editorialScore?: number;
  editorialIssues?: string[];
  altText?: string;
  versions?: Array<{
    savedAt: string;
    hook: string;
    cta: string;
    visualStyle: VisualStyle;
    beats: VideoBeat[];
    photoOverlay: ContentAsset["photoOverlay"];
    platformCopy: Record<SocialPlatform, PlatformCopy>;
  }>;
  pinterestSource?: PinterestPinRef | null;
  beats: VideoBeat[];
  photoOverlay: {
    badge: string;
    statValue: string;
    statLabel: string;
    headline: string;
    subline: string;
    cta: string;
    bgPhotoUrl: string;
  };
  platformCopy: Record<SocialPlatform, PlatformCopy>;
  generatedInMs: number;
  status: AssetStatus;
  rating: number | null;
  reviewNotes: ReviewNote[];
  revisionCount: number;
  targetPlatforms: SocialPlatform[];
  scheduledAt: string | null;
  publishedAt: string | null;
  publishReceipts: PublishReceipt[];
  metrics: {
    views: number;
    likes: number;
    shares: number;
    clicks: number;
    engagementRate: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PlatformConnection {
  platform: SocialPlatform;
  connected: boolean;
  mode: "live" | "studio_sim";
  accountName: string;
  handle: string;
  autoPublishEnabled: boolean;
  lastSyncedAt: string;
}

export interface ActivityEvent {
  id: string;
  stage: "brand" | "trends" | "factory" | "review" | "share";
  title: string;
  detail: string;
  durationMs?: number;
  status: "ok" | "running" | "warn" | "error";
  createdAt: string;
}

export interface VaultSecrets {
  flowApiUrl?: string;
  flowApiKey?: string;
  aiGatewayUrl?: string;
  aiGatewayKey?: string;
  openaiApiKey?: string;
  elevenlabsApiKey?: string;
  elevenlabsVoiceId?: string;
  metaPageId?: string;
  metaPageToken?: string;
  metaIgUserId?: string;
  pinterestAccessToken?: string;
  pinterestBoardId?: string;
  linkedinAccessToken?: string;
  linkedinAuthorUrn?: string;
  xBearerToken?: string;
  youtubeAccessToken?: string;
  webhookUrl?: string;
}

export interface MachineState {
  business: BusinessProfile;
  trends: TrendSignal[];
  assets: ContentAsset[];
  connections: PlatformConnection[];
  activities: ActivityEvent[];
  encryptedVault: Record<string, string>;
  stats: {
    totalRuns: number;
    avgGenerationMs: number;
    autoSharedCount: number;
    approvalRate: number;
  };
}
