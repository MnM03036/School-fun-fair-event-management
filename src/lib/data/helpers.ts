import type { EventRecord } from "@/lib/types";
import { encryptString, decryptString } from "@/lib/crypto";
import {
  setEphemeralValue,
  getEphemeralValue,
  deleteEphemeralValue,
} from "@/lib/rate-limit";

export type ActivityType = "song" | "selfie" | "voting";

export function isEventActivityOpen(
  event: EventRecord,
  activity: ActivityType,
  now = new Date()
): boolean {
  if (event.status !== "live") return false;

  if (activity === "song") {
    if (event.song_control_mode === "manual") return event.song_manual_open;
    if (!event.song_opens_at || !event.song_closes_at) return false;
    return (
      now >= new Date(event.song_opens_at) &&
      now < new Date(event.song_closes_at)
    );
  }

  if (activity === "selfie") {
    if (event.selfie_control_mode === "manual") return event.selfie_manual_open;
    if (!event.selfie_opens_at || !event.selfie_closes_at) return false;
    return (
      now >= new Date(event.selfie_opens_at) &&
      now < new Date(event.selfie_closes_at)
    );
  }

  if (event.voting_control_mode === "manual") return event.voting_manual_open;
  if (!event.voting_opens_at || !event.voting_closes_at) return false;
  return (
    now >= new Date(event.voting_opens_at) &&
    now < new Date(event.voting_closes_at)
  );
}

const TICKET_KEY_PREFIX = "selfie_capture_ticket:";

export async function storeRelayCaptureTicket(
  authorizationId: string,
  rawToken: string,
  ttlSeconds: number
) {
  await setEphemeralValue(
    `${TICKET_KEY_PREFIX}${authorizationId}`,
    encryptString(rawToken),
    ttlSeconds
  );
}

export async function readRelayCaptureTicket(
  authorizationId: string
): Promise<string | null> {
  const encrypted = await getEphemeralValue(
    `${TICKET_KEY_PREFIX}${authorizationId}`
  );
  if (!encrypted) return null;
  return decryptString(encrypted);
}

export async function clearRelayCaptureTicket(authorizationId: string) {
  await deleteEphemeralValue(`${TICKET_KEY_PREFIX}${authorizationId}`);
}
