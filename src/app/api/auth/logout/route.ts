import { NextResponse } from "next/server";
import { SESSION_COOKIE, WORKSPACE_COOKIE, cookieOptions } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  const res = NextResponse.json({
    ok: true,
    user: null,
    activeWorkspaceId: "default",
  });
  res.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
  res.cookies.set(WORKSPACE_COOKIE, "default", cookieOptions());
  return res;
}
