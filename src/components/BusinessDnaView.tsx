"use client";

import React, { useState } from "react";
import {
  Check,
  Globe,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { PLATFORMS, type BusinessProfile, type SocialPlatform } from "@/lib/types";

const SAMPLE_PHOTOS = [
  { label: "Artisan Bakery", url: "/sample/bakery.jpg" },
  { label: "Specialty Cafe", url: "/sample/cafe.jpg" },
  { label: "Fashion Studio", url: "/sample/boutique.jpg" },
  { label: "Fitness & Coaching", url: "/sample/fitness.jpg" },
  { label: "Health & Clinic", url: "/sample/dental.jpg" },
  { label: "Tech & Real Estate", url: "/sample/realty.jpg" },
];

interface Props {
  business: BusinessProfile;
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
  onSave: (
    patch: Partial<BusinessProfile> & { rescanTrends?: boolean },
  ) => Promise<void>;
  onRunMachine: () => Promise<void>;
  runningMachine: boolean;
}

export function BusinessDnaView({
  business,
  presets,
  onSave,
  onRunMachine,
  runningMachine,
}: Props) {
  const [form, setForm] = useState<BusinessProfile>(business);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync if business updated externally
  React.useEffect(() => {
    setForm(business);
  }, [business]);

  const togglePlatform = (p: SocialPlatform) => {
    const exists = form.activePlatforms.includes(p);
    const next = exists
      ? form.activePlatforms.filter((x) => x !== p)
      : [...form.activePlatforms, p];
    if (next.length > 0) {
      setForm((f) => ({ ...f, activePlatforms: next }));
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((f) => ({ ...f, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((f) => ({ ...f, samplePhoto: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent, rescan = true) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSave({ ...form, rescanTrends: rescan });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  const applyPreset = async (preset: Props["presets"][number]) => {
    const next = { ...form, ...preset };
    setForm(next);
    setSaving(true);
    try {
      await onSave({ ...next, rescanTrends: true });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
            Business & Brand DNA
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-2">
            Feed the machine once with your business profile, visual identity, and target channels. Every trend scan, video reel, photo post, and auto-share caption pulls directly from this DNA.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunMachine}
          disabled={runningMachine}
          className="btn btn-emerald"
        >
          {runningMachine ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Zap className="size-4" />
          )}
          Run Machine for This Brand
        </button>
      </div>

      {/* 1-Click Industry Presets */}
      <div className="rounded-xl bg-surface p-4 ring-1 ring-line">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-3">
            Quick-Load Business Profiles (or enter your own below)
          </span>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-wash px-2.5 py-0.5 text-xs font-semibold text-emerald">
              <Check className="size-3.5" /> Brand DNA saved & trends re-indexed
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {presets.map((p) => {
            const active = form.name === p.name;
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => applyPreset(p)}
                className={`flex items-center gap-3 rounded-lg p-2.5 text-left transition-colors ring-1 ${
                  active
                    ? "bg-emerald-wash/70 ring-emerald"
                    : "bg-surface-2 ring-line hover:bg-white hover:ring-line-strong"
                }`}
              >
                <img
                  src={p.samplePhoto}
                  alt={p.name}
                  className="size-10 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-ink">
                    {p.name}
                  </div>
                  <div className="truncate text-xs text-ink-3">{p.industry}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={(e) => handleSubmit(e, true)}
        className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]"
      >
        {/* Left: Core Business Inputs */}
        <div className="space-y-4 rounded-xl bg-surface p-5 ring-1 ring-line">
          <h2 className="font-display text-base font-bold text-ink">
            Core Business Inputs
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Business Name
              </label>
              <input
                className="field"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Velora Coffee Roasters"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Industry / Niche (drives Trend Radar)
              </label>
              <input
                className="field"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                placeholder="e.g. D2C Skincare, AI SaaS, Artisan Bakery"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Website URL (auto-scanned for positioning)
              </label>
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                <input
                  className="field pl-9"
                  value={form.websiteUrl}
                  onChange={(e) =>
                    setForm({ ...form, websiteUrl: e.target.value })
                  }
                  placeholder="https://yourbusiness.com"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Voice Tone
              </label>
              <select
                className="field"
                value={form.tone}
                onChange={(e) =>
                  setForm({
                    ...form,
                    tone: e.target.value as BusinessProfile["tone"],
                  })
                }
              >
                <option value="bold">Bold & Direct</option>
                <option value="editorial">Editorial & Craft-Led</option>
                <option value="energetic">High-Energy Short-Form</option>
                <option value="founder_authentic">Founder Authentic</option>
                <option value="luxury">Minimal Luxury</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-2">
              What You Sell (Offer & Products)
            </label>
            <textarea
              className="field min-h-[72px]"
              value={form.offer}
              onChange={(e) => setForm({ ...form, offer: e.target.value })}
              placeholder="Describe your flagship product, service, or current offer..."
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Target Audience
              </label>
              <textarea
                className="field min-h-[68px]"
                value={form.targetAudience}
                onChange={(e) =>
                  setForm({ ...form, targetAudience: e.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-2">
                Why Customers Pick You (Unique Edge)
              </label>
              <textarea
                className="field min-h-[68px]"
                value={form.uniqueValue}
                onChange={(e) =>
                  setForm({ ...form, uniqueValue: e.target.value })
                }
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-2">
              Primary Call-to-Action (CTA stamped on Videos & Photos)
            </label>
            <input
              className="field"
              value={form.ctaText}
              onChange={(e) => setForm({ ...form, ctaText: e.target.value })}
              placeholder="e.g. Order today's drop / Book a 5-min demo"
              required
            />
          </div>

          {/* Target Platforms */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-ink-2">
              Target Social Media Channels
            </label>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => {
                const on = form.activePlatforms.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ring-1 ${
                      on
                        ? "bg-ink text-white ring-ink"
                        : "bg-surface-2 text-ink-2 ring-line hover:text-ink"
                    }`}
                  >
                    {p.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.autoShareOnApprove}
                onChange={(e) =>
                  setForm({ ...form, autoShareOnApprove: e.target.checked })
                }
                className="size-4 rounded accent-emerald"
              />
              Auto-share across all platforms immediately on Review Approval
            </label>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              Save DNA & Rescan Trends
            </button>
          </div>
        </div>

        {/* Right: Visual Identity, Media Assets & Learned Memory */}
        <div className="space-y-4">
          <div className="space-y-4 rounded-xl bg-surface p-5 ring-1 ring-line">
            <h2 className="font-display text-base font-bold text-ink">
              Visual Identity & Studio Media
            </h2>

            {/* Colors */}
            <div className="grid grid-cols-3 gap-3">
              {(["primary", "secondary", "accent"] as const).map((key) => (
                <div key={key}>
                  <label className="mb-1 block text-xs font-semibold capitalize text-ink-2">
                    {key}
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                    <input
                      type="color"
                      value={form.brandColors[key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          brandColors: {
                            ...form.brandColors,
                            [key]: e.target.value,
                          },
                        })
                      }
                      className="size-5 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <span className="tnum text-xs font-medium text-ink-2">
                      {form.brandColors[key]}
                    </span>
                  </label>
                </div>
              ))}
            </div>

            {/* Logo Upload */}
            <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 p-3 ring-1 ring-line">
              <div className="flex items-center gap-3">
                {form.logoDataUrl ? (
                  <img
                    src={form.logoDataUrl}
                    alt="Brand logo"
                    className="size-10 rounded-full object-cover ring-1 ring-line"
                  />
                ) : (
                  <div
                    className="flex size-10 items-center justify-center rounded-full font-display text-sm font-bold text-white"
                    style={{ backgroundColor: form.brandColors.accent }}
                  >
                    {form.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-sm font-semibold text-ink">Brand Logo</div>
                  <div className="text-xs text-ink-3">
                    Stamped on every video & photo
                  </div>
                </div>
              </div>
              <label className="btn btn-ghost px-3 py-1.5 text-xs">
                <Upload className="size-3.5" />
                Upload
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Hero Business Photo */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-2">
                  Primary Visual Backdrop (used in Reels & Photo Posts)
                </span>
                <label className="cursor-pointer text-xs font-semibold text-emerald hover:underline">
                  <span className="inline-flex items-center gap-1">
                    <ImagePlus className="size-3.5" /> Upload Own Photo
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SAMPLE_PHOTOS.map((s) => {
                  const selected = form.samplePhoto === s.url;
                  return (
                    <button
                      key={s.url}
                      type="button"
                      onClick={() => setForm({ ...form, samplePhoto: s.url })}
                      className={`group relative overflow-hidden rounded-lg aspect-[4/3] ring-2 transition-all ${
                        selected ? "ring-emerald" : "ring-transparent hover:ring-line-strong"
                      }`}
                    >
                      <img
                        src={s.url}
                        alt={s.label}
                        className="size-full object-cover"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 py-1 text-left text-[10px] font-semibold text-white">
                        {s.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Learned Review Feedback Memory */}
          <div className="rounded-xl bg-surface p-5 ring-1 ring-line">
            <h2 className="font-display text-base font-bold text-ink">
              Learned Review Memory
            </h2>
            <p className="mt-1 text-xs text-ink-3">
              Every time you leave a remake note in the Review Gate, the machine stores it here so future posts automatically adapt.
            </p>
            <ul className="mt-3 space-y-2">
              {form.feedbackMemory.length === 0 ? (
                <li className="text-xs text-ink-3">
                  No review notes learned yet. Leave a note on any generated post.
                </li>
              ) : (
                form.feedbackMemory.map((note, idx) => (
                  <li
                    key={`${note}-${idx}`}
                    className="flex items-start justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs text-ink-2 ring-1 ring-line"
                  >
                    <span>{note}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          feedbackMemory: f.feedbackMemory.filter(
                            (_, i) => i !== idx,
                          ),
                        }))
                      }
                      className="text-ink-3 hover:text-crimson"
                      aria-label="Remove learned note"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </form>
    </div>
  );
}
