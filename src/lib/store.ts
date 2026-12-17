import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  PLATFORMS,
  type ActivityEvent,
  type BusinessProfile,
  type ContentAsset,
  type MachineState,
  type PlatformConnection,
  type SocialPlatform,
  type VaultSecrets,
} from "./types";
import { openSecret, sealSecret } from "./crypto";
import {
  dbLoadWorkspaceStateFromPg,
  dbSaveWorkspaceStateToPg,
  isPostgresConfigured,
  localWorkspaceFilePath,
  sanitizeWorkspaceId,
} from "./db";

const DATA_DIR = path.join(process.cwd(), "data");
const workspaceAls = new AsyncLocalStorage<string>();

export function runWithWorkspace<T>(workspaceId: string, fn: () => Promise<T>): Promise<T> {
  return workspaceAls.run(sanitizeWorkspaceId(workspaceId), fn);
}

export function getCurrentWorkspaceId(): string {
  return workspaceAls.getStore() || "default";
}

export const BUSINESS_PRESETS: Array<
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
> = [
  {
    name: "Cardamom & Co. Artisan Bakery",
    industry: "Artisan Food & Specialty Cafe",
    websiteUrl: "https://cardamomandco.example",
    offer: "Small-batch sourdough, cardamom buns, and single-origin espresso boxes delivered warm daily",
    targetAudience: "Urban coffee lovers, weekend brunch crews, and boutique corporate gifting buyers",
    uniqueValue: "48-hour cold-fermented dough baked every morning with single-estate spices",
    ctaText: "Order today's fresh batch",
    tone: "editorial",
    brandColors: { primary: "#1C1B18", secondary: "#F5F2EB", accent: "#7A2E3A" },
    samplePhoto: "/sample/bakery.jpg",
  },
  {
    name: "Velora Organic Skincare",
    industry: "Beauty & Clean Skincare",
    websiteUrl: "https://veloraskincare.example",
    offer: "Cold-pressed Vitamin C glow serums and barrier-repair botanical moisturizers",
    targetAudience: "Ingredient-conscious skincare lovers seeking clean clinical results",
    uniqueValue: "Dermatologist-tested 15% stabilized Vitamin C with zero synthetic fragrance",
    ctaText: "Shop the Glow Serum",
    tone: "luxury",
    brandColors: { primary: "#261B1E", secondary: "#F8F3EF", accent: "#9D4E5A" },
    samplePhoto: "/sample/boutique.jpg",
  },
  {
    name: "PulseForm AI Fitness",
    industry: "Health, Fitness & Wearable Tech",
    websiteUrl: "https://pulseform.example",
    offer: "20-minute AI-guided strength & mobility workouts for busy founders and remote teams",
    targetAudience: "Busy professionals aged 25-42 who sit 8+ hours and want measurable strength gains",
    uniqueValue: "Real-time posture cues that cut workout time in half with zero gym commute",
    ctaText: "Start 14-day free trial",
    tone: "energetic",
    brandColors: { primary: "#14181F", secondary: "#F8FAFC", accent: "#C2410C" },
    samplePhoto: "/sample/fitness.jpg",
  },
  {
    name: "ApexCloud Revenue OS",
    industry: "B2B SaaS & AI Automation",
    websiteUrl: "https://apexcloud.example",
    offer: "Autonomous outbound & social revenue engine that turns buying signals into booked demos",
    targetAudience: "B2B SaaS founders, Heads of Growth, and lean sales teams (5-150 employees)",
    uniqueValue: "Replaces 5 disconnected tools with one self-optimizing pipeline in 10 minutes",
    ctaText: "Book a 5-min live walkthrough",
    tone: "bold",
    brandColors: { primary: "#131722", secondary: "#F1F5F9", accent: "#3730A3" },
    samplePhoto: "/sample/realty.jpg",
  },
];

function createDefaultState(): MachineState {
  const now = new Date().toISOString();
  const preset = BUSINESS_PRESETS[0];
  const business: BusinessProfile = {
    id: "biz-primary",
    ...preset,
    language: "English",
    logoDataUrl: null,
    pinterestPins: [],
    activePlatforms: [
      "instagram",
      "pinterest",
      "youtube_shorts",
      "linkedin",
      "x",
      "facebook",
    ],
    autopilotEnabled: true,
    autoShareOnApprove: true,
    postingWindows: ["09:30", "13:00", "18:30"],
    feedbackMemory: [
      "Keep opening hooks under 7 words with immediate product visual proof",
      "Never duplicate photos or angles across consecutive calendar days",
    ],
    websiteInsights: [
      "Pinterest editorial aesthetic active for vertical 9:16 Reels and 4:5 Carousels",
      "Strong audience retention on 12-second multi-scene craft stories",
    ],
    updatedAt: now,
  };

  const connections: PlatformConnection[] = [
    {
      platform: "instagram",
      connected: true,
      mode: "studio_sim",
      accountName: preset.name,
      handle: "@cardamomandco",
      autoPublishEnabled: true,
      lastSyncedAt: now,
    },
    {
      platform: "pinterest",
      connected: true,
      mode: "studio_sim",
      accountName: `${preset.name} Boards`,
      handle: "pinterest.com/cardamomandco",
      autoPublishEnabled: true,
      lastSyncedAt: now,
    },
    {
      platform: "youtube_shorts",
      connected: true,
      mode: "studio_sim",
      accountName: `${preset.name} Shorts`,
      handle: "@CardamomCo",
      autoPublishEnabled: true,
      lastSyncedAt: now,
    },
    {
      platform: "linkedin",
      connected: true,
      mode: "studio_sim",
      accountName: `${preset.name} Page`,
      handle: "company/cardamom-and-co",
      autoPublishEnabled: true,
      lastSyncedAt: now,
    },
    {
      platform: "x",
      connected: true,
      mode: "studio_sim",
      accountName: preset.name,
      handle: "@cardamomco",
      autoPublishEnabled: true,
      lastSyncedAt: now,
    },
    {
      platform: "facebook",
      connected: true,
      mode: "studio_sim",
      accountName: `${preset.name} FB Page`,
      handle: "fb.com/cardamomandco",
      autoPublishEnabled: true,
      lastSyncedAt: now,
    },
  ];

  const activities: ActivityEvent[] = [
    {
      id: crypto.randomUUID(),
      stage: "brand",
      title: "ContentFlow OS initialized",
      detail: `Loaded ${business.name} with Pinterest visual curation & 6 omni-channel connectors.`,
      status: "ok",
      createdAt: now,
    },
  ];

  return {
    business,
    trends: [],
    assets: [],
    connections,
    activities,
    encryptedVault: {},
    stats: {
      totalRuns: 0,
      avgGenerationMs: 3650,
      autoSharedCount: 0,
      approvalRate: 96,
    },
  };
}

export function createWorkspaceInitialState(
  brandName?: string,
  industry?: string,
): MachineState {
  const base = createDefaultState();
  if (brandName && brandName.trim()) {
    const cleanName = brandName.trim();
    const handleBase = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "") || "studio";
    base.business.name = cleanName;
    if (industry && industry.trim()) {
      base.business.industry = industry.trim();
    }
    base.business.websiteUrl = `https://${handleBase}.com`;
    base.business.updatedAt = new Date().toISOString();
    base.connections = base.connections.map((c) => ({
      ...c,
      accountName: cleanName,
      handle:
        c.platform === "facebook"
          ? `fb.com/${handleBase}`
          : c.platform === "pinterest"
            ? `pinterest.com/${handleBase}`
            : `@${handleBase}`,
    }));
  }
  return base;
}

export async function hydrateWorkspaceState(
  workspaceId?: string,
): Promise<MachineState> {
  const wsId = sanitizeWorkspaceId(workspaceId || getCurrentWorkspaceId());
  if (isPostgresConfigured()) {
    try {
      const remote = await dbLoadWorkspaceStateFromPg(wsId);
      if (remote) {
        const dbFile = localWorkspaceFilePath(wsId);
        fs.mkdirSync(path.dirname(dbFile), { recursive: true });
        const tmp = `${dbFile}.tmp.${process.pid}`;
        fs.writeFileSync(tmp, JSON.stringify(remote, null, 2), "utf8");
        fs.renameSync(tmp, dbFile);
        return remote;
      }
    } catch {
      // Fall back to local cache seamlessly
    }
  }
  return readState(wsId);
}

export function readState(workspaceId?: string): MachineState {
  const wsId = sanitizeWorkspaceId(workspaceId || getCurrentWorkspaceId());
  const dbFile = localWorkspaceFilePath(wsId);
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  if (!fs.existsSync(dbFile)) {
    const initial = createDefaultState();
    writeState(initial, wsId);
    return initial;
  }
  try {
    const raw = fs.readFileSync(dbFile, "utf8");
    const parsed = JSON.parse(raw) as MachineState;
    // Reset cleanly if an existing DB file contains unsupported legacy platform IDs
    const validIds = new Set<string>(PLATFORMS.map((p) => p.id));
    const hasLegacy = parsed.connections?.some((c) => !validIds.has(c.platform));
    if (hasLegacy) {
      const fresh = createDefaultState();
      writeState(fresh, wsId);
      return fresh;
    }
    return parsed;
  } catch {
    const fresh = createDefaultState();
    writeState(fresh, wsId);
    return fresh;
  }
}

export function writeState(state: MachineState, workspaceId?: string): void {
  const wsId = sanitizeWorkspaceId(workspaceId || getCurrentWorkspaceId());
  const dbFile = localWorkspaceFilePath(wsId);
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const tmp = `${dbFile}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tmp, dbFile);

  if (isPostgresConfigured()) {
    dbSaveWorkspaceStateToPg(wsId, state).catch(() => {
      // Non-blocking background sync to Postgres
    });
  }
}

export function pushActivity(
  state: MachineState,
  event: Omit<ActivityEvent, "id" | "createdAt">,
): ActivityEvent {
  const item: ActivityEvent = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...event,
  };
  state.activities = [item, ...state.activities].slice(0, 60);
  return item;
}

export function getVaultSecrets(state: MachineState): VaultSecrets {
  const v = state.encryptedVault || {};
  return {
    flowApiUrl: openSecret(v.flowApiUrl) || process.env.FLOW_API_URL || "",
    flowApiKey: openSecret(v.flowApiKey) || process.env.FLOW_API_KEY || "",
    aiGatewayUrl: openSecret(v.aiGatewayUrl) || process.env.AI_GATEWAY_URL || "",
    aiGatewayKey: openSecret(v.aiGatewayKey) || process.env.AI_GATEWAY_KEY || "",
    openaiApiKey: openSecret(v.openaiApiKey) || process.env.OPENAI_API_KEY || "",
    elevenlabsApiKey:
      openSecret(v.elevenlabsApiKey) || process.env.ELEVENLABS_API_KEY || "",
    elevenlabsVoiceId:
      openSecret(v.elevenlabsVoiceId) || process.env.TTS_VOICE_ID || "",
    metaPageId: openSecret(v.metaPageId) || process.env.META_PAGE_ID || "",
    metaPageToken: openSecret(v.metaPageToken) || process.env.META_PAGE_TOKEN || "",
    metaIgUserId: openSecret(v.metaIgUserId) || process.env.META_IG_USER_ID || "",
    pinterestAccessToken:
      openSecret(v.pinterestAccessToken) || process.env.PINTEREST_ACCESS_TOKEN || "",
    pinterestBoardId:
      openSecret(v.pinterestBoardId) || process.env.PINTEREST_BOARD_ID || "",
    linkedinAccessToken:
      openSecret(v.linkedinAccessToken) || process.env.LINKEDIN_ACCESS_TOKEN || "",
    linkedinAuthorUrn:
      openSecret(v.linkedinAuthorUrn) || process.env.LINKEDIN_AUTHOR_URN || "",
    xBearerToken: openSecret(v.xBearerToken) || process.env.X_BEARER_TOKEN || "",
    youtubeAccessToken:
      openSecret(v.youtubeAccessToken) || process.env.YOUTUBE_ACCESS_TOKEN || "",
    webhookUrl: openSecret(v.webhookUrl) || process.env.AUTOSHARE_WEBHOOK_URL || "",
  };
}

export function saveVaultSecrets(
  state: MachineState,
  updates: Partial<VaultSecrets>,
): void {
  state.encryptedVault = state.encryptedVault || {};
  for (const [k, val] of Object.entries(updates)) {
    if (typeof val === "string") {
      if (val.trim() === "") {
        delete state.encryptedVault[k];
      } else {
        state.encryptedVault[k] = sealSecret(val.trim());
      }
    }
  }

  const secrets = getVaultSecrets(state);
  const liveMap: Record<SocialPlatform, boolean> = {
    facebook: Boolean(secrets.metaPageId && secrets.metaPageToken),
    instagram: Boolean(secrets.metaIgUserId && secrets.metaPageToken),
    pinterest: Boolean(secrets.pinterestAccessToken && secrets.pinterestBoardId),
    linkedin: Boolean(secrets.linkedinAccessToken && secrets.linkedinAuthorUrn),
    x: Boolean(secrets.xBearerToken),
    youtube_shorts: Boolean(secrets.youtubeAccessToken),
  };

  state.connections = state.connections.map((c) => ({
    ...c,
    mode: liveMap[c.platform] ? "live" : "studio_sim",
    lastSyncedAt: new Date().toISOString(),
  }));
}

export function recalcStats(state: MachineState): void {
  const assets: ContentAsset[] = state.assets;
  const genTimes = assets.map((a) => a.generatedInMs).filter((n) => n > 0);
  const avgGenerationMs = genTimes.length
    ? Math.round(genTimes.reduce((s, n) => s + n, 0) / genTimes.length)
    : 3650;
  const published = assets.filter((a) => a.status === "published");
  const reviewed = assets.filter((a) =>
    ["approved", "published", "scheduled", "revision_requested"].includes(a.status),
  );
  const approvedOrPublished = assets.filter((a) =>
    ["approved", "published", "scheduled"].includes(a.status),
  );
  const approvalRate = reviewed.length
    ? Math.round((approvedOrPublished.length / reviewed.length) * 100)
    : 96;

  state.stats = {
    totalRuns: state.stats.totalRuns,
    avgGenerationMs,
    autoSharedCount: published.reduce(
      (sum, a) => sum + a.publishReceipts.filter((r) => r.status === "published").length,
      0,
    ),
    approvalRate,
  };
}
