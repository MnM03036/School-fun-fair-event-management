import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { optionalReasonSchema } from "@/lib/validation";
import { handleApiError, requireStaffUserId } from "@/lib/auth/guards";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const staff = await requireStaffUserId();
    const body = await req.json().catch(() => ({}));
    const parsed = optionalReasonSchema.safeParse(body);
    const reason = parsed.success ? parsed.data.reason : undefined;

    const songRequest = await getFestRepository().skipSongRequest(
      id,
      staff.userId,
      reason
    );
    return NextResponse.json({ songRequest });
  } catch (err) {
    return handleApiError(err);
  }
}
