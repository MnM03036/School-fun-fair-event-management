import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { setStudentSessionCookie } from "@/lib/auth/cookies";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const url = new URL(req.url);
  const token = url.searchParams.get("token")?.trim();

  if (!token || !/^[0-9a-f]{32,128}$/i.test(token)) {
    return NextResponse.redirect(
      new URL(`/e/${slug}?error=invalid_recovery_link`, url.origin)
    );
  }

  const details = await getFestRepository().getStudentBySessionToken(token);
  if (!details || details.event.slug !== slug) {
    return NextResponse.redirect(
      new URL(`/e/${slug}?error=expired_recovery_link`, url.origin)
    );
  }

  await setStudentSessionCookie(
    token,
    new Date(Date.now() + 24 * 60 * 60 * 1000)
  );
  return NextResponse.redirect(new URL(`/e/${slug}?recovered=1`, url.origin));
}
