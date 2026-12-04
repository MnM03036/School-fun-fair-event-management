import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { reasonSchema } from "@/lib/validation";
import { handleApiError, requireStaffUserId } from "@/lib/auth/guards";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const staff = await requireStaffUserId();
    const body = await req.json();
    const parsed = reasonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Removal reason is required" },
        { status: 400 }
      );
    }

    const selfie = await getFestRepository().moderateRemoveSelfie(
      id,
      staff.userId,
      parsed.data.reason
    );
    return NextResponse.json({ selfie });
  } catch (err) {
    return handleApiError(err);
  }
}
