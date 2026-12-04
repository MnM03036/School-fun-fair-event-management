import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { createServerAuthClient } from "@/lib/supabase/server";
import { clearDevVoterCookie } from "@/lib/auth/cookies";

export async function POST() {
  if (getEnv().isMockMode) {
    await clearDevVoterCookie();
  } else {
    const supabase = await createServerAuthClient();
    await supabase.auth.signOut();
  }
  return NextResponse.json({ ok: true });
}
