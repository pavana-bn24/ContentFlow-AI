import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE,
  WORKSPACE_COOKIE,
  cookieOptions,
  createSessionToken,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";
import { dbGetUserByEmail, dbListWorkspaces, getDbInfo } from "@/lib/db";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 },
      );
    }

    const { email, password } = parsed.data;
    const user = await dbGetUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { ok: false, error: "Invalid email or password." },
        { status: 401 },
      );
    }

    const token = createSessionToken(user.id);
    const workspaces = await dbListWorkspaces(user.id);
    const activeWorkspaceId = user.defaultWorkspaceId || "default";

    const res = NextResponse.json({
      ok: true,
      user: toPublicUser(user),
      activeWorkspaceId,
      workspaces,
      db: getDbInfo(),
    });
    res.cookies.set(SESSION_COOKIE, token, cookieOptions());
    res.cookies.set(WORKSPACE_COOKIE, activeWorkspaceId, cookieOptions());
    return res;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Sign in failed" },
      { status: 500 },
    );
  }
}
