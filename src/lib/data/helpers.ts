import fs from "fs";
import os from "os";
import path from "path";
import type { EventRecord } from "@/lib/types";
import { encryptString, decryptString } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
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
const BASE_UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "campus-fest-uploads")
  : path.join(process.cwd(), ".local-dev-uploads");
const LOCAL_TICKETS_PATH = path.join(BASE_UPLOADS_DIR, ".relay-tickets.json");

type PersistedTicketsMap = Record<string, { encrypted: string; expiresAt: number }>;

function readLocalTicketsFile(): PersistedTicketsMap {
  try {
    if (!fs.existsSync(LOCAL_TICKETS_PATH)) return {};
    const raw = fs.readFileSync(LOCAL_TICKETS_PATH, "utf8");
    const parsed = JSON.parse(raw) as PersistedTicketsMap;
    const now = Date.now();
    const active: PersistedTicketsMap = {};
    for (const [id, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.encrypted === "string" && entry.expiresAt > now) {
        active[id] = entry;
      }
    }
    return active;
  } catch {
    return {};
  }
}

function writeLocalTicketsFile(tickets: PersistedTicketsMap): void {
  try {
    fs.mkdirSync(path.dirname(LOCAL_TICKETS_PATH), { recursive: true });
    fs.writeFileSync(LOCAL_TICKETS_PATH, JSON.stringify(tickets, null, 2), "utf8");
  } catch {
    // Ignore filesystem errors in read-only runtimes; in-memory store remains active.
  }
}

export async function storeRelayCaptureTicket(
  authorizationId: string,
  rawToken: string,
  ttlSeconds: number
) {
  const encrypted = encryptString(rawToken);
  await setEphemeralValue(
    `${TICKET_KEY_PREFIX}${authorizationId}`,
    encrypted,
    ttlSeconds
  );
  if (!getEnv().hasUpstash) {
    const tickets = readLocalTicketsFile();
    tickets[authorizationId] = {
      encrypted,
      expiresAt: Date.now() + ttlSeconds * 1000,
    };
    writeLocalTicketsFile(tickets);
  }
}

export async function readRelayCaptureTicket(
  authorizationId: string
): Promise<string | null> {
  const encrypted = await getEphemeralValue(
    `${TICKET_KEY_PREFIX}${authorizationId}`
  );
  if (encrypted) {
    return decryptString(encrypted);
  }
  if (!getEnv().hasUpstash) {
    const tickets = readLocalTicketsFile();
    const entry = tickets[authorizationId];
    if (entry && entry.expiresAt > Date.now()) {
      return decryptString(entry.encrypted);
    }
  }
  return null;
}

export async function clearRelayCaptureTicket(authorizationId: string) {
  await deleteEphemeralValue(`${TICKET_KEY_PREFIX}${authorizationId}`);
  if (!getEnv().hasUpstash) {
    const tickets = readLocalTicketsFile();
    if (authorizationId in tickets) {
      delete tickets[authorizationId];
      writeLocalTicketsFile(tickets);
    }
  }
}
