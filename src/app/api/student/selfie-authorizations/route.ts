import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireStudentSession } from "@/lib/auth/guards";

export async function POST() {
  try {
    const session = await requireStudentSession();
    const authorization =
      await getFestRepository().requestSelfieAuthorization(
        session.event.id,
        session.student.id
      );

    return NextResponse.json({ authorization }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
