import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError } from "@/lib/auth/guards";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const repo = getFestRepository();
    const event = await repo.getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const [leaderboard, winners] = await Promise.all([
      repo.listLeaderboard(event.id),
      repo.getWinners(event.id),
    ]);

    return NextResponse.json({
      leaderboard,
      winners,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
