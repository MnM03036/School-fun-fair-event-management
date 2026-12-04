import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { castVoteSchema } from "@/lib/validation";
import {
  getClientIp,
  getOptionalVoterContext,
  handleApiError,
} from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`vote:${slug}:${ip}`, 20, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many vote requests. Please slow down." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = castVoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid vote payload" },
        { status: 400 }
      );
    }

    const repo = getFestRepository();
    const event = await repo.getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const voter = await getOptionalVoterContext(event.id);
    if (!voter) {
      return NextResponse.json(
        { error: "Please verify your mobile number via OTP before voting." },
        { status: 401 }
      );
    }

    const vote = await repo.castVote({
      eventId: event.id,
      authUserId: voter.authUserId,
      phoneE164: voter.phoneE164,
      displayName: parsed.data.displayName,
      selfieId: parsed.data.selfieId,
    });

    return NextResponse.json({ vote }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
