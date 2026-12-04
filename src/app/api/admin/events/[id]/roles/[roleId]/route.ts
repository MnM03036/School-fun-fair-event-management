import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireAdminRole } from "@/lib/auth/guards";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; roleId: string }> }
) {
  try {
    const { id, roleId } = await params;
    const admin = await requireAdminRole(id, ["super_admin"]);
    await getFestRepository().removeEventRole(id, roleId, admin.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
