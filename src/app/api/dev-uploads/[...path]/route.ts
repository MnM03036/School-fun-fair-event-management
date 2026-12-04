import fs from "fs";
import os from "os";
import path from "path";
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";

const UPLOADS_ROOT = process.env.VERCEL
  ? path.resolve(os.tmpdir(), "campus-fest-uploads")
  : path.resolve(process.cwd(), ".local-dev-uploads");

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  if (!getEnv().isMockMode) {
    return NextResponse.json({ error: "Not available" }, { status: 404 });
  }
  const { path: segments } = await params;
  const decoded = decodeURIComponent(segments.join("/"));
  const target = path.resolve(UPLOADS_ROOT, decoded);

  if (!target.startsWith(UPLOADS_ROOT + path.sep) || !fs.existsSync(target)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const bytes = fs.readFileSync(target);
  const ext = path.extname(target).toLowerCase();
  const contentType =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
      ? "image/webp"
      : "image/jpeg";

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=120",
    },
  });
}
