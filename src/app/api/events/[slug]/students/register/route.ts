import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { registerStudentSchema } from "@/lib/validation";
import { setStudentSessionCookie } from "@/lib/auth/cookies";
import { getClientIp, handleApiError } from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`register:${slug}:${ip}`, 15, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = registerStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration data" },
        { status: 400 }
      );
    }

    const repo = getFestRepository();
    const event = await repo.getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const { student, rawToken, expiresAt } = await repo.registerStudent(
      event.id,
      parsed.data
    );

    await setStudentSessionCookie(rawToken, expiresAt);

    return NextResponse.json(
      {
        student: {
          id: student.id,
          full_name: student.full_name,
          roll_number: student.roll_number,
          college_name: student.college_name,
          department: student.department,
          class_name: student.class_name,
          verification_status: student.verification_status,
          rejection_reason: student.rejection_reason,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
