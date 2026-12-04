import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { getClientIp, handleApiError } from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`gallery:${slug}:${ip}`, 120, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429 }
      );
    }

    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const pageSize = Math.min(
      24,
      Math.max(1, Number(url.searchParams.get("pageSize") ?? "12") || 12)
    );

    const repo = getFestRepository();
    const event = await repo.getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const { items, total } = await repo.listGallery(event.id, page, pageSize);
    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
