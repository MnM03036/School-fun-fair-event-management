import { cookies } from "next/headers";
import { encryptString, decryptString } from "@/lib/crypto";

export const STUDENT_SESSION_COOKIE = "fest_student_session";
export const DEV_ADMIN_COOKIE = "fest_dev_admin";
export const DEV_VOTER_COOKIE = "fest_dev_voter";

const IS_PROD = process.env.NODE_ENV === "production";

export async function setStudentSessionCookie(rawToken: string, expiresAt: Date) {
  const store = await cookies();
  store.set(STUDENT_SESSION_COOKIE, rawToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getStudentSessionCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(STUDENT_SESSION_COOKIE)?.value ?? null;
}

export async function clearStudentSessionCookie() {
  const store = await cookies();
  store.delete(STUDENT_SESSION_COOKIE);
}

export interface DevAdminCookiePayload {
  userId: string;
  email: string;
}

export async function setDevAdminCookie(payload: DevAdminCookiePayload) {
  const store = await cookies();
  store.set(DEV_ADMIN_COOKIE, encryptString(JSON.stringify(payload)), {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function getDevAdminCookie(): Promise<DevAdminCookiePayload | null> {
  const store = await cookies();
  const raw = store.get(DEV_ADMIN_COOKIE)?.value;
  if (!raw) return null;
  const decrypted = decryptString(raw);
  if (!decrypted) return null;
  try {
    return JSON.parse(decrypted) as DevAdminCookiePayload;
  } catch {
    return null;
  }
}

export async function clearDevAdminCookie() {
  const store = await cookies();
  store.delete(DEV_ADMIN_COOKIE);
}

export interface DevVoterCookiePayload {
  authUserId: string;
  phoneE164: string;
  displayName: string;
}

export async function setDevVoterCookie(payload: DevVoterCookiePayload) {
  const store = await cookies();
  store.set(DEV_VOTER_COOKIE, encryptString(JSON.stringify(payload)), {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function getDevVoterCookie(): Promise<DevVoterCookiePayload | null> {
  const store = await cookies();
  const raw = store.get(DEV_VOTER_COOKIE)?.value;
  if (!raw) return null;
  const decrypted = decryptString(raw);
  if (!decrypted) return null;
  try {
    return JSON.parse(decrypted) as DevVoterCookiePayload;
  } catch {
    return null;
  }
}

export async function clearDevVoterCookie() {
  const store = await cookies();
  store.delete(DEV_VOTER_COOKIE);
}
