import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { getOptionalAdminContext, handleApiError } from "@/lib/auth/guards";
import { getEnv } from "@/lib/env";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const slug = url.searchParams.get("slug") || getEnv().defaultEventSlug;
    const event = await getFestRepository().getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const admin = await getOptionalAdminContext(event.id);
    if (!admin) {
      return NextResponse.json({ authenticated: false, isMockMode: getEnv().isMockMode });
    }

    return NextResponse.json({
      authenticated: true,
      isMockMode: getEnv().isMockMode,
      admin,
      eventId: event.id,
      eventSlug: event.slug,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
