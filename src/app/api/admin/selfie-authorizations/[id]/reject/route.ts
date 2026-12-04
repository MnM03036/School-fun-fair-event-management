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
        { error: parsed.error.issues[0]?.message ?? "Reason is required" },
        { status: 400 }
      );
    }

    const authorization =
      await getFestRepository().rejectSelfieAuthorization(
        id,
        staff.userId,
        parsed.data.reason
      );
    return NextResponse.json({ authorization });
  } catch (err) {
    return handleApiError(err);
  }
}
