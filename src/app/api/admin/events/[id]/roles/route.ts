import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { assignRoleSchema } from "@/lib/validation";
import { handleApiError, requireAdminRole } from "@/lib/auth/guards";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const admin = await requireAdminRole(id, ["super_admin"]);
    const body = await req.json();
    const parsed = assignRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid role assignment" },
        { status: 400 }
      );
    }

    const assignment = await getFestRepository().assignEventRole(
      id,
      admin.userId,
      parsed.data
    );
    return NextResponse.json({ assignment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
