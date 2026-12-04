import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { verifyStudentSchema } from "@/lib/validation";
import { handleApiError, requireStaffUserId } from "@/lib/auth/guards";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const staff = await requireStaffUserId();
    const body = await req.json();
    const parsed = verifyStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const student = await getFestRepository().verifyStudentIdentity(
      id,
      staff.userId,
      parsed.data.approve,
      parsed.data.rejectionReason
    );
    return NextResponse.json({ student });
  } catch (err) {
    return handleApiError(err);
  }
}
