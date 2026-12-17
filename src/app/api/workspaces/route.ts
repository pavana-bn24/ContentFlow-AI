import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  WORKSPACE_COOKIE,
  cookieOptions,
  getSessionContext,
} from "@/lib/auth";
import {
  dbListWorkspaces,
  dbUpsertWorkspace,
  getDbInfo,
  sanitizeWorkspaceId,
} from "@/lib/db";
import { createWorkspaceInitialState, writeState } from "@/lib/store";

export const runtime = "nodejs";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(80),
    industry: z.string().trim().max(80).optional(),
  }),
  z.object({
    action: z.literal("switch"),
    workspaceId: z.string().trim().min(1).max(64),
  }),
]);

export async function GET() {
  const ctx = await getSessionContext();
  return NextResponse.json({
    ok: true,
    ...ctx,
    db: getDbInfo(),
  });
}

export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = actionSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid workspace request" },
        { status: 400 },
      );
    }

    const ctx = await getSessionContext();
    const body = parsed.data;

    if (body.action === "create") {
      const now = new Date().toISOString();
      const wsId = `ws_${crypto.randomBytes(6).toString("hex")}`;
      const industry = body.industry || "Brand Studio";
      const created = await dbUpsertWorkspace({
        id: wsId,
        ownerUserId: ctx.user?.id || null,
        name: body.name,
        industry,
        createdAt: now,
        updatedAt: now,
      });

      const initialState = createWorkspaceInitialState(body.name, industry);
      writeState(initialState, wsId);

      const workspaces = await dbListWorkspaces(ctx.user?.id || null);
      const res = NextResponse.json({
        ok: true,
        workspace: created,
        activeWorkspaceId: wsId,
        workspaces,
        db: getDbInfo(),
      });
      res.cookies.set(WORKSPACE_COOKIE, wsId, cookieOptions());
      return res;
    }

    // switch
    const targetId = sanitizeWorkspaceId(body.workspaceId);
    const allowed = ctx.workspaces.some((w) => w.id === targetId) || targetId === "default";
    if (!allowed) {
      return NextResponse.json(
        { ok: false, error: "Workspace not found or access denied" },
        { status: 404 },
      );
    }

    const res = NextResponse.json({
      ok: true,
      activeWorkspaceId: targetId,
      workspaces: ctx.workspaces,
      db: getDbInfo(),
    });
    res.cookies.set(WORKSPACE_COOKIE, targetId, cookieOptions());
    return res;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Workspace action failed" },
      { status: 500 },
    );
  }
}
