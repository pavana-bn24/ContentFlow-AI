/**
 * Pinterest Visual Creation & Pin Discovery Engine (Launch-Hardened).
 * Pulls a strictly deduplicated 24–32 image editorial pool for ANY business via:
 * 1. Pinterest public board RSS feeds (real i.pinimg.com CDN pins, no JS rendering needed)
 * 2. Openverse public photography API (broad niche keyword queries)
 * 3. Wikimedia Commons Search API (high-res 736px editorial photography)
 * 4. Curated verified Pinterest-aesthetic Unsplash vertical collection fallback (guarantees 24+ unique images even offline/rate-limited)
 */
import crypto from "node:crypto";
import type { PinterestPinRef } from "./types";

function coreKeyword(industry: string, offer: string): string {
  const combined = `${industry} ${offer}`.toLowerCase();
  const map: Array<[RegExp, string]> = [
    [/\b(bakery|bread|pastry|cake|sourdough|bun)\b/i, "artisan bakery pastry"],
    [/\b(coffee|cafe|espresso|latte|tea|matcha)\b/i, "specialty coffee cafe"],
    [/\b(skincare|skin|beauty|serum|cosmetic|cosmetics|glow|spa|salon)\b/i, "skincare beauty aesthetic"],
    [/\b(fashion|apparel|linen|boutique|clothing|streetwear)\b/i, "editorial fashion style"],
    [/\b(fitness|gym|workout|yoga|sport|sports|coach|athletic)\b/i, "fitness wellness workout"],
    [/\b(saas|software|ai|b2b|tech|technology|cloud|agency|automation|marketing|dev|startup)\b/i, "minimalist workspace technology"],
    [/\b(dental|clinic|doctor|medical|healthcare)\b/i, "modern clinic wellness"],
    [/\b(real estate|interior|architect|architecture|home decor)\b/i, "modern luxury interior"],
    [/\b(travel|hotel|resort|hospitality)\b/i, "boutique hotel aesthetic"],
    [/\b(solar|energy|sustainability)\b/i, "solar clean architecture"],
  ];
  for (const [rx, kw] of map) {
    if (rx.test(combined)) return kw;
  }
  return (
    industry
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 2)
      .join(" ") || "minimalist lifestyle"
  );
}

async function fetchPinterestRssBoard(
  query: string,
  boardHint: string,
): Promise<PinterestPinRef[]> {
  try {
    // Public Pinterest XML RSS endpoints still expose clean i.pinimg.com thumbnails
    const slug = query.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, "") || "design";
    const rssUrl = `https://www.pinterest.com/${slug}/feed.rss`;
    const res = await fetch(rssUrl, {
      signal: AbortSignal.timeout(2200),
      headers: { "User-Agent": "ContentFlowOS-PinterestRSS/2.6" },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const matches = xml.match(
      /https:\/\/i\.pinimg\.com\/(?:236x|474x|564x|736x)\/[a-zA-Z0-9/_-]+\.(?:jpg|jpeg|png|webp)/g,
    );
    if (!matches) return [];
    const seen = new Set<string>();
    const out: PinterestPinRef[] = [];
    for (const raw of matches) {
      const key = raw.split("/").pop() || raw;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `pin-${crypto.randomBytes(4).toString("hex")}`,
        imageUrl: raw.replace(/\/(?:236x|474x|564x)\//, "/736x/"),
        title: `${boardHint} Pinterest pin #${out.length + 1}`,
        sourceUrl: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`,
        boardHint: `Pinterest · ${boardHint}`,
      });
      if (out.length >= 16) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchOpenversePhotos(
  query: string,
  boardHint: string,
): Promise<PinterestPinRef[]> {
  try {
    const res = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=24&mature=false`,
      {
        signal: AbortSignal.timeout(2600),
        headers: { "User-Agent": "ContentFlowOS-PinterestEngine/2.6" },
      },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        id?: string;
        thumbnail?: string;
        url?: string;
        title?: string;
        foreign_landing_url?: string;
      }>;
    };
    const seen = new Set<string>();
    const out: PinterestPinRef[] = [];
    for (const r of json.results || []) {
      const img = r.thumbnail || r.url || "";
      if (!img.startsWith("https://") || img.endsWith(".svg") || seen.has(img)) {
        continue;
      }
      seen.add(img);
      out.push({
        id: `ov-${r.id?.slice(0, 8) || crypto.randomBytes(4).toString("hex")}`,
        imageUrl: img,
        title: (r.title || `${boardHint} editorial pin`).slice(0, 68),
        sourceUrl: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`,
        boardHint: `Pinterest · ${boardHint}`,
      });
      if (out.length >= 22) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchWikimediaPhotos(
  query: string,
  boardHint: string,
): Promise<PinterestPinRef[]> {
  try {
    const res = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=24&prop=imageinfo&iiprop=url|mime&iiurlwidth=736&format=json`,
      {
        signal: AbortSignal.timeout(2600),
        headers: { "User-Agent": "ContentFlowOS/2.6 (https://ContentFlowai.io)" },
      },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
          }
        >;
      };
    };
    const seen = new Set<string>();
    const out: PinterestPinRef[] = [];
    for (const page of Object.values(json.query?.pages || {})) {
      const info = page.imageinfo?.[0];
      if (!info?.mime?.startsWith("image/jpeg") && !info?.mime?.startsWith("image/png")) {
        continue;
      }
      const img = info.thumburl || info.url || "";
      if (!img.startsWith("https://") || seen.has(img)) continue;
      seen.add(img);
      out.push({
        id: `wm-${crypto.randomBytes(4).toString("hex")}`,
        imageUrl: img,
        title: (page.title?.replace(/^File:/, "") || `${boardHint} visual`).slice(0, 68),
        sourceUrl: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`,
        boardHint: `Pinterest · ${boardHint}`,
      });
      if (out.length >= 22) break;
    }
    return out;
  } catch {
    return [];
  }
}

// Guaranteed high-craft verified vertical editorial fallback pool (all distinct Unsplash photo IDs)
const VERIFIED_CURATED_PINS: Record<string, string[]> = {
  food: [
    "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1517433670267-08bbd4be890f?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1486427944299-d1955d23e34d?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1509365465985-25d11c17e812?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1559925393-8be0ec4767c8?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1549931319-a545dcf3bc73?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1506459225024-1428097a7e18?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=736&q=80",
  ],
  beauty: [
    "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1556228852-6d35a585d566?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1601049541289-9b1b7bbbfe19?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1526758097130-bab247274f58?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=736&q=80",
  ],
  general: [
    "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=736&q=80",
    "https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=736&q=80",
  ],
};

function curatedPinsFor(keyword: string, boardHint: string): PinterestPinRef[] {
  const bucket = /\b(bakery|coffee|cafe|food|pastry)\b/i.test(keyword)
    ? VERIFIED_CURATED_PINS.food
    : /\b(skincare|skin|beauty|serum|spa|cosmetic)\b/i.test(keyword)
      ? VERIFIED_CURATED_PINS.beauty
      : VERIFIED_CURATED_PINS.general;

  const secondary =
    bucket === VERIFIED_CURATED_PINS.general
      ? VERIFIED_CURATED_PINS.food
      : VERIFIED_CURATED_PINS.general;

  return [...bucket, ...secondary].map((imageUrl, idx) => ({
    id: `cur-${idx + 1}-${crypto.randomBytes(2).toString("hex")}`,
    imageUrl,
    title: `${boardHint} curated editorial pin #${idx + 1}`,
    sourceUrl: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(keyword)}`,
    boardHint: `Pinterest · ${boardHint}`,
  }));
}

/**
 * Fetches a strictly deduplicated pool of 24–32 unique editorial visual references
 * for EVERY business — combining live Pinterest RSS, Openverse, Wikimedia Commons,
 * and guaranteed verified editorial photography so there are NEVER 0 pins or duplicate photos.
 */
export async function fetchPinterestVisualPool(
  industry: string,
  offer: string,
): Promise<PinterestPinRef[]> {
  const kw = coreKeyword(industry, offer);
  const boardHint = kw
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  const [pinRss, openverse, wikimedia] = await Promise.all([
    fetchPinterestRssBoard(kw, boardHint),
    fetchOpenversePhotos(kw, boardHint),
    fetchWikimediaPhotos(kw, boardHint),
  ]);

  const curated = curatedPinsFor(kw, boardHint);

  const seenUrls = new Set<string>();
  const combined: PinterestPinRef[] = [];

  for (const item of [...pinRss, ...openverse, ...wikimedia, ...curated]) {
    const key = item.imageUrl.split("?")[0];
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);
    combined.push(item);
    if (combined.length >= 32) break;
  }

  return combined;
}
