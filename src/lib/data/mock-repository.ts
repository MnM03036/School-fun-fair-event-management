import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import type {
  AdminUserContext,
  AppRole,
  AuditLogRecord,
  EventRecord,
  LeaderboardEntry,
  PublicEventState,
  PublicGalleryItem,
  SelfieAuthorizationRecord,
  SelfieRecord,
  SongRequestRecord,
  SongStatusHistoryRecord,
  StudentRecord,
  VoterSessionContext,
  WinnerEntry,
} from "@/lib/types";
import {
  decryptString,
  encryptString,
  generateOpaqueToken,
  sha256Hex,
} from "@/lib/crypto";
import {
  clearRelayCaptureTicket,
  isEventActivityOpen,
  readRelayCaptureTicket,
  storeRelayCaptureTicket,
} from "./helpers";
import {
  AppError,
  type AdminOverviewStats,
  type EventRoleAssignment,
  type FestRepository,
  type ModerationSelfieItem,
  type RegisterStudentInput,
  type SelfieAuthWithStudent,
  type SongRequestWithStudent,
  type StudentSessionDetails,
  type StudentSongWithHistory,
  type UpdateEventSettingsInput,
} from "./interface";

interface MockStudentSession {
  id: string;
  event_id: string;
  student_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  last_seen_at: string | null;
  created_at: string;
}

interface MockVoter {
  id: string;
  event_id: string;
  auth_user_id: string;
  phone_e164: string;
  display_name: string;
  verified_at: string;
}

interface MockVote {
  id: string;
  event_id: string;
  voter_id: string;
  selfie_id: string;
  status: "cast" | "voided";
  cast_at: string;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
}

interface MockWinner {
  event_id: string;
  place: number;
  selfie_id: string;
  vote_count_snapshot: number;
  finalized_by: string;
  finalized_at: string;
}

interface MockAdminUser {
  id: string;
  email: string;
  password: string;
  display_name: string;
}

interface MockRole {
  id: string;
  event_id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
}

interface MockDbState {
  events: EventRecord[];
  adminUsers: MockAdminUser[];
  roles: MockRole[];
  students: StudentRecord[];
  studentSessions: MockStudentSession[];
  songRequests: SongRequestRecord[];
  songHistory: SongStatusHistoryRecord[];
  selfieAuthorizations: SelfieAuthorizationRecord[];
  selfies: SelfieRecord[];
  voters: MockVoter[];
  votes: MockVote[];
  winners: MockWinner[];
  auditLogs: AuditLogRecord[];
  nextAuditId: number;
  relayTickets?: Record<string, { encrypted: string; expiresAt: number }>;
}

const DB_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), "campus-fest-dev-db.json")
  : path.join(process.cwd(), ".local-dev-db.json");
const UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "campus-fest-uploads")
  : path.join(process.cwd(), ".local-dev-uploads");

function createInitialState(): MockDbState {
  const now = new Date().toISOString();
  const eventId = "11111111-1111-4111-8111-111111111111";
  const superAdminId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const djUserId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const verifierUserId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const sampleStudent1 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const sampleStudent2 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const sampleSong1 = "22222222-2222-4222-8222-222222222221";
  const sampleSong2 = "22222222-2222-4222-8222-222222222222";

  return {
    events: [
      {
        id: eventId,
        name: "Fun Fair",
        slug: "fun-fair",
        college_name: "Hillgreen High School and Jr. College",
        timezone: "Asia/Kolkata",
        starts_at: null,
        ends_at: null,
        status: "live",
        song_control_mode: "manual",
        song_manual_open: true,
        song_opens_at: null,
        song_closes_at: null,
        selfie_control_mode: "manual",
        selfie_manual_open: true,
        selfie_opens_at: null,
        selfie_closes_at: null,
        voting_control_mode: "manual",
        voting_manual_open: true,
        voting_opens_at: null,
        voting_closes_at: null,
        song_coupon_cost: 1,
        selfie_coupon_cost: 2,
        contest_title: "Fun Fair Selfie Contest",
        created_by: superAdminId,
        created_at: now,
        updated_at: now,
      },
    ],
    adminUsers: [
      {
        id: superAdminId,
        email: "admin@hillgreen.edu",
        password: "admin1234",
        display_name: "Fun Fair Super Admin",
      },
      {
        id: djUserId,
        email: "dj@hillgreen.edu",
        password: "dj1234",
        display_name: "Campus DJ",
      },
      {
        id: verifierUserId,
        email: "verifier@hillgreen.edu",
        password: "verify1234",
        display_name: "Desk Verifier",
      },
    ],
    roles: [
      {
        id: crypto.randomUUID(),
        event_id: eventId,
        user_id: superAdminId,
        role: "super_admin",
        created_at: now,
      },
      {
        id: crypto.randomUUID(),
        event_id: eventId,
        user_id: djUserId,
        role: "dj_operator",
        created_at: now,
      },
      {
        id: crypto.randomUUID(),
        event_id: eventId,
        user_id: verifierUserId,
        role: "verification_admin",
        created_at: now,
      },
    ],
    students: [
      {
        id: sampleStudent1,
        event_id: eventId,
        full_name: "Aarav Deshmukh",
        roll_number: "HG-204",
        college_name: "Hillgreen High School and Jr. College",
        department: "Science",
        class_name: "12th Sci-A",
        phone_e164: "+919876543210",
        verification_status: "verified",
        verified_by: superAdminId,
        verified_at: now,
        rejection_reason: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: sampleStudent2,
        event_id: eventId,
        full_name: "Priya Kulkarni",
        roll_number: "HG-318",
        college_name: "Hillgreen High School and Jr. College",
        department: "Commerce",
        class_name: "11th Com-B",
        phone_e164: "+919876543211",
        verification_status: "pending",
        verified_by: null,
        verified_at: null,
        rejection_reason: null,
        created_at: now,
        updated_at: now,
      },
    ],
    studentSessions: [],
    songRequests: [
      {
        id: sampleSong1,
        event_id: eventId,
        student_id: sampleStudent1,
        song_title: "Kesariya",
        artist: "Arijit Singh",
        dedication: "For 12th Science squad!",
        coupons_required_snapshot: 1,
        coupon_received_at: now,
        coupon_received_by: superAdminId,
        approval_status: "approved",
        approved_at: now,
        approved_by: superAdminId,
        rejection_reason: null,
        playback_status: "currently_playing",
        queue_position: null,
        queued_at: now,
        currently_playing_at: now,
        played_at: null,
        submitted_at: now,
        created_at: now,
        updated_at: now,
      },
      {
        id: sampleSong2,
        event_id: eventId,
        student_id: sampleStudent1,
        song_title: "Levitating",
        artist: "Dua Lipa",
        dedication: "Fun Fair vibes!",
        coupons_required_snapshot: 1,
        coupon_received_at: null,
        coupon_received_by: null,
        approval_status: "pending",
        approved_at: null,
        approved_by: null,
        rejection_reason: null,
        playback_status: "not_queued",
        queue_position: null,
        queued_at: null,
        currently_playing_at: null,
        played_at: null,
        submitted_at: now,
        created_at: now,
        updated_at: now,
      },
    ],
    songHistory: [
      {
        id: crypto.randomUUID(),
        event_id: eventId,
        song_request_id: sampleSong1,
        from_approval_status: null,
        to_approval_status: "pending",
        from_playback_status: null,
        to_playback_status: "not_queued",
        actor_user_id: null,
        note: "Request submitted",
        changed_at: now,
      },
      {
        id: crypto.randomUUID(),
        event_id: eventId,
        song_request_id: sampleSong1,
        from_approval_status: "pending",
        to_approval_status: "approved",
        from_playback_status: "not_queued",
        to_playback_status: "in_queue",
        actor_user_id: superAdminId,
        note: null,
        changed_at: now,
      },
      {
        id: crypto.randomUUID(),
        event_id: eventId,
        song_request_id: sampleSong1,
        from_approval_status: "approved",
        to_approval_status: "approved",
        from_playback_status: "in_queue",
        to_playback_status: "currently_playing",
        actor_user_id: djUserId,
        note: null,
        changed_at: now,
      },
      {
        id: crypto.randomUUID(),
        event_id: eventId,
        song_request_id: sampleSong2,
        from_approval_status: null,
        to_approval_status: "pending",
        from_playback_status: null,
        to_playback_status: "not_queued",
        actor_user_id: null,
        note: "Request submitted",
        changed_at: now,
      },
    ],
    selfieAuthorizations: [],
    selfies: [],
    voters: [],
    votes: [],
    winners: [],
    auditLogs: [
      {
        id: 1,
        event_id: eventId,
        actor_user_id: superAdminId,
        action: "event.seeded",
        entity_type: "event",
        entity_id: eventId,
        details: { mode: "local_dev_fallback" },
        created_at: now,
      },
    ],
    nextAuditId: 2,
    relayTickets: {},
  };
}

const globalForMockDb = globalThis as unknown as {
  __mockDbState?: MockDbState;
};

function readDb(): MockDbState {
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, "utf8");
      const parsed = JSON.parse(raw) as MockDbState;
      globalForMockDb.__mockDbState = parsed;
      return parsed;
    } catch {
      // Fall through to in-memory or initial state
    }
  }
  if (process.env.VERCEL && globalForMockDb.__mockDbState) {
    return globalForMockDb.__mockDbState;
  }
  const initial = createInitialState();
  globalForMockDb.__mockDbState = initial;
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf8");
  } catch {
    // Ignore write failure in read-only runtimes
  }
  return initial;
}

function writeDb(state: MockDbState) {
  globalForMockDb.__mockDbState = state;
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Ignore write failure in read-only runtimes
  }
}

function addAudit(
  state: MockDbState,
  eventId: string,
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {}
) {
  state.auditLogs.unshift({
    id: state.nextAuditId++,
    event_id: eventId,
    actor_user_id: actorUserId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
    created_at: new Date().toISOString(),
  });
}

function hasRole(
  state: MockDbState,
  eventId: string,
  userId: string,
  allowed: AppRole[]
): boolean {
  return state.roles.some(
    (r) =>
      r.event_id === eventId &&
      r.user_id === userId &&
      allowed.includes(r.role)
  );
}

function assertStudentNotRejected(
  state: MockDbState,
  eventId: string,
  studentId: string
): StudentRecord {
  const student = state.students.find(
    (s) => s.event_id === eventId && s.id === studentId
  );
  if (!student) {
    throw new AppError("Student record not found", 404);
  }
  if (student.verification_status === "rejected") {
    throw new AppError(
      "Your registration was rejected by the verification desk.",
      403
    );
  }
  return student;
}

function autoVerifyPendingStudent(
  state: MockDbState,
  student: StudentRecord,
  actorUserId: string,
  now: string
): void {
  if (student.verification_status !== "pending") return;
  student.verification_status = "verified";
  student.verified_by = actorUserId;
  student.verified_at = now;
  student.rejection_reason = null;
  student.updated_at = now;

  addAudit(
    state,
    student.event_id,
    actorUserId,
    "student.verified",
    "student",
    student.id,
    {
      verification_status: student.verification_status,
      rejection_reason: student.rejection_reason,
    }
  );
}

function signedDevUrl(storagePath: string): string {
  return `/api/dev-uploads/${encodeURIComponent(storagePath)}`;
}

function computeLeaderboard(state: MockDbState, eventId: string): LeaderboardEntry[] {
  const counts = new Map<string, number>();
  for (const v of state.votes) {
    if (v.event_id === eventId && v.status === "cast") {
      counts.set(v.selfie_id, (counts.get(v.selfie_id) ?? 0) + 1);
    }
  }

  const published = state.selfies
    .filter((sf) => sf.event_id === eventId && sf.status === "published")
    .map((sf) => {
      const student = state.students.find((st) => st.id === sf.student_id);
      return {
        event_id: eventId,
        selfie_id: sf.id,
        contestant_name: student?.full_name ?? "Contestant",
        class_name: student?.class_name ?? "",
        vote_count: counts.get(sf.id) ?? 0,
        submitted_at: sf.submitted_at,
        rank_position: 0,
        image_url: signedDevUrl(sf.storage_path),
      };
    });

  published.sort((a, b) => {
    if (b.vote_count !== a.vote_count) return b.vote_count - a.vote_count;
    const tDiff =
      new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime();
    if (tDiff !== 0) return tDiff;
    return a.selfie_id.localeCompare(b.selfie_id);
  });

  published.forEach((entry, i) => {
    entry.rank_position = i + 1;
  });

  return published;
}

export class MockFestRepository implements FestRepository {
  async getEventBySlug(slug: string): Promise<EventRecord | null> {
    const db = readDb();
    return db.events.find((e) => e.slug === slug) ?? null;
  }

  async getEventById(eventId: string): Promise<EventRecord | null> {
    const db = readDb();
    return db.events.find((e) => e.id === eventId) ?? null;
  }

  async getPublicEventState(slug: string): Promise<PublicEventState | null> {
    const db = readDb();
    const event = db.events.find((e) => e.slug === slug);
    if (!event) return null;

    const currentSong = db.songRequests.find(
      (s) => s.event_id === event.id && s.playback_status === "currently_playing"
    );
    const requester = currentSong
      ? db.students.find((st) => st.id === currentSong.student_id)
      : null;

    const winnersFinalized = db.winners.some((w) => w.event_id === event.id);

    return {
      id: event.id,
      name: event.name,
      slug: event.slug,
      college_name: event.college_name,
      timezone: event.timezone,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      status: event.status,
      contest_title: event.contest_title,
      song_coupon_cost: event.song_coupon_cost,
      selfie_coupon_cost: event.selfie_coupon_cost,
      activities: {
        songOpen: isEventActivityOpen(event, "song"),
        selfieOpen: isEventActivityOpen(event, "selfie"),
        votingOpen: isEventActivityOpen(event, "voting"),
      },
      currently_playing: currentSong
        ? {
            id: currentSong.id,
            song_title: currentSong.song_title,
            artist: currentSong.artist,
            dedication: currentSong.dedication,
            requester_name: requester?.full_name ?? "Student",
            currently_playing_at:
              currentSong.currently_playing_at ?? currentSong.updated_at,
          }
        : null,
      winners_finalized: winnersFinalized,
    };
  }

  async registerStudent(
    eventId: string,
    input: RegisterStudentInput
  ): Promise<{ student: StudentRecord; rawToken: string; expiresAt: Date }> {
    const db = readDb();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (event.status !== "live") {
      throw new AppError("Student registration is only open while the event is live.", 403);
    }

    const normalizedRoll = input.rollNumber.trim().toLowerCase();
    const duplicate = db.students.find(
      (s) =>
        s.event_id === eventId &&
        s.roll_number.trim().toLowerCase() === normalizedRoll
    );
    if (duplicate) {
      throw new AppError(
        "This roll number is already registered for this event. If you lost your session, ask an admin at the verification desk for a recovery link.",
        409
      );
    }

    const now = new Date().toISOString();
    const student: StudentRecord = {
      id: crypto.randomUUID(),
      event_id: eventId,
      full_name: input.fullName.trim(),
      roll_number: input.rollNumber.trim(),
      college_name: input.collegeName.trim(),
      department: input.department.trim(),
      class_name: input.className.trim(),
      phone_e164: input.phone,
      verification_status: "pending",
      verified_by: null,
      verified_at: null,
      rejection_reason: null,
      created_at: now,
      updated_at: now,
    };
    db.students.push(student);

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    db.studentSessions.push({
      id: crypto.randomUUID(),
      event_id: eventId,
      student_id: student.id,
      token_hash: sha256Hex(rawToken),
      expires_at: expiresAt.toISOString(),
      revoked_at: null,
      last_seen_at: now,
      created_at: now,
    });

    addAudit(db, eventId, null, "student.registered", "student", student.id, {
      class_name: student.class_name,
    });
    writeDb(db);
    return { student, rawToken, expiresAt };
  }

  async getStudentBySessionToken(
    rawToken: string
  ): Promise<StudentSessionDetails | null> {
    const db = readDb();
    const hash = sha256Hex(rawToken);
    const now = Date.now();
    const session = db.studentSessions.find(
      (s) =>
        s.token_hash === hash &&
        s.revoked_at === null &&
        new Date(s.expires_at).getTime() > now
    );
    if (!session) return null;

    const student = db.students.find((st) => st.id === session.student_id);
    const event = db.events.find((e) => e.id === session.event_id);
    if (!student || !event) return null;

    session.last_seen_at = new Date().toISOString();
    writeDb(db);

    const selfieAuthorization =
      db.selfieAuthorizations.find(
        (a) => a.event_id === event.id && a.student_id === student.id
      ) ?? null;

    let captureTicket: string | null = null;
    if (
      selfieAuthorization &&
      selfieAuthorization.status === "ready_for_capture" &&
      selfieAuthorization.capture_token_expires_at &&
      new Date(selfieAuthorization.capture_token_expires_at).getTime() > now
    ) {
      captureTicket = await readRelayCaptureTicket(selfieAuthorization.id);
      if (!captureTicket) {
        const persisted = db.relayTickets?.[selfieAuthorization.id];
        if (persisted && persisted.expiresAt > now) {
          captureTicket = decryptString(persisted.encrypted);
        }
      }
    }

    const selfie =
      db.selfies.find(
        (sf) => sf.event_id === event.id && sf.student_id === student.id
      ) ?? null;

    return {
      student,
      event,
      selfieAuthorization,
      captureTicket,
      selfie,
    };
  }

  async issueStudentRecoverySession(
    eventId: string,
    studentId: string,
    actorUserId: string
  ): Promise<{ rawToken: string; expiresAt: Date }> {
    const db = readDb();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (event.status === "archived") throw new AppError("Event is archived", 403);
    if (!hasRole(db, eventId, actorUserId, ["super_admin", "verification_admin"])) {
      throw new AppError("Insufficient permission to issue recovery links", 403);
    }
    const student = db.students.find(
      (s) => s.event_id === eventId && s.id === studentId
    );
    if (!student) throw new AppError("Student not found", 404);

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const now = new Date().toISOString();
    db.studentSessions.push({
      id: crypto.randomUUID(),
      event_id: eventId,
      student_id: studentId,
      token_hash: sha256Hex(rawToken),
      expires_at: expiresAt.toISOString(),
      revoked_at: null,
      last_seen_at: null,
      created_at: now,
    });

    addAudit(
      db,
      eventId,
      actorUserId,
      "student_session.recovery_issued",
      "student",
      studentId
    );
    writeDb(db);
    return { rawToken, expiresAt };
  }

  async listStudentsForAdmin(
    eventId: string,
    status?: string,
    query?: string
  ): Promise<StudentRecord[]> {
    const db = readDb();
    let list = db.students.filter((s) => s.event_id === eventId);
    if (status && status !== "all") {
      list = list.filter((s) => s.verification_status === status);
    }
    if (query?.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.full_name.toLowerCase().includes(q) ||
          s.roll_number.toLowerCase().includes(q) ||
          s.class_name.toLowerCase().includes(q) ||
          s.phone_e164.includes(q)
      );
    }
    return list.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  async verifyStudentIdentity(
    studentId: string,
    actorUserId: string,
    approve: boolean,
    rejectionReason?: string
  ): Promise<StudentRecord> {
    const db = readDb();
    const student = db.students.find((s) => s.id === studentId);
    if (!student) throw new AppError("Student record not found", 404);
    const event = db.events.find((e) => e.id === student.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (
      !hasRole(db, student.event_id, actorUserId, [
        "super_admin",
        "verification_admin",
      ])
    ) {
      throw new AppError("Insufficient permission to verify students", 403);
    }

    const now = new Date().toISOString();
    if (approve) {
      student.verification_status = "verified";
      student.verified_by = actorUserId;
      student.verified_at = now;
      student.rejection_reason = null;
    } else {
      student.verification_status = "rejected";
      student.verified_by = null;
      student.verified_at = null;
      student.rejection_reason = rejectionReason?.trim() || null;
    }
    student.updated_at = now;

    addAudit(
      db,
      student.event_id,
      actorUserId,
      approve ? "student.verified" : "student.rejected",
      "student",
      student.id,
      {
        verification_status: student.verification_status,
        rejection_reason: student.rejection_reason,
      }
    );
    writeDb(db);
    return student;
  }

  async createSongRequest(
    eventId: string,
    studentId: string,
    input: { songTitle: string; artist?: string; dedication?: string }
  ): Promise<SongRequestRecord> {
    const db = readDb();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (!isEventActivityOpen(event, "song")) {
      throw new AppError("Song requests are currently closed", 403);
    }
    assertStudentNotRejected(db, eventId, studentId);

    const now = new Date().toISOString();
    const record: SongRequestRecord = {
      id: crypto.randomUUID(),
      event_id: eventId,
      student_id: studentId,
      song_title: input.songTitle.trim(),
      artist: input.artist?.trim() || null,
      dedication: input.dedication?.trim() || null,
      coupons_required_snapshot: event.song_coupon_cost,
      coupon_received_at: null,
      coupon_received_by: null,
      approval_status: "pending",
      approved_at: null,
      approved_by: null,
      rejection_reason: null,
      playback_status: "not_queued",
      queue_position: null,
      queued_at: null,
      currently_playing_at: null,
      played_at: null,
      submitted_at: now,
      created_at: now,
      updated_at: now,
    };
    db.songRequests.push(record);
    db.songHistory.push({
      id: crypto.randomUUID(),
      event_id: eventId,
      song_request_id: record.id,
      from_approval_status: null,
      to_approval_status: "pending",
      from_playback_status: null,
      to_playback_status: "not_queued",
      actor_user_id: null,
      note: "Request submitted",
      changed_at: now,
    });

    writeDb(db);
    return record;
  }

  async listStudentSongRequests(
    eventId: string,
    studentId: string
  ): Promise<StudentSongWithHistory[]> {
    const db = readDb();
    return db.songRequests
      .filter((r) => r.event_id === eventId && r.student_id === studentId)
      .sort(
        (a, b) =>
          new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
      )
      .map((r) => ({
        ...r,
        history: db.songHistory
          .filter((h) => h.song_request_id === r.id)
          .sort(
            (a, b) =>
              new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime()
          ),
      }));
  }

  async listSongRequestsForAdmin(
    eventId: string,
    approvalStatus?: string
  ): Promise<SongRequestWithStudent[]> {
    const db = readDb();
    let list = db.songRequests.filter((r) => r.event_id === eventId);
    if (approvalStatus && approvalStatus !== "all") {
      list = list.filter((r) => r.approval_status === approvalStatus);
    }
    return list
      .sort(
        (a, b) =>
          new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime()
      )
      .map((r) => {
        const st = db.students.find((s) => s.id === r.student_id);
        return {
          ...r,
          student_name: st?.full_name ?? "Student",
          student_class: st?.class_name ?? "",
          student_roll_number: st?.roll_number ?? "",
        };
      });
  }

  async approveSongRequest(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord> {
    const db = readDb();
    const r = db.songRequests.find((x) => x.id === songRequestId);
    if (!r) throw new AppError("Song request not found", 404);
    const event = db.events.find((e) => e.id === r.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (
      !hasRole(db, r.event_id, actorUserId, [
        "super_admin",
        "verification_admin",
      ])
    ) {
      throw new AppError("Insufficient permission to approve song requests", 403);
    }
    if (r.approval_status !== "pending") {
      throw new AppError("Song request is not pending approval", 409);
    }
    const st = db.students.find(
      (s) => s.event_id === r.event_id && s.id === r.student_id
    );
    if (!st) {
      throw new AppError("Student record not found", 404);
    }
    if (st.verification_status === "rejected") {
      throw new AppError("Student registration has been rejected", 409);
    }

    const now = new Date().toISOString();
    autoVerifyPendingStudent(db, st, actorUserId, now);
    r.coupon_received_at = now;
    r.coupon_received_by = actorUserId;
    r.approval_status = "approved";
    r.approved_at = now;
    r.approved_by = actorUserId;

    db.songHistory.push({
      id: crypto.randomUUID(),
      event_id: r.event_id,
      song_request_id: r.id,
      from_approval_status: "pending",
      to_approval_status: "approved",
      from_playback_status: "not_queued",
      to_playback_status: "not_queued",
      actor_user_id: actorUserId,
      note: null,
      changed_at: now,
    });

    const maxPos = db.songRequests
      .filter((s) => s.event_id === r.event_id && s.playback_status === "in_queue")
      .reduce((max, s) => Math.max(max, s.queue_position ?? 0), 0);

    r.playback_status = "in_queue";
    r.queue_position = maxPos + 1;
    r.queued_at = now;
    r.updated_at = now;

    db.songHistory.push({
      id: crypto.randomUUID(),
      event_id: r.event_id,
      song_request_id: r.id,
      from_approval_status: "approved",
      to_approval_status: "approved",
      from_playback_status: "not_queued",
      to_playback_status: "in_queue",
      actor_user_id: actorUserId,
      note: null,
      changed_at: now,
    });

    addAudit(
      db,
      r.event_id,
      actorUserId,
      "song_request.approved_and_queued",
      "song_request",
      r.id,
      { coupons_required: r.coupons_required_snapshot }
    );
    writeDb(db);
    return r;
  }

  async rejectSongRequest(
    songRequestId: string,
    actorUserId: string,
    reason: string
  ): Promise<SongRequestRecord> {
    const db = readDb();
    const r = db.songRequests.find((x) => x.id === songRequestId);
    if (!r) throw new AppError("Song request not found", 404);
    const event = db.events.find((e) => e.id === r.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (
      !hasRole(db, r.event_id, actorUserId, [
        "super_admin",
        "verification_admin",
        "dj_operator",
      ])
    ) {
      throw new AppError("Insufficient permission to reject song requests", 403);
    }
    if (
      r.playback_status === "currently_playing" ||
      r.playback_status === "played"
    ) {
      throw new AppError(
        "A song that is playing or already played cannot be rejected",
        409
      );
    }

    const prevApproval = r.approval_status;
    const prevPlayback = r.playback_status;
    const now = new Date().toISOString();

    r.approval_status = "rejected";
    r.playback_status = "not_queued";
    r.queue_position = null;
    r.rejection_reason = reason.trim() || null;
    r.updated_at = now;

    db.songHistory.push({
      id: crypto.randomUUID(),
      event_id: r.event_id,
      song_request_id: r.id,
      from_approval_status: prevApproval,
      to_approval_status: "rejected",
      from_playback_status: prevPlayback,
      to_playback_status: "not_queued",
      actor_user_id: actorUserId,
      note: null,
      changed_at: now,
    });

    addAudit(db, r.event_id, actorUserId, "song.rejected", "song_request", r.id, {
      reason,
    });
    writeDb(db);
    return r;
  }

  async getDjQueue(eventId: string) {
    const db = readDb();
    const mapWithStudent = (r: SongRequestRecord): SongRequestWithStudent => {
      const st = db.students.find((s) => s.id === r.student_id);
      return {
        ...r,
        student_name: st?.full_name ?? "Student",
        student_class: st?.class_name ?? "",
        student_roll_number: st?.roll_number ?? "",
      };
    };

    const currentlyPlaying =
      db.songRequests.find(
        (r) =>
          r.event_id === eventId && r.playback_status === "currently_playing"
      ) ?? null;

    const queue = db.songRequests
      .filter((r) => r.event_id === eventId && r.playback_status === "in_queue")
      .sort((a, b) => (a.queue_position ?? 0) - (b.queue_position ?? 0))
      .map(mapWithStudent);

    const history = db.songRequests
      .filter(
        (r) =>
          r.event_id === eventId &&
          (r.playback_status === "played" ||
            r.playback_status === "skipped" ||
            r.approval_status === "rejected")
      )
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .slice(0, 40)
      .map(mapWithStudent);

    return {
      currentlyPlaying: currentlyPlaying ? mapWithStudent(currentlyPlaying) : null,
      queue,
      history,
    };
  }

  async reorderSongQueue(
    eventId: string,
    orderedSongRequestIds: string[],
    actorUserId: string
  ): Promise<void> {
    const db = readDb();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (event.status === "archived") throw new AppError("Event is archived", 403);
    if (!hasRole(db, eventId, actorUserId, ["super_admin", "dj_operator"])) {
      throw new AppError("Insufficient DJ permission", 403);
    }

    const inQueue = db.songRequests.filter(
      (r) => r.event_id === eventId && r.playback_status === "in_queue"
    );
    const uniqueInput = new Set(orderedSongRequestIds);
    if (
      orderedSongRequestIds.length !== inQueue.length ||
      uniqueInput.size !== inQueue.length
    ) {
      throw new AppError("Pass every queued song exactly once", 400);
    }

    const now = new Date().toISOString();
    orderedSongRequestIds.forEach((id, index) => {
      const req = inQueue.find((q) => q.id === id);
      if (!req) {
        throw new AppError("Queue contains an invalid song request", 400);
      }
      req.queue_position = (index + 1) * 1024;
      req.updated_at = now;
    });

    addAudit(db, eventId, actorUserId, "song_queue.reordered", "song_queue", null, {
      song_request_ids: orderedSongRequestIds,
    });
    writeDb(db);
  }

  async markSongCurrentlyPlaying(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord> {
    const db = readDb();
    const r = db.songRequests.find((x) => x.id === songRequestId);
    if (!r) throw new AppError("Song request not found", 404);
    const event = db.events.find((e) => e.id === r.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (!hasRole(db, r.event_id, actorUserId, ["super_admin", "dj_operator"])) {
      throw new AppError("Insufficient DJ permission", 403);
    }
    if (r.playback_status !== "in_queue") {
      throw new AppError("Song is not in the queue", 409);
    }
    const alreadyPlaying = db.songRequests.find(
      (x) =>
        x.event_id === r.event_id && x.playback_status === "currently_playing"
    );
    if (alreadyPlaying) {
      throw new AppError(
        "Mark or skip the currently playing song before starting the next track.",
        409
      );
    }

    const now = new Date().toISOString();
    r.playback_status = "currently_playing";
    r.queue_position = null;
    r.currently_playing_at = now;
    r.updated_at = now;

    db.songHistory.push({
      id: crypto.randomUUID(),
      event_id: r.event_id,
      song_request_id: r.id,
      from_approval_status: r.approval_status,
      to_approval_status: r.approval_status,
      from_playback_status: "in_queue",
      to_playback_status: "currently_playing",
      actor_user_id: actorUserId,
      note: null,
      changed_at: now,
    });

    addAudit(db, r.event_id, actorUserId, "song.started", "song_request", r.id);
    writeDb(db);
    return r;
  }

  async markSongPlayed(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord> {
    const db = readDb();
    const r = db.songRequests.find((x) => x.id === songRequestId);
    if (!r) throw new AppError("Song request not found", 404);
    const event = db.events.find((e) => e.id === r.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (!hasRole(db, r.event_id, actorUserId, ["super_admin", "dj_operator"])) {
      throw new AppError("Insufficient DJ permission", 403);
    }
    if (r.playback_status !== "currently_playing") {
      throw new AppError("Song is not currently playing", 409);
    }

    const now = new Date().toISOString();
    r.playback_status = "played";
    r.played_at = now;
    r.updated_at = now;

    db.songHistory.push({
      id: crypto.randomUUID(),
      event_id: r.event_id,
      song_request_id: r.id,
      from_approval_status: r.approval_status,
      to_approval_status: r.approval_status,
      from_playback_status: "currently_playing",
      to_playback_status: "played",
      actor_user_id: actorUserId,
      note: null,
      changed_at: now,
    });

    addAudit(db, r.event_id, actorUserId, "song.played", "song_request", r.id);
    writeDb(db);
    return r;
  }

  async skipSongRequest(
    songRequestId: string,
    actorUserId: string,
    reason?: string
  ): Promise<SongRequestRecord> {
    const db = readDb();
    const r = db.songRequests.find((x) => x.id === songRequestId);
    if (!r) throw new AppError("Song request not found", 404);
    const event = db.events.find((e) => e.id === r.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (!hasRole(db, r.event_id, actorUserId, ["super_admin", "dj_operator"])) {
      throw new AppError("Insufficient DJ permission", 403);
    }
    if (
      r.playback_status !== "in_queue" &&
      r.playback_status !== "currently_playing"
    ) {
      throw new AppError("Only queued or currently playing songs can be skipped", 409);
    }

    const prev = r.playback_status;
    const now = new Date().toISOString();
    r.playback_status = "skipped";
    r.queue_position = null;
    if (reason?.trim()) r.rejection_reason = reason.trim();
    r.updated_at = now;

    db.songHistory.push({
      id: crypto.randomUUID(),
      event_id: r.event_id,
      song_request_id: r.id,
      from_approval_status: r.approval_status,
      to_approval_status: r.approval_status,
      from_playback_status: prev,
      to_playback_status: "skipped",
      actor_user_id: actorUserId,
      note: null,
      changed_at: now,
    });

    addAudit(db, r.event_id, actorUserId, "song.skipped", "song_request", r.id, {
      reason: reason ?? null,
    });
    writeDb(db);
    return r;
  }

  async requestSelfieAuthorization(
    eventId: string,
    studentId: string
  ): Promise<SelfieAuthorizationRecord> {
    const db = readDb();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (!isEventActivityOpen(event, "selfie")) {
      throw new AppError("Selfie contest submissions are currently closed", 403);
    }
    assertStudentNotRejected(db, eventId, studentId);
    const existingSelfie = db.selfies.find(
      (sf) => sf.event_id === eventId && sf.student_id === studentId
    );
    if (existingSelfie) {
      throw new AppError("You have already submitted your one selfie for this event", 409);
    }

    const existingAuth = db.selfieAuthorizations.find(
      (a) => a.event_id === eventId && a.student_id === studentId
    );
    if (existingAuth) {
      if (existingAuth.status === "rejected" || existingAuth.status === "expired") {
        existingAuth.status = "requested";
        existingAuth.rejected_at = null;
        existingAuth.rejection_reason = null;
        existingAuth.coupons_required_snapshot = event.selfie_coupon_cost;
        existingAuth.updated_at = new Date().toISOString();
        writeDb(db);
      }
      return existingAuth;
    }

    const now = new Date().toISOString();
    const record: SelfieAuthorizationRecord = {
      id: crypto.randomUUID(),
      event_id: eventId,
      student_id: studentId,
      coupons_required_snapshot: event.selfie_coupon_cost,
      status: "requested",
      coupon_received_at: null,
      coupon_received_by: null,
      approved_at: null,
      approved_by: null,
      capture_token_hash: null,
      capture_token_expires_at: null,
      consumed_at: null,
      rejected_at: null,
      rejection_reason: null,
      created_at: now,
      updated_at: now,
    };
    db.selfieAuthorizations.push(record);
    writeDb(db);
    return record;
  }

  async listSelfieAuthorizationsForAdmin(
    eventId: string
  ): Promise<SelfieAuthWithStudent[]> {
    const db = readDb();
    return db.selfieAuthorizations
      .filter((a) => a.event_id === eventId)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .map((a) => {
        const st = db.students.find((s) => s.id === a.student_id);
        return {
          ...a,
          student_name: st?.full_name ?? "Student",
          student_class: st?.class_name ?? "",
          student_roll_number: st?.roll_number ?? "",
          student_department: st?.department ?? "",
        };
      });
  }

  async approveSelfieAuthorization(
    authorizationId: string,
    actorUserId: string
  ): Promise<{ authorization: SelfieAuthorizationRecord; expiresAt: Date }> {
    const db = readDb();
    const auth = db.selfieAuthorizations.find((a) => a.id === authorizationId);
    if (!auth) throw new AppError("Selfie authorization not found", 404);
    const event = db.events.find((e) => e.id === auth.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (
      !hasRole(db, auth.event_id, actorUserId, [
        "super_admin",
        "verification_admin",
      ])
    ) {
      throw new AppError("Insufficient permission to approve selfie capture", 403);
    }
    if (
      auth.status !== "requested" &&
      auth.status !== "expired" &&
      auth.status !== "ready_for_capture"
    ) {
      throw new AppError("Selfie authorization cannot be approved in its current state", 409);
    }
    if (
      auth.status === "ready_for_capture" &&
      auth.capture_token_expires_at &&
      new Date(auth.capture_token_expires_at).getTime() > Date.now()
    ) {
      throw new AppError("The current capture ticket has not expired yet", 409);
    }

    const st = db.students.find(
      (s) => s.event_id === auth.event_id && s.id === auth.student_id
    );
    if (!st) {
      throw new AppError("Student record not found", 404);
    }
    if (st.verification_status === "rejected") {
      throw new AppError("Student registration has been rejected", 409);
    }

    const rawToken = generateOpaqueToken(24);
    const ttlSeconds = 15 * 60;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const now = new Date().toISOString();

    autoVerifyPendingStudent(db, st, actorUserId, now);

    auth.status = "ready_for_capture";
    auth.coupon_received_at = auth.coupon_received_at ?? now;
    auth.coupon_received_by = auth.coupon_received_by ?? actorUserId;
    auth.approved_at = now;
    auth.approved_by = actorUserId;
    auth.capture_token_hash = sha256Hex(rawToken);
    auth.capture_token_expires_at = expiresAt.toISOString();
    auth.consumed_at = null;
    auth.rejected_at = null;
    auth.rejection_reason = null;
    auth.updated_at = now;

    db.relayTickets = db.relayTickets ?? {};
    db.relayTickets[auth.id] = {
      encrypted: encryptString(rawToken),
      expiresAt: expiresAt.getTime(),
    };
    await storeRelayCaptureTicket(auth.id, rawToken, ttlSeconds);

    addAudit(
      db,
      auth.event_id,
      actorUserId,
      "selfie_capture.authorized",
      "selfie_authorization",
      auth.id,
      {
        coupons_required: auth.coupons_required_snapshot,
        token_expires_at: expiresAt.toISOString(),
      }
    );
    writeDb(db);
    return { authorization: auth, expiresAt };
  }

  async rejectSelfieAuthorization(
    authorizationId: string,
    actorUserId: string,
    reason: string
  ): Promise<SelfieAuthorizationRecord> {
    const db = readDb();
    const auth = db.selfieAuthorizations.find((a) => a.id === authorizationId);
    if (!auth) throw new AppError("Selfie authorization not found", 404);
    const event = db.events.find((e) => e.id === auth.event_id);
    if (event?.status === "archived") throw new AppError("Event is archived", 403);
    if (
      !hasRole(db, auth.event_id, actorUserId, [
        "super_admin",
        "verification_admin",
      ])
    ) {
      throw new AppError("Insufficient permission", 403);
    }
    if (auth.status === "consumed") {
      throw new AppError("Selfie has already been submitted", 409);
    }

    const now = new Date().toISOString();
    auth.status = "rejected";
    auth.capture_token_hash = null;
    auth.capture_token_expires_at = null;
    auth.rejected_at = now;
    auth.rejection_reason = reason.trim();
    auth.updated_at = now;
    if (db.relayTickets) {
      delete db.relayTickets[auth.id];
    }
    await clearRelayCaptureTicket(auth.id);

    addAudit(
      db,
      auth.event_id,
      actorUserId,
      "selfie_capture.rejected",
      "selfie_authorization",
      auth.id,
      { reason }
    );
    writeDb(db);
    return auth;
  }

  async submitSelfieCapture(params: {
    eventId: string;
    studentId: string;
    authorizationId: string;
    captureToken: string;
    buffer: Buffer;
    mimeType: "image/jpeg" | "image/png" | "image/webp";
    sizeBytes: number;
  }): Promise<SelfieRecord> {
    const db = readDb();
    const event = db.events.find((e) => e.id === params.eventId);
    if (!event || !isEventActivityOpen(event, "selfie")) {
      throw new AppError("Selfie submissions are currently closed", 403);
    }
    const auth = db.selfieAuthorizations.find(
      (a) =>
        a.id === params.authorizationId &&
        a.event_id === params.eventId &&
        a.student_id === params.studentId
    );
    if (!auth || auth.status !== "ready_for_capture") {
      throw new AppError("Camera capture is not authorized", 403);
    }
    if (auth.capture_token_hash !== sha256Hex(params.captureToken)) {
      throw new AppError("Invalid capture ticket", 403);
    }
    if (
      !auth.capture_token_expires_at ||
      new Date(auth.capture_token_expires_at).getTime() <= Date.now()
    ) {
      throw new AppError("Capture ticket has expired. Ask the desk to re-authorize.", 403);
    }
    if (
      db.selfies.some(
        (s) => s.event_id === params.eventId && s.student_id === params.studentId
      )
    ) {
      throw new AppError("One selfie has already been submitted", 409);
    }

    const ext =
      params.mimeType === "image/png"
        ? "png"
        : params.mimeType === "image/webp"
        ? "webp"
        : "jpg";
    const storagePath = `${params.eventId}/${params.studentId}/${crypto.randomUUID()}.${ext}`;
    const fullPath = path.join(UPLOADS_DIR, storagePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, params.buffer);

    const now = new Date().toISOString();
    const selfie: SelfieRecord = {
      id: crypto.randomUUID(),
      event_id: params.eventId,
      student_id: params.studentId,
      storage_path: storagePath,
      image_mime_type: params.mimeType,
      image_size_bytes: params.sizeBytes,
      status: "published",
      submitted_at: now,
      removed_at: null,
      removed_by: null,
      removal_reason: null,
      created_at: now,
    };
    db.selfies.push(selfie);

    auth.status = "consumed";
    auth.capture_token_hash = null;
    auth.capture_token_expires_at = null;
    auth.consumed_at = now;
    auth.updated_at = now;

    if (db.relayTickets) {
      delete db.relayTickets[auth.id];
    }
    await clearRelayCaptureTicket(auth.id);
    addAudit(db, params.eventId, null, "selfie.submitted", "selfie", selfie.id, {
      student_id: params.studentId,
    });
    writeDb(db);
    return selfie;
  }

  async listGallery(
    eventId: string,
    page: number,
    pageSize: number
  ): Promise<{ items: PublicGalleryItem[]; total: number }> {
    const db = readDb();
    const leaderboard = computeLeaderboard(db, eventId);
    const voteMap = new Map(leaderboard.map((l) => [l.selfie_id, l.vote_count]));

    const published = db.selfies
      .filter((s) => s.event_id === eventId && s.status === "published")
      .sort(
        (a, b) =>
          new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
      );

    const total = published.length;
    const start = (page - 1) * pageSize;
    const slice = published.slice(start, start + pageSize);

    const items: PublicGalleryItem[] = slice.map((sf) => {
      const st = db.students.find((s) => s.id === sf.student_id);
      return {
        selfie_id: sf.id,
        event_id: sf.event_id,
        contestant_name: st?.full_name ?? "Contestant",
        class_name: st?.class_name ?? "",
        submitted_at: sf.submitted_at,
        image_url: signedDevUrl(sf.storage_path),
        vote_count: voteMap.get(sf.id) ?? 0,
      };
    });

    return { items, total };
  }

  async listLeaderboard(eventId: string): Promise<LeaderboardEntry[]> {
    const db = readDb();
    return computeLeaderboard(db, eventId);
  }

  async getWinners(eventId: string): Promise<WinnerEntry[]> {
    const db = readDb();
    return db.winners
      .filter((w) => w.event_id === eventId)
      .sort((a, b) => a.place - b.place)
      .map((w) => {
        const sf = db.selfies.find((s) => s.id === w.selfie_id);
        const st = sf ? db.students.find((s) => s.id === sf.student_id) : null;
        return {
          event_id: w.event_id,
          place: w.place,
          selfie_id: w.selfie_id,
          vote_count_snapshot: w.vote_count_snapshot,
          finalized_at: w.finalized_at,
          contestant_name: st?.full_name ?? "Winner",
          class_name: st?.class_name ?? "",
          image_url: sf ? signedDevUrl(sf.storage_path) : "",
        };
      });
  }

  async getVoterStatus(
    eventId: string,
    authUserId: string
  ): Promise<{ votedSelfieId: string | null; displayName: string | null }> {
    const db = readDb();
    const voter = db.voters.find(
      (v) => v.event_id === eventId && v.auth_user_id === authUserId
    );
    if (!voter) return { votedSelfieId: null, displayName: null };
    const activeVote = db.votes.find(
      (v) =>
        v.event_id === eventId &&
        v.voter_id === voter.id &&
        v.status === "cast"
    );
    return {
      votedSelfieId: activeVote?.selfie_id ?? null,
      displayName: voter.display_name,
    };
  }

  async castVote(params: {
    eventId: string;
    authUserId: string;
    phoneE164: string;
    displayName: string;
    selfieId: string;
  }): Promise<{ id: string; selfie_id: string; cast_at: string }> {
    const db = readDb();
    const event = db.events.find((e) => e.id === params.eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (!isEventActivityOpen(event, "voting")) {
      throw new AppError("Voting is currently closed", 403);
    }
    const selfie = db.selfies.find(
      (s) =>
        s.event_id === params.eventId &&
        s.id === params.selfieId &&
        s.status === "published"
    );
    if (!selfie) {
      throw new AppError("This selfie is not eligible for voting", 404);
    }

    const now = new Date().toISOString();
    let voter = db.voters.find(
      (v) =>
        v.event_id === params.eventId && v.phone_e164 === params.phoneE164
    );
    if (voter) {
      if (voter.auth_user_id !== params.authUserId) {
        throw new AppError(
          "This phone number is already associated with another voting identity",
          409
        );
      }
      voter.display_name = params.displayName;
      voter.verified_at = now;
    } else {
      voter = {
        id: crypto.randomUUID(),
        event_id: params.eventId,
        auth_user_id: params.authUserId,
        phone_e164: params.phoneE164,
        display_name: params.displayName,
        verified_at: now,
      };
      db.voters.push(voter);
    }

    const existingVote = db.votes.find(
      (v) =>
        v.event_id === params.eventId &&
        v.voter_id === voter.id &&
        v.status === "cast"
    );
    if (existingVote) {
      throw new AppError(
        "You have already cast your one vote for this event",
        409
      );
    }

    const vote: MockVote = {
      id: crypto.randomUUID(),
      event_id: params.eventId,
      voter_id: voter.id,
      selfie_id: params.selfieId,
      status: "cast",
      cast_at: now,
      voided_at: null,
      voided_by: null,
      void_reason: null,
    };
    db.votes.push(vote);
    addAudit(db, params.eventId, null, "vote.cast", "vote", vote.id, {
      selfie_id: params.selfieId,
    });
    writeDb(db);
    return { id: vote.id, selfie_id: vote.selfie_id, cast_at: vote.cast_at };
  }

  async listSelfiesForModeration(
    eventId: string
  ): Promise<ModerationSelfieItem[]> {
    const db = readDb();
    const counts = new Map<string, number>();
    for (const v of db.votes) {
      if (v.event_id === eventId && v.status === "cast") {
        counts.set(v.selfie_id, (counts.get(v.selfie_id) ?? 0) + 1);
      }
    }

    return db.selfies
      .filter((s) => s.event_id === eventId)
      .sort(
        (a, b) =>
          new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
      )
      .map((sf) => {
        const st = db.students.find((s) => s.id === sf.student_id);
        return {
          id: sf.id,
          event_id: sf.event_id,
          student_id: sf.student_id,
          contestant_name: st?.full_name ?? "Student",
          class_name: st?.class_name ?? "",
          roll_number: st?.roll_number ?? "",
          status: sf.status,
          submitted_at: sf.submitted_at,
          removed_at: sf.removed_at,
          removal_reason: sf.removal_reason,
          vote_count: counts.get(sf.id) ?? 0,
          image_url: signedDevUrl(sf.storage_path),
        };
      });
  }

  async moderateRemoveSelfie(
    selfieId: string,
    actorUserId: string,
    reason: string
  ): Promise<SelfieRecord> {
    const db = readDb();
    const sf = db.selfies.find((s) => s.id === selfieId);
    if (!sf) throw new AppError("Selfie not found", 404);
    if (!hasRole(db, sf.event_id, actorUserId, ["super_admin", "moderator"])) {
      throw new AppError("Insufficient moderation permission", 403);
    }
    if (sf.status === "removed") return sf;

    const now = new Date().toISOString();
    sf.status = "removed";
    sf.removed_at = now;
    sf.removed_by = actorUserId;
    sf.removal_reason = reason.trim() || "Removed by moderator";

    for (const v of db.votes) {
      if (
        v.event_id === sf.event_id &&
        v.selfie_id === sf.id &&
        v.status === "cast"
      ) {
        v.status = "voided";
        v.voided_at = now;
        v.voided_by = actorUserId;
        v.void_reason = sf.removal_reason;
      }
    }

    const hadWinners = db.winners.some((w) => w.event_id === sf.event_id);
    db.winners = db.winners.filter((w) => w.event_id !== sf.event_id);

    addAudit(db, sf.event_id, actorUserId, "selfie.removed", "selfie", sf.id, {
      reason,
      winner_snapshot_invalidated: hadWinners,
    });
    writeDb(db);
    return sf;
  }

  async updateEventSettings(
    eventId: string,
    actorUserId: string,
    input: UpdateEventSettingsInput
  ): Promise<EventRecord> {
    const db = readDb();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (!hasRole(db, eventId, actorUserId, ["super_admin"])) {
      throw new AppError("Only Super Admin can change event settings", 403);
    }

    if (input.name !== undefined) event.name = input.name;
    if (input.collegeName !== undefined) event.college_name = input.collegeName;
    if (input.contestTitle !== undefined) event.contest_title = input.contestTitle;
    if (input.timezone !== undefined) event.timezone = input.timezone;
    if (input.status !== undefined) event.status = input.status;
    if (input.songControlMode !== undefined)
      event.song_control_mode = input.songControlMode;
    if (input.songManualOpen !== undefined)
      event.song_manual_open = input.songManualOpen;
    if (input.songOpensAt !== undefined) event.song_opens_at = input.songOpensAt;
    if (input.songClosesAt !== undefined) event.song_closes_at = input.songClosesAt;
    if (input.selfieControlMode !== undefined)
      event.selfie_control_mode = input.selfieControlMode;
    if (input.selfieManualOpen !== undefined)
      event.selfie_manual_open = input.selfieManualOpen;
    if (input.selfieOpensAt !== undefined)
      event.selfie_opens_at = input.selfieOpensAt;
    if (input.selfieClosesAt !== undefined)
      event.selfie_closes_at = input.selfieClosesAt;
    if (input.votingControlMode !== undefined)
      event.voting_control_mode = input.votingControlMode;
    if (input.votingManualOpen !== undefined)
      event.voting_manual_open = input.votingManualOpen;
    if (input.votingOpensAt !== undefined)
      event.voting_opens_at = input.votingOpensAt;
    if (input.votingClosesAt !== undefined)
      event.voting_closes_at = input.votingClosesAt;
    if (input.songCouponCost !== undefined)
      event.song_coupon_cost = input.songCouponCost;
    if (input.selfieCouponCost !== undefined)
      event.selfie_coupon_cost = input.selfieCouponCost;

    event.updated_at = new Date().toISOString();
    addAudit(
      db,
      eventId,
      actorUserId,
      input.status === "archived" ? "event.archived" : "event.settings_updated",
      "event",
      eventId,
      input as Record<string, unknown>
    );
    writeDb(db);
    return event;
  }

  async finalizeEventWinners(
    eventId: string,
    actorUserId: string
  ): Promise<number> {
    const db = readDb();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (event.status === "draft") {
      throw new AppError("Activate the event before finalizing winners", 409);
    }
    if (!hasRole(db, eventId, actorUserId, ["super_admin"])) {
      throw new AppError("Only a super admin can finalize winners", 403);
    }
    if (event.status !== "archived") {
      if (event.voting_control_mode === "manual" && event.voting_manual_open) {
        throw new AppError("Close voting before finalizing winners", 409);
      }
      if (
        event.voting_control_mode === "scheduled" &&
        event.voting_closes_at &&
        new Date() < new Date(event.voting_closes_at)
      ) {
        throw new AppError("Wait until the scheduled voting window closes", 409);
      }
    }
    if (db.winners.some((w) => w.event_id === eventId)) {
      throw new AppError("Winners have already been finalized", 409);
    }

    const top5 = computeLeaderboard(db, eventId).slice(0, 5);
    const now = new Date().toISOString();
    top5.forEach((entry, idx) => {
      db.winners.push({
        event_id: eventId,
        place: idx + 1,
        selfie_id: entry.selfie_id,
        vote_count_snapshot: entry.vote_count,
        finalized_by: actorUserId,
        finalized_at: now,
      });
    });

    addAudit(
      db,
      eventId,
      actorUserId,
      "event.winners_finalized",
      "event_winners",
      null,
      { winner_count: top5.length }
    );
    writeDb(db);
    return top5.length;
  }

  async listAuditLogs(eventId: string, limit = 80): Promise<AuditLogRecord[]> {
    const db = readDb();
    return db.auditLogs
      .filter((l) => l.event_id === eventId)
      .slice(0, limit);
  }

  async getAdminOverviewStats(eventId: string): Promise<AdminOverviewStats> {
    const db = readDb();
    const students = db.students.filter((s) => s.event_id === eventId);
    const songs = db.songRequests.filter((s) => s.event_id === eventId);
    const auths = db.selfieAuthorizations.filter((a) => a.event_id === eventId);
    const selfies = db.selfies.filter((s) => s.event_id === eventId);
    const votes = db.votes.filter(
      (v) => v.event_id === eventId && v.status === "cast"
    );

    return {
      studentsPending: students.filter((s) => s.verification_status === "pending")
        .length,
      studentsVerified: students.filter((s) => s.verification_status === "verified")
        .length,
      studentsRejected: students.filter((s) => s.verification_status === "rejected")
        .length,
      songsPending: songs.filter((s) => s.approval_status === "pending").length,
      songsInQueue: songs.filter((s) => s.playback_status === "in_queue").length,
      songsPlayingOrPlayed: songs.filter(
        (s) =>
          s.playback_status === "currently_playing" ||
          s.playback_status === "played"
      ).length,
      selfiesPendingAuth: auths.filter((a) => a.status === "requested").length,
      selfiesPublished: selfies.filter((s) => s.status === "published").length,
      selfiesRemoved: selfies.filter((s) => s.status === "removed").length,
      totalVotesCast: votes.length,
    };
  }

  async getAdminContextForUser(
    eventId: string,
    userId: string,
    email: string
  ): Promise<AdminUserContext | null> {
    const db = readDb();
    const roles = db.roles
      .filter((r) => r.event_id === eventId && r.user_id === userId)
      .map((r) => r.role);
    if (roles.length === 0) return null;
    const user = db.adminUsers.find((u) => u.id === userId);
    return {
      userId,
      email: user?.email ?? email,
      displayName: user?.display_name ?? email,
      roles,
    };
  }

  async listEventRoles(eventId: string): Promise<EventRoleAssignment[]> {
    const db = readDb();
    return db.roles
      .filter((r) => r.event_id === eventId)
      .map((r) => {
        const u = db.adminUsers.find((user) => user.id === r.user_id);
        return {
          id: r.id,
          event_id: r.event_id,
          user_id: r.user_id,
          display_name: u?.display_name ?? "Admin User",
          email: u?.email ?? "unknown",
          role: r.role,
          created_at: r.created_at,
        };
      });
  }

  async assignEventRole(
    eventId: string,
    actorUserId: string,
    input: { email: string; displayName: string; role: AppRole }
  ): Promise<EventRoleAssignment> {
    const db = readDb();
    if (!hasRole(db, eventId, actorUserId, ["super_admin"])) {
      throw new AppError("Only Super Admin can assign roles", 403);
    }
    const emailLower = input.email.trim().toLowerCase();
    let user = db.adminUsers.find((u) => u.email.toLowerCase() === emailLower);
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        email: emailLower,
        password: "changeme123",
        display_name: input.displayName.trim(),
      };
      db.adminUsers.push(user);
    }

    const exists = db.roles.find(
      (r) =>
        r.event_id === eventId &&
        r.user_id === user.id &&
        r.role === input.role
    );
    if (exists) {
      throw new AppError("This user already holds that role", 409);
    }

    const row: MockRole = {
      id: crypto.randomUUID(),
      event_id: eventId,
      user_id: user.id,
      role: input.role,
      created_at: new Date().toISOString(),
    };
    db.roles.push(row);
    addAudit(db, eventId, actorUserId, "role.assigned", "event_admin_role", row.id, {
      email: user.email,
      role: input.role,
    });
    writeDb(db);
    return {
      id: row.id,
      event_id: eventId,
      user_id: user.id,
      display_name: user.display_name,
      email: user.email,
      role: row.role,
      created_at: row.created_at,
    };
  }

  async removeEventRole(
    eventId: string,
    roleId: string,
    actorUserId: string
  ): Promise<void> {
    const db = readDb();
    if (!hasRole(db, eventId, actorUserId, ["super_admin"])) {
      throw new AppError("Only Super Admin can remove roles", 403);
    }
    db.roles = db.roles.filter((r) => !(r.event_id === eventId && r.id === roleId));
    addAudit(db, eventId, actorUserId, "role.removed", "event_admin_role", roleId);
    writeDb(db);
  }

  async devAdminSignIn(email: string, password: string) {
    const db = readDb();
    const user = db.adminUsers.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!user || user.password !== password) {
      throw new AppError("Invalid email or password", 401);
    }
    return { userId: user.id, email: user.email };
  }

  async devSendVoterOtp(phoneE164: string) {
    void phoneE164;
    return { devCode: "123456" };
  }

  async devVerifyVoterOtp(
    phoneE164: string,
    token: string,
    displayName: string
  ): Promise<VoterSessionContext> {
    if (token !== "123456") {
      throw new AppError("Invalid OTP code (dev mode code is 123456)", 401);
    }
    const authUserId = crypto
      .createHash("sha256")
      .update(`dev-voter:${phoneE164}`)
      .digest("hex")
      .slice(0, 32)
      .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-4$3-8$4-$5");

    return {
      authUserId,
      phoneE164,
      displayName,
      votedSelfieId: null,
    };
  }
}
