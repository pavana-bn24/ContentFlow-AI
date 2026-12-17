import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(
  req: Request,
  context: { params: Promise<{ segments: string[] }> },
) {
  const { segments } = await context.params;
  if (!Array.isArray(segments) || segments.length === 0) {
    return NextResponse.json({ error: "Missing file path" }, { status: 400 });
  }

  const cleanSegs = segments.map((s) => s.replace(/[^A-Za-z0-9._-]/g, ""));
  if (cleanSegs.some((s) => !s || s === "." || s === "..")) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const rootDir = path.resolve(process.cwd(), "public", "generated");
  const absPath = path.resolve(rootDir, ...cleanSegs);
  if (!absPath.startsWith(rootDir + path.sep) || !fs.existsSync(absPath)) {
    return NextResponse.json({ error: "Generated media not found" }, { status: 404 });
  }

  const stat = fs.statSync(absPath);
  if (!stat.isFile()) {
    return NextResponse.json({ error: "Not a file" }, { status: 400 });
  }

  const ext = path.extname(absPath).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || "application/octet-stream";
  const fileSize = stat.size;
  const rangeHeader = req.headers.get("range");

  // Full HTTP Range support (206 Partial Content) for smooth HTML5 <video>/<audio> seeking
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(fileSize - 1, Number(match[2])) : fileSize - 1;
      if (start >= fileSize || start > end || Number.isNaN(start) || Number.isNaN(end)) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${fileSize}` },
        });
      }
      const chunkSize = end - start + 1;
      const buf = Buffer.alloc(chunkSize);
      const fd = fs.openSync(absPath, "r");
      try {
        fs.readSync(fd, buf, 0, chunkSize, start);
      } finally {
        fs.closeSync(fd);
      }
      return new NextResponse(buf, {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(chunkSize),
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  }

  const fileBuf = fs.readFileSync(absPath);
  return new NextResponse(fileBuf, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(fileSize),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
