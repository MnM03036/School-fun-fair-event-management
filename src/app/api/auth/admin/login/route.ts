import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { getFestRepository } from "@/lib/data";
import { adminLoginSchema } from "@/lib/validation";
import { createServerAuthClient } from "@/lib/supabase/server";
import { setDevAdminCookie } from "@/lib/auth/cookies";
import { getClientIp, handleApiError } from "@/lib/auth/guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`admin_login:${ip}`, 20, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = adminLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials" },
        { status: 400 }
      );
    }

    const env = getEnv();
    const repo = getFestRepository();

    if (env.isMockMode) {
      const user = await repo.devAdminSignIn!(
        parsed.data.email,
        parsed.data.password
      );
      await setDevAdminCookie(user);
      return NextResponse.json({ ok: true, email: user.email });
    }

    const supabase = await createServerAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error || !data.user) {
      return NextResponse.json(
        { error: error?.message ?? "Invalid email or password" },
        { status: 401 }
      );
    }

    return NextResponse.json({ ok: true, email: data.user.email });
  } catch (err) {
    return handleApiError(err);
  }
}
