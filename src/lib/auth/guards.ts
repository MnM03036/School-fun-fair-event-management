import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import type { AdminUserContext, AppRole, VoterSessionContext } from "@/lib/types";
import { createServerAuthClient } from "@/lib/supabase/server";
import {
  getDevAdminCookie,
  getDevVoterCookie,
  getStudentSessionCookie,
} from "./cookies";
import {
  AppError,
  getFestRepository,
  type StudentSessionDetails,
} from "@/lib/data";

export async function requireStudentSession(): Promise<StudentSessionDetails> {
  const rawToken = await getStudentSessionCookie();
  if (!rawToken) {
    throw new AppError("Student registration session required", 401);
  }
  const details = await getFestRepository().getStudentBySessionToken(rawToken);
  if (!details) {
    throw new AppError("Student session expired or invalid", 401);
  }
  return details;
}

export async function requireStaffUserId(): Promise<{
  userId: string;
  email: string;
}> {
  const env = getEnv();
  if (env.isMockMode) {
    const devCookie = await getDevAdminCookie();
    if (!devCookie) {
      throw new AppError("Admin authentication required", 401);
    }
    return devCookie;
  }

  const supabase = await createServerAuthClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new AppError("Admin authentication required", 401);
  }
  return { userId: user.id, email: user.email ?? "" };
}

export async function getOptionalAdminContext(
  eventId: string
): Promise<AdminUserContext | null> {
  const env = getEnv();
  const repo = getFestRepository();

  if (env.isMockMode) {
    const devCookie = await getDevAdminCookie();
    if (!devCookie) return null;
    return repo.getAdminContextForUser(
      eventId,
      devCookie.userId,
      devCookie.email
    );
  }

  const supabase = await createServerAuthClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  return repo.getAdminContextForUser(eventId, user.id, user.email ?? "");
}

export async function requireAdminRole(
  eventId: string,
  allowedRoles: AppRole[]
): Promise<AdminUserContext> {
  const ctx = await getOptionalAdminContext(eventId);
  if (!ctx) {
    throw new AppError("Admin authentication required", 401);
  }
  const permitted = ctx.roles.some((r) => allowedRoles.includes(r));
  if (!permitted) {
    throw new AppError("You do not have permission for this action", 403);
  }
  return ctx;
}

export async function getOptionalVoterContext(
  eventId: string
): Promise<VoterSessionContext | null> {
  const env = getEnv();
  const repo = getFestRepository();

  if (env.isMockMode) {
    const devVoter = await getDevVoterCookie();
    if (!devVoter) return null;
    const status = await repo.getVoterStatus(eventId, devVoter.authUserId);
    return {
      authUserId: devVoter.authUserId,
      phoneE164: devVoter.phoneE164,
      displayName: status.displayName ?? devVoter.displayName,
      votedSelfieId: status.votedSelfieId,
    };
  }

  const supabase = await createServerAuthClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.phone || !user.phone_confirmed_at) {
    return null;
  }
  const normalizedPhone = user.phone.startsWith("+")
    ? user.phone
    : `+${user.phone}`;
  const status = await repo.getVoterStatus(eventId, user.id);
  return {
    authUserId: user.id,
    phoneE164: normalizedPhone,
    displayName: status.displayName,
    votedSelfieId: status.votedSelfieId,
  };
}

export function handleApiError(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.statusCode }
    );
  }
  console.error("[api-error]", err);
  return NextResponse.json(
    { error: "An unexpected server error occurred." },
    { status: 500 }
  );
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "unknown";
}
