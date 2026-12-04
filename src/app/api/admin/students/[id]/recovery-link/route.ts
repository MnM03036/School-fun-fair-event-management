import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireStaffUserId } from "@/lib/auth/guards";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: studentId } = await params;
    const staff = await requireStaffUserId();
    const body = (await req.json().catch(() => ({}))) as {
      eventId?: string;
      slug?: string;
    };

    const repo = getFestRepository();
    const event = body.eventId
      ? await repo.getEventById(body.eventId)
      : body.slug
      ? await repo.getEventBySlug(body.slug)
      : null;

    if (!event) {
      return NextResponse.json(
        { error: "Event identifier is required" },
        { status: 400 }
      );
    }

    const { rawToken, expiresAt } = await repo.issueStudentRecoverySession(
      event.id,
      studentId,
      staff.userId
    );

    const origin = new URL(req.url).origin;
    const recoveryUrl = `${origin}/api/events/${event.slug}/recover?token=${rawToken}`;
    const qrDataUrl = await QRCode.toDataURL(recoveryUrl, {
      margin: 2,
      width: 280,
    });

    return NextResponse.json({
      recoveryUrl,
      qrDataUrl,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
