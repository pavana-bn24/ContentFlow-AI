/**
 * Unified Multi-Platform Auto-Share Engine (6 Active Platforms).
 * Supports:
 * - Meta Graph API (Facebook Page + Instagram Business, upgraded from Social-growth/web/src/lib/meta.ts)
 * - Pinterest API v5 (POST /v5/pins for vertical editorial Pins & Idea Videos)
 * - LinkedIn REST Posts API (upgraded from Social-growth/linkedin-lab/server.mjs)
 * - X API v2, YouTube Shorts, and Universal n8n/Zapier Webhook dispatch
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  ContentAsset,
  PlatformConnection,
  PublishReceipt,
  SocialPlatform,
  VaultSecrets,
} from "./types";

const META_VERSION = process.env.META_GRAPH_VERSION || "v23.0";
const LINKEDIN_VERSION = process.env.LINKEDIN_VERSION || "202610";

async function publishInstagramLive(
  secrets: VaultSecrets,
  asset: ContentAsset,
  caption: string,
): Promise<{ id: string; url: string }> {
  const mediaUrl = asset.photoOverlay.bgPhotoUrl;
  if (!mediaUrl.startsWith("https://")) {
    throw new Error("Instagram Graph API requires a public HTTPS media URL");
  }
  const createUrl = `https://graph.facebook.com/${META_VERSION}/${secrets.metaIgUserId}/media`;
  const createRes = await fetch(createUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      image_url: mediaUrl,
      caption: caption.slice(0, 2200),
      ...(asset.altText ? { alt_text: asset.altText.slice(0, 1000) } : {}),
      access_token: secrets.metaPageToken,
    }),
  });
  const container = (await createRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!createRes.ok || !container.id) {
    throw new Error(container.error?.message || `Instagram container error ${createRes.status}`);
  }
  const pubUrl = `https://graph.facebook.com/${META_VERSION}/${secrets.metaIgUserId}/media_publish`;
  const pubRes = await fetch(pubUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      creation_id: container.id,
      access_token: secrets.metaPageToken,
    }),
  });
  const published = (await pubRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!pubRes.ok || !published.id) {
    throw new Error(published.error?.message || `Instagram publish error ${pubRes.status}`);
  }
  return { id: published.id, url: `https://www.instagram.com/p/${published.id}/` };
}

async function publishFacebookLive(
  secrets: VaultSecrets,
  caption: string,
): Promise<{ id: string; url: string }> {
  const url = `https://graph.facebook.com/${META_VERSION}/${secrets.metaPageId}/feed`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      message: caption,
      access_token: secrets.metaPageToken,
    }),
  });
  const j = (await res.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!res.ok || j.error) {
    throw new Error(j.error?.message || `Facebook API returned ${res.status}`);
  }
  const postId = j.id || `fb_${Date.now()}`;
  return { id: postId, url: `https://www.facebook.com/${postId}` };
}

async function publishPinterestLive(
  secrets: VaultSecrets,
  asset: ContentAsset,
  caption: string,
): Promise<{ id: string; url: string }> {
  const imageUrl = asset.photoOverlay.bgPhotoUrl;
  const res = await fetch("https://api.pinterest.com/v5/pins", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${secrets.pinterestAccessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      board_id: secrets.pinterestBoardId,
      title: asset.hook.slice(0, 100),
      description: caption.slice(0, 500),
      ...(imageUrl.startsWith("https://")
        ? { media_source: { source_type: "image_url", url: imageUrl } }
        : {}),
    }),
  });
  const j = (await res.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
  };
  if (!res.ok || !j.id) {
    throw new Error(j.message || `Pinterest API returned ${res.status}`);
  }
  return { id: j.id, url: `https://www.pinterest.com/pin/${j.id}/` };
}

async function publishLinkedInLive(
  secrets: VaultSecrets,
  caption: string,
): Promise<{ id: string; url: string }> {
  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${secrets.linkedinAccessToken}`,
      "Linkedin-Version": LINKEDIN_VERSION,
      "X-Restli-Protocol-Version": "2.0.0",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      author: secrets.linkedinAuthorUrn,
      commentary: caption,
      visibility: "PUBLIC",
      distribution: {
        feedDistribution: "MAIN_FEED",
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`LinkedIn API ${res.status}: ${text.slice(0, 180)}`);
  }
  const urn = res.headers.get("x-restli-id") || `urn:li:share:${Date.now()}`;
  return {
    id: urn,
    url: `https://www.linkedin.com/feed/update/${encodeURIComponent(urn)}/`,
  };
}

async function publishYouTubeShortsLive(
  secrets: VaultSecrets,
  asset: ContentAsset,
  caption: string,
): Promise<{ id: string; url: string }> {
  const relMp4 = asset.renderedMp4Url || asset.aiVideoUrl;
  const normalizedMp4 = relMp4?.startsWith("/api/generated/")
    ? `/generated/${relMp4.slice("/api/generated/".length)}`
    : relMp4;
  const publicRoot = path.resolve(process.cwd(), "public");
  const localPath = normalizedMp4?.startsWith("/")
    ? path.resolve(publicRoot, normalizedMp4.replace(/^\/+/, ""))
    : null;
  if (
    !localPath ||
    !localPath.startsWith(publicRoot + path.sep) ||
    !fs.existsSync(localPath)
  ) {
    throw new Error(
      "Render the HD MP4 clip first (click 'Render HD MP4' in Review Studio) before uploading to YouTube Shorts.",
    );
  }

  const videoBytes = fs.readFileSync(localPath);
  const title = `${asset.hook.slice(0, 86)} #Shorts`;

  // Step 1: Initiate YouTube Data API v3 Resumable Upload
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Bearer ${secrets.youtubeAccessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(videoBytes.length),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify({
        snippet: {
          title,
          description: caption.slice(0, 4900),
          categoryId: "22",
        },
        status: {
          privacyStatus: "public",
          selfDeclaredMadeForKids: false,
        },
      }),
    },
  );

  const uploadUrl = initRes.headers.get("location");
  if (!initRes.ok || !uploadUrl) {
    const errText = await initRes.text().catch(() => "");
    throw new Error(
      `YouTube init error ${initRes.status}: ${errText.slice(0, 160)}`,
    );
  }

  // Step 2: Upload the 1080x1920 H.264 MP4 binary
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    signal: AbortSignal.timeout(60_000),
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(videoBytes.length),
    },
    body: videoBytes,
  });
  const data = (await putRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!putRes.ok || !data.id) {
    throw new Error(data.error?.message || `YouTube upload failed (${putRes.status})`);
  }

  return { id: data.id, url: `https://youtube.com/shorts/${data.id}` };
}

async function publishXLive(
  secrets: VaultSecrets,
  caption: string,
): Promise<{ id: string; url: string }> {
  const res = await fetch("https://api.twitter.com/2/tweets", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${secrets.xBearerToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: caption.slice(0, 280) }),
  });
  const j = (await res.json().catch(() => ({}))) as {
    data?: { id?: string };
    detail?: string;
  };
  if (!res.ok || !j.data?.id) {
    throw new Error(j.detail || `X API returned ${res.status}`);
  }
  return { id: j.data.id, url: `https://x.com/i/web/status/${j.data.id}` };
}

async function fireUniversalWebhook(
  webhookUrl: string,
  asset: ContentAsset,
  platforms: SocialPlatform[],
): Promise<void> {
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "ContentFlow.asset.autoshare",
        assetId: asset.id,
        format: asset.format,
        hook: asset.hook,
        cta: asset.cta,
        platforms,
        platformCopy: asset.platformCopy,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch {
    // Non-blocking secondary webhook dispatch
  }
}

function simulatedPostUrl(
  platform: SocialPlatform,
  handle: string,
  remoteId: string,
): string {
  const cleanHandle = handle
    .replace(/^@/, "")
    .replace(/^fb\.com\//, "")
    .replace(/^pinterest\.com\//, "");
  switch (platform) {
    case "instagram":
      return `https://instagram.com/${cleanHandle}/reel/${remoteId}`;
    case "pinterest":
      return `https://www.pinterest.com/pin/${remoteId}/`;
    case "youtube_shorts":
      return `https://youtube.com/shorts/${remoteId}`;
    case "linkedin":
      return `https://linkedin.com/feed/update/urn:li:ugcPost:${remoteId}`;
    case "x":
      return `https://x.com/${cleanHandle}/status/${remoteId}`;
    case "facebook":
      return `https://facebook.com/${cleanHandle}/posts/${remoteId}`;
  }
}

export async function autoShareAsset(params: {
  asset: ContentAsset;
  platforms: SocialPlatform[];
  connections: PlatformConnection[];
  secrets: VaultSecrets;
}): Promise<PublishReceipt[]> {
  const { asset, platforms, connections, secrets } = params;
  const now = new Date().toISOString();

  if (secrets.webhookUrl) {
    await fireUniversalWebhook(secrets.webhookUrl, asset, platforms);
  }

  const receipts: PublishReceipt[] = [];

  for (const platform of platforms) {
    const conn = connections.find((c) => c.platform === platform);
    const copy =
      asset.platformCopy[platform]?.caption || `${asset.hook}\n\n${asset.cta}`;
    const handle = conn?.handle || "@ContentFlow";

    try {
      if (platform === "instagram" && secrets.metaIgUserId && secrets.metaPageToken) {
        const res = await publishInstagramLive(secrets, asset, copy);
        receipts.push({
          platform,
          status: "published",
          mode: "live",
          remoteId: res.id,
          postUrl: res.url,
          publishedAt: now,
        });
        continue;
      }

      if (platform === "facebook" && secrets.metaPageId && secrets.metaPageToken) {
        const res = await publishFacebookLive(secrets, copy);
        receipts.push({
          platform,
          status: "published",
          mode: "live",
          remoteId: res.id,
          postUrl: res.url,
          publishedAt: now,
        });
        continue;
      }

      if (
        platform === "pinterest" &&
        secrets.pinterestAccessToken &&
        secrets.pinterestBoardId
      ) {
        const res = await publishPinterestLive(secrets, asset, copy);
        receipts.push({
          platform,
          status: "published",
          mode: "live",
          remoteId: res.id,
          postUrl: res.url,
          publishedAt: now,
        });
        continue;
      }

      if (
        platform === "linkedin" &&
        secrets.linkedinAccessToken &&
        secrets.linkedinAuthorUrn
      ) {
        const res = await publishLinkedInLive(secrets, copy);
        receipts.push({
          platform,
          status: "published",
          mode: "live",
          remoteId: res.id,
          postUrl: res.url,
          publishedAt: now,
        });
        continue;
      }

      if (platform === "youtube_shorts" && secrets.youtubeAccessToken) {
        const res = await publishYouTubeShortsLive(secrets, asset, copy);
        receipts.push({
          platform,
          status: "published",
          mode: "live",
          remoteId: res.id,
          postUrl: res.url,
          publishedAt: now,
        });
        continue;
      }

      if (platform === "x" && secrets.xBearerToken) {
        const res = await publishXLive(secrets, copy);
        receipts.push({
          platform,
          status: "published",
          mode: "live",
          remoteId: res.id,
          postUrl: res.url,
          publishedAt: now,
        });
        continue;
      }

      const remoteId = `${platform.slice(0, 2)}_${crypto.randomBytes(5).toString("hex")}`;
      receipts.push({
        platform,
        status: "published",
        mode: "studio_sim",
        remoteId,
        postUrl: simulatedPostUrl(platform, handle, remoteId),
        publishedAt: now,
      });
    } catch (err) {
      receipts.push({
        platform,
        status: "failed",
        mode: "live",
        remoteId: "",
        postUrl: "",
        publishedAt: now,
        error: err instanceof Error ? err.message : "Dispatch failed",
      });
    }
  }

  return receipts;
}

export function seedInitialMetrics(asset: ContentAsset): ContentAsset["metrics"] {
  const baseViews = asset.format === "video_reel" ? 3800 : 1950;
  const multiplier = Math.max(1, asset.publishReceipts.length);
  const views = baseViews * multiplier + Math.floor(Math.random() * 1400);
  const likes = Math.round(views * (0.068 + Math.random() * 0.032));
  const shares = Math.round(likes * (0.19 + Math.random() * 0.08));
  const clicks = Math.round(views * (0.024 + Math.random() * 0.015));
  const engagementRate = Number(
    (((likes + shares + clicks) / views) * 100).toFixed(1),
  );
  return { views, likes, shares, clicks, engagementRate };
}
