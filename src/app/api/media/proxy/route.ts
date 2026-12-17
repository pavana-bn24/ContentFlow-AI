import { NextResponse } from "next/server";

const ALLOWED_HOSTS = [
  "i.pinimg.com",
  "s.pinimg.com",
  "api.openverse.org",
  "upload.wikimedia.org",
  "live.staticflickr.com",
  "images.unsplash.com",
  "images.pexels.com",
];

function isAllowedUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    if (
      ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) ||
      host.endsWith(".pinimg.com") ||
      host.endsWith(".wikimedia.org") ||
      host.endsWith(".openverse.org")
    ) {
      return u;
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = searchParams.get("url") || "";
  const parsed = isAllowedUrl(raw);
  if (!parsed) {
    return NextResponse.json({ error: "Unsupported media host" }, { status: 400 });
  }

  try {
    const res = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: {
        "User-Agent": "Mozilla/5.0 ContentFlowOS/2.1",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
    if (!res.ok) {
      return new NextResponse(null, { status: 404 });
    }
    const ct = res.headers.get("content-type") || "image/jpeg";
    if (!ct.startsWith("image/")) {
      return new NextResponse(null, { status: 415 });
    }
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": ct,
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
