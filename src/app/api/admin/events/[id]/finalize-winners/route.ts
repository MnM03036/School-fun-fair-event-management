import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireAdminRole } from "@/lib/auth/guards";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const admin = await requireAdminRole(id, ["super_admin"]);
    const winnerCount = await getFestRepository().finalizeEventWinners(
      id,
      admin.userId
    );
    return NextResponse.json({ winnerCount });
  } catch (err) {
    return handleApiError(err);
  }
}
