import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { getOptionalVoterContext, handleApiError } from "@/lib/auth/guards";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const event = await getFestRepository().getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    const voter = await getOptionalVoterContext(event.id);
    if (!voter) {
      return NextResponse.json({ verified: false });
    }
    return NextResponse.json({
      verified: true,
      phoneE164: voter.phoneE164,
      displayName: voter.displayName,
      votedSelfieId: voter.votedSelfieId,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
