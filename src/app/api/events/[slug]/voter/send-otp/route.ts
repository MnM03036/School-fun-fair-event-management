import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { getFestRepository } from "@/lib/data";
import { sendOtpSchema } from "@/lib/validation";
import { createServerAuthClient } from "@/lib/supabase/server";
import { getClientIp, handleApiError } from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const body = await req.json();
    const parsed = sendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid phone number" },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const [ipLimit, phoneLimit] = await Promise.all([
      checkRateLimit(`otp_ip:${slug}:${ip}`, 10, 300),
      checkRateLimit(`otp_phone:${slug}:${parsed.data.phone}`, 5, 600),
    ]);
    if (!ipLimit.allowed || !phoneLimit.allowed) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const repo = getFestRepository();
    const event = await repo.getEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const env = getEnv();
    if (env.isMockMode) {
      const result = await repo.devSendVoterOtp?.(parsed.data.phone);
      return NextResponse.json({
        sent: true,
        devMode: true,
        devHint: `Local dev mode active — enter OTP ${result?.devCode ?? "123456"}`,
      });
    }

    const supabase = await createServerAuthClient();
    const { error } = await supabase.auth.signInWithOtp({
      phone: parsed.data.phone,
      options: {
        data: { display_name: parsed.data.displayName },
      },
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ sent: true, devMode: false });
  } catch (err) {
    return handleApiError(err);
  }
}
