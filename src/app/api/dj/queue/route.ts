import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireAdminRole } from "@/lib/auth/guards";
import { getEnv } from "@/lib/env";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const eventIdParam = url.searchParams.get("eventId");
    const slugParam = url.searchParams.get("slug") || getEnv().defaultEventSlug;

    const repo = getFestRepository();
    const event = eventIdParam
      ? await repo.getEventById(eventIdParam)
      : await repo.getEventBySlug(slugParam);

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    await requireAdminRole(event.id, ["super_admin", "dj_operator"]);
    const queueState = await repo.getDjQueue(event.id);
    return NextResponse.json({
      event: {
        id: event.id,
        name: event.name,
        slug: event.slug,
        status: event.status,
      },
      ...queueState,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
