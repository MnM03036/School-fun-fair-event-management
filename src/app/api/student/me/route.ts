import { NextResponse } from "next/server";
import { getStudentSessionCookie } from "@/lib/auth/cookies";
import { getFestRepository } from "@/lib/data";
import { handleApiError } from "@/lib/auth/guards";

export async function GET(req: Request) {
  try {
    const rawToken = await getStudentSessionCookie();
    if (!rawToken) {
      return NextResponse.json({ signedIn: false });
    }
    const details = await getFestRepository().getStudentBySessionToken(rawToken);
    if (!details) {
      return NextResponse.json({ signedIn: false });
    }

    const url = new URL(req.url);
    const slug = url.searchParams.get("slug");
    if (slug && details.event.slug !== slug) {
      return NextResponse.json({ signedIn: false });
    }

    return NextResponse.json({
      signedIn: true,
      student: {
        id: details.student.id,
        event_id: details.student.event_id,
        full_name: details.student.full_name,
        roll_number: details.student.roll_number,
        college_name: details.student.college_name,
        department: details.student.department,
        class_name: details.student.class_name,
        verification_status: details.student.verification_status,
        rejection_reason: details.student.rejection_reason,
      },
      selfieAuthorization: details.selfieAuthorization
        ? {
            id: details.selfieAuthorization.id,
            status: details.selfieAuthorization.status,
            coupons_required_snapshot:
              details.selfieAuthorization.coupons_required_snapshot,
            capture_token_expires_at:
              details.selfieAuthorization.capture_token_expires_at,
            rejection_reason: details.selfieAuthorization.rejection_reason,
          }
        : null,
      captureTicket: details.captureTicket,
      selfie: details.selfie
        ? {
            id: details.selfie.id,
            status: details.selfie.status,
            submitted_at: details.selfie.submitted_at,
            removal_reason: details.selfie.removal_reason,
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
