import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireStaffUserId } from "@/lib/auth/guards";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const staff = await requireStaffUserId();
    const { authorization, expiresAt } =
      await getFestRepository().approveSelfieAuthorization(id, staff.userId);
    return NextResponse.json({
      authorization,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
