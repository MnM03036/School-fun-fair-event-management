import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { getFestRepository } from "@/lib/data";
import { verifyOtpSchema } from "@/lib/validation";
import { createServerAuthClient } from "@/lib/supabase/server";
import { setDevVoterCookie } from "@/lib/auth/cookies";
import { getClientIp, handleApiError } from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid OTP input" },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const rl = await checkRateLimit(
      `otp_verify:${slug}:${parsed.data.phone}:${ip}`,
      8,
      300
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many failed verification attempts. Please wait." },
        { status: 429 }
      );
    }

    const repo = getFestRepository();
    const event = await repo.getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const displayName = parsed.data.displayName?.trim() || "Voter";
    const env = getEnv();

    if (env.isMockMode) {
      const voter = await repo.devVerifyVoterOtp!(
        parsed.data.phone,
        parsed.data.token,
        displayName
      );
      await setDevVoterCookie({
        authUserId: voter.authUserId,
        phoneE164: voter.phoneE164,
        displayName: voter.displayName ?? displayName,
      });
      const status = await repo.getVoterStatus(event.id, voter.authUserId);
      return NextResponse.json({
        verified: true,
        phoneE164: voter.phoneE164,
        displayName: status.displayName ?? displayName,
        votedSelfieId: status.votedSelfieId,
      });
    }

    const supabase = await createServerAuthClient();
    const { data, error } = await supabase.auth.verifyOtp({
      phone: parsed.data.phone,
      token: parsed.data.token,
      type: "sms",
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: error?.message ?? "OTP verification failed" },
        { status: 401 }
      );
    }

    const status = await repo.getVoterStatus(event.id, data.user.id);
    return NextResponse.json({
      verified: true,
      phoneE164: parsed.data.phone,
      displayName: status.displayName ?? displayName,
      votedSelfieId: status.votedSelfieId,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
