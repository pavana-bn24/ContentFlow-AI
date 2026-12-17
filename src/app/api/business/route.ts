import { NextResponse } from "next/server";
import { withRequestWorkspace } from "@/lib/auth";
import { pushActivity, readState, writeState } from "@/lib/store";
import { analyzeBusinessWebsite, analyzeTrendsForBusiness } from "@/lib/trends";
import type { BusinessProfile } from "@/lib/types";

export async function POST(req: Request) {
  return withRequestWorkspace(async () => {
    try {
    const body = (await req.json()) as Partial<BusinessProfile> & {
      rescanTrends?: boolean;
    };
    const state = readState();

    const prevName = state.business.name;
    const prevIndustry = state.business.industry;
    const prevUrl = state.business.websiteUrl;

    const updated: BusinessProfile = {
      ...state.business,
      name: body.name?.trim() || state.business.name,
      industry: body.industry?.trim() || state.business.industry,
      websiteUrl:
        body.websiteUrl !== undefined ? body.websiteUrl.trim() : state.business.websiteUrl,
      offer: body.offer?.trim() || state.business.offer,
      targetAudience: body.targetAudience?.trim() || state.business.targetAudience,
      uniqueValue: body.uniqueValue?.trim() || state.business.uniqueValue,
      ctaText: body.ctaText?.trim() || state.business.ctaText,
      tone: body.tone || state.business.tone,
      language: body.language || state.business.language,
      brandColors: body.brandColors
        ? { ...state.business.brandColors, ...body.brandColors }
        : state.business.brandColors,
      logoDataUrl:
        body.logoDataUrl !== undefined ? body.logoDataUrl : state.business.logoDataUrl,
      samplePhoto: body.samplePhoto || state.business.samplePhoto,
      activePlatforms:
        Array.isArray(body.activePlatforms) && body.activePlatforms.length > 0
          ? body.activePlatforms
          : state.business.activePlatforms,
      autopilotEnabled:
        body.autopilotEnabled !== undefined
          ? body.autopilotEnabled
          : state.business.autopilotEnabled,
      autoShareOnApprove:
        body.autoShareOnApprove !== undefined
          ? body.autoShareOnApprove
          : state.business.autoShareOnApprove,
      postingWindows:
        Array.isArray(body.postingWindows) && body.postingWindows.length > 0
          ? body.postingWindows
          : state.business.postingWindows,
      feedbackMemory: Array.isArray(body.feedbackMemory)
        ? body.feedbackMemory
        : state.business.feedbackMemory,
      updatedAt: new Date().toISOString(),
    };

    // Analyze website if URL changed or requested
    if (updated.websiteUrl && updated.websiteUrl !== prevUrl) {
      const insights = await analyzeBusinessWebsite(updated.websiteUrl);
      if (insights.length > 0) {
        updated.websiteInsights = insights;
      }
    }

    state.business = updated;

    // Keep social handles aligned when switching business
    if (updated.name !== prevName) {
      const slug = updated.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .slice(0, 18) || "brand";
      state.connections = state.connections.map((c) => ({
        ...c,
        accountName: `${updated.name}`,
        handle:
          c.platform === "linkedin"
            ? `company/${slug}`
            : c.platform === "facebook"
              ? `fb.com/${slug}`
              : c.platform === "pinterest"
                ? `pinterest.com/${slug}`
                : `@${slug}`,
      }));
    }

    pushActivity(state, {
      stage: "brand",
      title: `Updated Brand DNA: ${updated.name}`,
      detail: `${updated.industry} · ${updated.activePlatforms.length} active channels · Auto-share ${updated.autoShareOnApprove ? "ON" : "Manual"}.`,
      status: "ok",
    });

    if (body.rescanTrends || updated.industry !== prevIndustry || updated.name !== prevName) {
      state.trends = await analyzeTrendsForBusiness(updated);
      pushActivity(state, {
        stage: "trends",
        title: `Re-indexed ${state.trends.length} trends for ${updated.industry}`,
        detail: `Top opportunity: ${state.trends[0]?.title}`,
        status: "ok",
      });
    }

    writeState(state);
    return NextResponse.json({
      business: state.business,
      trends: state.trends,
      connections: state.connections,
      activities: state.activities,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save business profile" },
      { status: 400 },
    );
  }
  });
}
