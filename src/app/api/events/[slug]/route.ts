import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError } from "@/lib/auth/guards";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const state = await getFestRepository().getPublicEventState(slug);
    if (!state) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    return NextResponse.json({ event: state });
  } catch (err) {
    return handleApiError(err);
  }
}
