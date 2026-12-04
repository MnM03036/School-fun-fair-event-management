export function getEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim() || "";
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || "";

  const hasSupabase = Boolean(supabaseUrl && supabaseAnonKey && supabaseServiceKey);
  const isMockMode =
    !hasSupabase || process.env.DEV_MOCK_MODE?.toLowerCase() === "true";

  if (!hasSupabase && process.env.NODE_ENV === "production") {
    // Allow build phase without env vars, but warn clearly at runtime if missing
    console.warn(
      "[campus-fest] Supabase env vars are missing; falling back to local mock mode."
    );
  }

  return {
    appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
    defaultEventSlug:
      process.env.NEXT_PUBLIC_DEFAULT_EVENT_SLUG?.trim() || "fun-fair",
    siteName:
      process.env.NEXT_PUBLIC_SITE_NAME?.trim() ||
      "Fun Fair — Hillgreen High School and Jr. College",
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceKey,
    selfiesBucket: process.env.SUPABASE_SELFIES_BUCKET?.trim() || "event-selfies",
    appSessionSecret:
      process.env.APP_SESSION_SECRET?.trim() ||
      "dev-insecure-local-secret-change-in-production-32ch",
    upstashUrl,
    upstashToken,
    hasUpstash: Boolean(upstashUrl && upstashToken),
    hasSupabase,
    isMockMode,
  };
}
