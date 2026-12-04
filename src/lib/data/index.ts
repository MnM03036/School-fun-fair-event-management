import { getEnv } from "@/lib/env";
import type { FestRepository } from "./interface";
import { MockFestRepository } from "./mock-repository";
import { SupabaseFestRepository } from "./supabase-repository";

let cachedMock: MockFestRepository | null = null;
let cachedSupabase: SupabaseFestRepository | null = null;

export function getFestRepository(): FestRepository {
  const env = getEnv();
  if (env.isMockMode) {
    if (!cachedMock) cachedMock = new MockFestRepository();
    return cachedMock;
  }
  if (!cachedSupabase) cachedSupabase = new SupabaseFestRepository();
  return cachedSupabase;
}

export * from "./interface";
