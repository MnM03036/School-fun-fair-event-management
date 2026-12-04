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
    const event = await getFestRepository().updateEventSettings(
      id,
      admin.userId,
      { status: "archived" }
    );
    return NextResponse.json({ event });
  } catch (err) {
    return handleApiError(err);
  }
}
