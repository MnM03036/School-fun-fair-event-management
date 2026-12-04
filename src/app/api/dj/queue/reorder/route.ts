import { NextResponse } from "next/server";
import { z } from "zod";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireAdminRole } from "@/lib/auth/guards";

const bodySchema = z.object({
  eventId: z.string().uuid(),
  orderedSongRequestIds: z.array(z.string().uuid()),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid queue order" },
        { status: 400 }
      );
    }

    const admin = await requireAdminRole(parsed.data.eventId, [
      "super_admin",
      "dj_operator",
    ]);
    await getFestRepository().reorderSongQueue(
      parsed.data.eventId,
      parsed.data.orderedSongRequestIds,
      admin.userId
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
