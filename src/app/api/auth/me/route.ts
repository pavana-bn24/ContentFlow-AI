import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { getDbInfo } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getSessionContext();
  return NextResponse.json({
    ok: true,
    ...ctx,
    db: getDbInfo(),
  });
}
