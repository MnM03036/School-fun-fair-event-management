import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireStudentSession } from "@/lib/auth/guards";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MiB

export async function POST(req: Request) {
  try {
    const session = await requireStudentSession();
    const form = await req.formData();

    const authorizationId = form.get("authorizationId");
    const captureToken = form.get("captureToken");
    const file = form.get("image");

    if (
      typeof authorizationId !== "string" ||
      typeof captureToken !== "string" ||
      !authorizationId ||
      !captureToken
    ) {
      return NextResponse.json(
        { error: "Missing selfie capture authorization ticket." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Captured selfie image is required." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported image type. Use JPEG, PNG, or WebP." },
        { status: 400 }
      );
    }

    if (file.size < 1 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image size must be between 1 byte and 12 MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const selfie = await getFestRepository().submitSelfieCapture({
      eventId: session.event.id,
      studentId: session.student.id,
      authorizationId,
      captureToken,
      buffer,
      mimeType: file.type as "image/jpeg" | "image/png" | "image/webp",
      sizeBytes: buffer.byteLength,
    });

    return NextResponse.json({ selfie }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
