import { NextResponse } from "next/server";
import { z } from "zod";
import { withRequestWorkspace } from "@/lib/auth";
import { pushActivity, readState, writeState } from "@/lib/store";

export const runtime = "nodejs";

const moveSchema = z.object({
  calendarDay: z.number().int().min(1).max(31),
  calendarSlot: z.number().int().min(0).max(3),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withRequestWorkspace(async () => {
    try {
    const { id } = await context.params;
    const raw = await req.json().catch(() => null);
    const parsed = moveSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid calendarDay (1-31) or calendarSlot (0-3)" },
        { status: 400 },
      );
    }

    const { calendarDay, calendarSlot } = parsed.data;
    const state = readState();
    const dragged = state.assets.find((a) => a.id === id);
    if (!dragged) {
      return NextResponse.json({ ok: false, error: "Asset not found" }, { status: 404 });
    }

    const oldDay = dragged.calendarDay;
    const oldSlot = dragged.calendarSlot;

    if (oldDay === calendarDay && oldSlot === calendarSlot) {
      return NextResponse.json({
        ok: true,
        swapped: false,
        asset: dragged,
        assets: state.assets,
        activities: state.activities,
      });
    }

    const occupant = state.assets.find(
      (a) =>
        a.id !== dragged.id &&
        a.calendarDay === calendarDay &&
        a.calendarSlot === calendarSlot,
    );

    dragged.calendarDay = calendarDay;
    dragged.calendarSlot = calendarSlot;
    dragged.updatedAt = new Date().toISOString();

    let swapped = false;
    if (occupant && typeof oldDay === "number" && typeof oldSlot === "number") {
      occupant.calendarDay = oldDay;
      occupant.calendarSlot = oldSlot;
      occupant.updatedAt = new Date().toISOString();
      swapped = true;
    }

    pushActivity(state, {
      stage: "review",
      title: swapped
        ? `Swapped Day ${oldDay} ↔ Day ${calendarDay} on calendar`
        : `Moved "${dragged.hook.slice(0, 42)}" to Day ${calendarDay}`,
      detail: swapped
        ? `"${dragged.hook.slice(0, 36)}" swapped slots with "${occupant?.hook.slice(0, 36)}".`
        : `Slot ${calendarSlot + 1} updated via drag-and-drop.`,
      status: "ok",
    });

    writeState(state);

    return NextResponse.json({
      ok: true,
      swapped,
      asset: dragged,
      assets: state.assets,
      activities: state.activities,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Move failed" },
      { status: 500 },
    );
  }
  });
}
