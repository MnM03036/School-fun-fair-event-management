import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { createSongRequestSchema } from "@/lib/validation";
import {
  getClientIp,
  handleApiError,
  requireStudentSession,
} from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET() {
  try {
    const session = await requireStudentSession();
    const requests = await getFestRepository().listStudentSongRequests(
      session.event.id,
      session.student.id
    );
    return NextResponse.json({ songRequests: requests });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireStudentSession();
    const ip = getClientIp(req);
    const rl = await checkRateLimit(
      `song:${session.student.id}:${ip}`,
      20,
      300
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many song requests in a short time. Please wait." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = createSongRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid song request" },
        { status: 400 }
      );
    }

    const songRequest = await getFestRepository().createSongRequest(
      session.event.id,
      session.student.id,
      parsed.data
    );
    return NextResponse.json({ songRequest }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
