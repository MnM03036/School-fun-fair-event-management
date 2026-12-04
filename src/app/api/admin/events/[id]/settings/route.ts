import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { updateEventSettingsSchema } from "@/lib/validation";
import { handleApiError, requireAdminRole } from "@/lib/auth/guards";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const admin = await requireAdminRole(id, ["super_admin"]);
    const body = await req.json();
    const parsed = updateEventSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
        { status: 400 }
      );
    }

    const event = await getFestRepository().updateEventSettings(
      id,
      admin.userId,
      parsed.data
    );
    return NextResponse.json({ event });
  } catch (err) {
    return handleApiError(err);
  }
}
