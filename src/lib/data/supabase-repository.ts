import crypto from "crypto";
import { getEnv } from "@/lib/env";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { createServiceRoleClient } from "@/lib/supabase/server";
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
  WinnerEntry,
} from "@/lib/types";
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

interface PgError {
  code?: string;
  message?: string;
  details?: string;
}

function throwMappedError(error: PgError, fallbackMessage: string): never {
  const code = error.code;
  const msg = error.message || fallbackMessage;
  if (code === "42501") throw new AppError(msg, 403, code);
  if (code === "23505") throw new AppError(msg, 409, code);
  if (code === "22023" || code === "23514") throw new AppError(msg, 400, code);
  throw new AppError(msg, 400, code);
}

export class SupabaseFestRepository implements FestRepository {
  private db() {
    return createServiceRoleClient();
  }

  private async signPaths(paths: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const unique = Array.from(new Set(paths.filter(Boolean)));
    if (unique.length === 0) return map;

    const bucket = getEnv().selfiesBucket;
    const { data, error } = await this.db()
      .storage.from(bucket)
      .createSignedUrls(unique, 300);

    if (!error && data) {
      for (const item of data) {
        if (item.path && item.signedUrl) {
          map.set(item.path, item.signedUrl);
        }
      }
    }
    return map;
  }

  async getEventBySlug(slug: string): Promise<EventRecord | null> {
    const { data, error } = await this.db()
      .from("events")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throwMappedError(error, "Failed to load event");
    return (data as EventRecord | null) ?? null;
  }

  async getEventById(eventId: string): Promise<EventRecord | null> {
    const { data, error } = await this.db()
      .from("events")
      .select("*")
      .eq("id", eventId)
      .maybeSingle();
    if (error) throwMappedError(error, "Failed to load event");
    return (data as EventRecord | null) ?? null;
  }

  async getPublicEventState(slug: string): Promise<PublicEventState | null> {
    const event = await this.getEventBySlug(slug);
    if (!event) return null;

    const client = this.db();
    const [{ data: currentSong }, { count: winnersCount }] = await Promise.all([
      client
        .from("song_requests")
        .select(
          "id, song_title, artist, dedication, currently_playing_at, updated_at, students(full_name)"
        )
        .eq("event_id", event.id)
        .eq("playback_status", "currently_playing")
        .maybeSingle(),
      client
        .from("event_winners")
        .select("*", { count: "exact", head: true })
        .eq("event_id", event.id),
    ]);

    const requesterRow = currentSong?.students as
      | { full_name?: string }
      | Array<{ full_name?: string }>
      | null
      | undefined;
    const requesterName = Array.isArray(requesterRow)
      ? requesterRow[0]?.full_name
      : requesterRow?.full_name;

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
            id: currentSong.id as string,
            song_title: currentSong.song_title as string,
            artist: (currentSong.artist as string | null) ?? null,
            dedication: (currentSong.dedication as string | null) ?? null,
            requester_name: requesterName ?? "Student",
            currently_playing_at:
              (currentSong.currently_playing_at as string | null) ??
              (currentSong.updated_at as string),
          }
        : null,
      winners_finalized: (winnersCount ?? 0) > 0,
    };
  }

  async registerStudent(
    eventId: string,
    input: RegisterStudentInput
  ): Promise<{ student: StudentRecord; rawToken: string; expiresAt: Date }> {
    const event = await this.getEventById(eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (event.status !== "live") {
      throw new AppError(
        "Student registration is only open while the event is live.",
        403
      );
    }

    const client = this.db();
    const { data: student, error: studentError } = await client
      .from("students")
      .insert({
        event_id: eventId,
        full_name: input.fullName.trim(),
        roll_number: input.rollNumber.trim(),
        college_name: input.collegeName.trim(),
        department: input.department.trim(),
        class_name: input.className.trim(),
        phone_e164: input.phone,
      })
      .select("*")
      .single();

    if (studentError) {
      if (studentError.code === "23505") {
        throw new AppError(
          "Registration could not be completed. If you already registered, ask an admin at the verification desk for a recovery link.",
          409
        );
      }
      throwMappedError(studentError, "Could not register student");
    }

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const { error: sessionError } = await client.from("student_sessions").insert({
      event_id: eventId,
      student_id: (student as StudentRecord).id,
      token_hash: sha256Hex(rawToken),
      expires_at: expiresAt.toISOString(),
      last_seen_at: new Date().toISOString(),
    });

    if (sessionError) {
      throwMappedError(sessionError, "Could not create student session");
    }

    await client.from("audit_logs").insert({
      event_id: eventId,
      action: "student.registered",
      entity_type: "student",
      entity_id: (student as StudentRecord).id,
      details: { class_name: input.className.trim() },
    });

    return { student: student as StudentRecord, rawToken, expiresAt };
  }

  async getStudentBySessionToken(
    rawToken: string
  ): Promise<StudentSessionDetails | null> {
    const client = this.db();
    const hash = sha256Hex(rawToken);
    const nowIso = new Date().toISOString();

    const { data: session, error } = await client
      .from("student_sessions")
      .select("id, event_id, student_id, expires_at")
      .eq("token_hash", hash)
      .is("revoked_at", null)
      .gt("expires_at", nowIso)
      .maybeSingle();

    if (error || !session) return null;

    await client
      .from("student_sessions")
      .update({ last_seen_at: nowIso })
      .eq("id", session.id);

    const [{ data: student }, { data: event }, { data: auth }, { data: selfie }] =
      await Promise.all([
        client
          .from("students")
          .select("*")
          .eq("id", session.student_id)
          .single(),
        client.from("events").select("*").eq("id", session.event_id).single(),
        client
          .from("selfie_authorizations")
          .select("*")
          .eq("event_id", session.event_id)
          .eq("student_id", session.student_id)
          .maybeSingle(),
        client
          .from("selfies")
          .select("*")
          .eq("event_id", session.event_id)
          .eq("student_id", session.student_id)
          .maybeSingle(),
      ]);

    if (!student || !event) return null;

    const authRecord = (auth as SelfieAuthorizationRecord | null) ?? null;
    let captureTicket: string | null = null;
    if (
      authRecord &&
      authRecord.status === "ready_for_capture" &&
      authRecord.capture_token_expires_at &&
      new Date(authRecord.capture_token_expires_at).getTime() > Date.now()
    ) {
      captureTicket = await readRelayCaptureTicket(authRecord.id);
    }

    return {
      student: student as StudentRecord,
      event: event as EventRecord,
      selfieAuthorization: authRecord,
      captureTicket,
      selfie: (selfie as SelfieRecord | null) ?? null,
    };
  }

  async issueStudentRecoverySession(
    eventId: string,
    studentId: string,
    actorUserId: string
  ): Promise<{ rawToken: string; expiresAt: Date }> {
    const client = this.db();
    const { data: role } = await client
      .from("event_admin_roles")
      .select("role")
      .eq("event_id", eventId)
      .eq("user_id", actorUserId)
      .in("role", ["super_admin", "verification_admin"])
      .limit(1)
      .maybeSingle();
    if (!role) throw new AppError("Insufficient permission", 403);

    const event = await this.getEventById(eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (event.status === "archived") throw new AppError("Event is archived", 403);

    const { data: student } = await client
      .from("students")
      .select("id")
      .eq("event_id", eventId)
      .eq("id", studentId)
      .maybeSingle();
    if (!student) throw new AppError("Student not found", 404);

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const { error } = await client.from("student_sessions").insert({
      event_id: eventId,
      student_id: studentId,
      token_hash: sha256Hex(rawToken),
      expires_at: expiresAt.toISOString(),
    });
    if (error) throwMappedError(error, "Could not create recovery session");

    await client.from("audit_logs").insert({
      event_id: eventId,
      actor_user_id: actorUserId,
      action: "student_session.recovery_issued",
      entity_type: "student",
      entity_id: studentId,
    });

    return { rawToken, expiresAt };
  }

  async listStudentsForAdmin(
    eventId: string,
    status?: string,
    query?: string
  ): Promise<StudentRecord[]> {
    let q = this.db()
      .from("students")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false });

    if (status && status !== "all") {
      q = q.eq("verification_status", status);
    }
    if (query?.trim()) {
      const term = query.trim();
      q = q.or(
        `full_name.ilike.%${term}%,roll_number.ilike.%${term}%,class_name.ilike.%${term}%,phone_e164.ilike.%${term}%`
      );
    }
    const { data, error } = await q;
    if (error) throwMappedError(error, "Failed to list students");
    return (data as StudentRecord[]) ?? [];
  }

  async verifyStudentIdentity(
    studentId: string,
    actorUserId: string,
    approve: boolean,
    rejectionReason?: string
  ): Promise<StudentRecord> {
    const { data, error } = await this.db().rpc("verify_student_identity", {
      p_student_id: studentId,
      p_actor_user_id: actorUserId,
      p_approve: approve,
      p_rejection_reason: rejectionReason ?? null,
    });
    if (error) throwMappedError(error, "Verification failed");
    return data as StudentRecord;
  }

  async createSongRequest(
    eventId: string,
    studentId: string,
    input: { songTitle: string; artist?: string; dedication?: string }
  ): Promise<SongRequestRecord> {
    const event = await this.getEventById(eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (!isEventActivityOpen(event, "song")) {
      throw new AppError("Song requests are currently closed", 403);
    }

    const client = this.db();
    const { data: student } = await client
      .from("students")
      .select("verification_status")
      .eq("event_id", eventId)
      .eq("id", studentId)
      .maybeSingle();

    if (!student) {
      throw new AppError("Student record not found", 404);
    }
    if (student.verification_status === "rejected") {
      throw new AppError(
        "Your registration was rejected by the verification desk.",
        403
      );
    }

    const { data, error } = await client
      .from("song_requests")
      .insert({
        event_id: eventId,
        student_id: studentId,
        song_title: input.songTitle.trim(),
        artist: input.artist?.trim() || null,
        dedication: input.dedication?.trim() || null,
        coupons_required_snapshot: event.song_coupon_cost,
      })
      .select("*")
      .single();

    if (error) throwMappedError(error, "Failed to submit song request");
    return data as SongRequestRecord;
  }

  async listStudentSongRequests(
    eventId: string,
    studentId: string
  ): Promise<StudentSongWithHistory[]> {
    const client = this.db();
    const { data: songs, error } = await client
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .eq("student_id", studentId)
      .order("submitted_at", { ascending: false });

    if (error) throwMappedError(error, "Failed to fetch song requests");
    const list = (songs as SongRequestRecord[]) ?? [];
    if (list.length === 0) return [];

    const ids = list.map((s) => s.id);
    const { data: historyRows } = await client
      .from("song_request_status_history")
      .select("*")
      .eq("event_id", eventId)
      .in("song_request_id", ids)
      .order("changed_at", { ascending: true });

    const history = (historyRows as SongStatusHistoryRecord[]) ?? [];
    return list.map((s) => ({
      ...s,
      history: history.filter((h) => h.song_request_id === s.id),
    }));
  }

  async listSongRequestsForAdmin(
    eventId: string,
    approvalStatus?: string
  ): Promise<SongRequestWithStudent[]> {
    let q = this.db()
      .from("song_requests")
      .select("*, students(full_name, class_name, roll_number)")
      .eq("event_id", eventId)
      .order("submitted_at", { ascending: true });

    if (approvalStatus && approvalStatus !== "all") {
      q = q.eq("approval_status", approvalStatus);
    }
    const { data, error } = await q;
    if (error) throwMappedError(error, "Failed to load song requests");

    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const st = row.students as
        | { full_name?: string; class_name?: string; roll_number?: string }
        | null;
      const { students: _ignored, ...rest } = row;
      void _ignored;
      return {
        ...(rest as unknown as SongRequestRecord),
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
    const { data, error } = await this.db().rpc("approve_song_request", {
      p_song_request_id: songRequestId,
      p_actor_user_id: actorUserId,
    });
    if (error) throwMappedError(error, "Failed to approve song request");
    return data as SongRequestRecord;
  }

  async rejectSongRequest(
    songRequestId: string,
    actorUserId: string,
    reason: string
  ): Promise<SongRequestRecord> {
    const { data, error } = await this.db().rpc("reject_song_request", {
      p_song_request_id: songRequestId,
      p_actor_user_id: actorUserId,
      p_reason: reason,
    });
    if (error) throwMappedError(error, "Failed to reject song request");
    return data as SongRequestRecord;
  }

  async getDjQueue(eventId: string) {
    const { data, error } = await this.db()
      .from("song_requests")
      .select("*, students(full_name, class_name, roll_number)")
      .eq("event_id", eventId)
      .or(
        "playback_status.in.(currently_playing,in_queue,played,skipped),approval_status.eq.rejected"
      )
      .order("queue_position", { ascending: true, nullsFirst: false });

    if (error) throwMappedError(error, "Failed to load DJ queue");

    const mapped: SongRequestWithStudent[] = (
      (data ?? []) as Array<Record<string, unknown>>
    ).map((row) => {
      const st = row.students as
        | { full_name?: string; class_name?: string; roll_number?: string }
        | null;
      const { students: _ignored, ...rest } = row;
      void _ignored;
      return {
        ...(rest as unknown as SongRequestRecord),
        student_name: st?.full_name ?? "Student",
        student_class: st?.class_name ?? "",
        student_roll_number: st?.roll_number ?? "",
      };
    });

    const currentlyPlaying =
      mapped.find((s) => s.playback_status === "currently_playing") ?? null;
    const queue = mapped
      .filter((s) => s.playback_status === "in_queue")
      .sort((a, b) => (a.queue_position ?? 0) - (b.queue_position ?? 0));
    const history = mapped
      .filter(
        (s) =>
          s.playback_status === "played" ||
          s.playback_status === "skipped" ||
          s.approval_status === "rejected"
      )
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .slice(0, 40);

    return { currentlyPlaying, queue, history };
  }

  async reorderSongQueue(
    eventId: string,
    orderedSongRequestIds: string[],
    actorUserId: string
  ): Promise<void> {
    const { error } = await this.db().rpc("reorder_song_queue", {
      p_event_id: eventId,
      p_ordered_song_request_ids: orderedSongRequestIds,
      p_actor_user_id: actorUserId,
    });
    if (error) throwMappedError(error, "Failed to reorder queue");
  }

  async markSongCurrentlyPlaying(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord> {
    const { data, error } = await this.db().rpc(
      "mark_song_currently_playing",
      {
        p_song_request_id: songRequestId,
        p_actor_user_id: actorUserId,
      }
    );
    if (error) throwMappedError(error, "Failed to start song");
    return data as SongRequestRecord;
  }

  async markSongPlayed(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord> {
    const { data, error } = await this.db().rpc("mark_song_played", {
      p_song_request_id: songRequestId,
      p_actor_user_id: actorUserId,
    });
    if (error) throwMappedError(error, "Failed to mark song played");
    return data as SongRequestRecord;
  }

  async skipSongRequest(
    songRequestId: string,
    actorUserId: string,
    reason?: string
  ): Promise<SongRequestRecord> {
    const { data, error } = await this.db().rpc("skip_song_request", {
      p_song_request_id: songRequestId,
      p_actor_user_id: actorUserId,
      p_reason: reason ?? null,
    });
    if (error) throwMappedError(error, "Failed to skip song");
    return data as SongRequestRecord;
  }

  async requestSelfieAuthorization(
    eventId: string,
    studentId: string
  ): Promise<SelfieAuthorizationRecord> {
    const event = await this.getEventById(eventId);
    if (!event) throw new AppError("Event not found", 404);
    if (!isEventActivityOpen(event, "selfie")) {
      throw new AppError("Selfie submissions are currently closed", 403);
    }

    const client = this.db();
    const [{ data: student }, { data: existingSelfie }, { data: existingAuth }] =
      await Promise.all([
        client
          .from("students")
          .select("verification_status")
          .eq("event_id", eventId)
          .eq("id", studentId)
          .maybeSingle(),
        client
          .from("selfies")
          .select("id")
          .eq("event_id", eventId)
          .eq("student_id", studentId)
          .maybeSingle(),
        client
          .from("selfie_authorizations")
          .select("*")
          .eq("event_id", eventId)
          .eq("student_id", studentId)
          .maybeSingle(),
      ]);

    if (!student) {
      throw new AppError("Student record not found", 404);
    }
    if (student.verification_status === "rejected") {
      throw new AppError(
        "Your registration was rejected by the verification desk.",
        403
      );
    }
    if (existingSelfie) {
      throw new AppError("You have already submitted your selfie for this event", 409);
    }

    if (existingAuth) {
      const auth = existingAuth as SelfieAuthorizationRecord;
      if (auth.status === "rejected" || auth.status === "expired") {
        const { data: updated, error } = await client
          .from("selfie_authorizations")
          .update({
            status: "requested",
            rejected_at: null,
            rejection_reason: null,
            coupons_required_snapshot: event.selfie_coupon_cost,
          })
          .eq("id", auth.id)
          .select("*")
          .single();
        if (error) throwMappedError(error, "Failed to re-request selfie");
        return updated as SelfieAuthorizationRecord;
      }
      return auth;
    }

    const { data, error } = await client
      .from("selfie_authorizations")
      .insert({
        event_id: eventId,
        student_id: studentId,
        coupons_required_snapshot: event.selfie_coupon_cost,
      })
      .select("*")
      .single();

    if (error) throwMappedError(error, "Failed to request selfie authorization");
    return data as SelfieAuthorizationRecord;
  }

  async listSelfieAuthorizationsForAdmin(
    eventId: string
  ): Promise<SelfieAuthWithStudent[]> {
    const { data, error } = await this.db()
      .from("selfie_authorizations")
      .select("*, students(full_name, class_name, roll_number, department)")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false });

    if (error) throwMappedError(error, "Failed to list selfie authorizations");

    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const st = row.students as
        | {
            full_name?: string;
            class_name?: string;
            roll_number?: string;
            department?: string;
          }
        | null;
      const { students: _ignored, ...rest } = row;
      void _ignored;
      return {
        ...(rest as unknown as SelfieAuthorizationRecord),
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
    const rawToken = generateOpaqueToken(24);
    const ttlSeconds = 15 * 60;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const { data, error } = await this.db().rpc(
      "approve_selfie_authorization",
      {
        p_authorization_id: authorizationId,
        p_actor_user_id: actorUserId,
        p_capture_token_hash: sha256Hex(rawToken),
        p_token_expires_at: expiresAt.toISOString(),
      }
    );

    if (error) throwMappedError(error, "Failed to authorize selfie capture");
    await storeRelayCaptureTicket(authorizationId, rawToken, ttlSeconds);
    return {
      authorization: data as SelfieAuthorizationRecord,
      expiresAt,
    };
  }

  async rejectSelfieAuthorization(
    authorizationId: string,
    actorUserId: string,
    reason: string
  ): Promise<SelfieAuthorizationRecord> {
    const client = this.db();
    const { data: auth } = await client
      .from("selfie_authorizations")
      .select("*")
      .eq("id", authorizationId)
      .maybeSingle();
    if (!auth) throw new AppError("Selfie authorization not found", 404);

    const { data: role } = await client
      .from("event_admin_roles")
      .select("role")
      .eq("event_id", auth.event_id)
      .eq("user_id", actorUserId)
      .in("role", ["super_admin", "verification_admin"])
      .limit(1)
      .maybeSingle();
    if (!role) throw new AppError("Insufficient permission", 403);

    const { data, error } = await client
      .from("selfie_authorizations")
      .update({
        status: "rejected",
        capture_token_hash: null,
        capture_token_expires_at: null,
        rejected_at: new Date().toISOString(),
        rejection_reason: reason.trim(),
      })
      .eq("id", authorizationId)
      .select("*")
      .single();

    if (error) throwMappedError(error, "Failed to reject selfie authorization");
    await clearRelayCaptureTicket(authorizationId);

    await client.from("audit_logs").insert({
      event_id: auth.event_id,
      actor_user_id: actorUserId,
      action: "selfie_capture.rejected",
      entity_type: "selfie_authorization",
      entity_id: authorizationId,
      details: { reason },
    });

    return data as SelfieAuthorizationRecord;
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
    const client = this.db();
    const bucket = getEnv().selfiesBucket;
    const ext =
      params.mimeType === "image/png"
        ? "png"
        : params.mimeType === "image/webp"
        ? "webp"
        : "jpg";
    const storagePath = `${params.eventId}/${params.studentId}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await client.storage
      .from(bucket)
      .upload(storagePath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });

    if (uploadError) {
      throw new AppError(`Upload failed: ${uploadError.message}`, 500);
    }

    const { data, error: rpcError } = await client.rpc(
      "complete_selfie_submission",
      {
        p_authorization_id: params.authorizationId,
        p_capture_token_hash: sha256Hex(params.captureToken),
        p_storage_path: storagePath,
        p_image_mime_type: params.mimeType,
        p_image_size_bytes: params.sizeBytes,
      }
    );

    if (rpcError) {
      await client.storage.from(bucket).remove([storagePath]);
      throwMappedError(rpcError, "Could not finalize selfie submission");
    }

    await clearRelayCaptureTicket(params.authorizationId);
    return data as SelfieRecord;
  }

  async listGallery(
    eventId: string,
    page: number,
    pageSize: number
  ): Promise<{ items: PublicGalleryItem[]; total: number }> {
    const client = this.db();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const [{ data, count, error }, { data: leaderboardRows }] = await Promise.all([
      client
        .from("public_gallery")
        .select("*", { count: "exact" })
        .eq("event_id", eventId)
        .order("submitted_at", { ascending: false })
        .range(from, to),
      client
        .from("event_leaderboard")
        .select("selfie_id, vote_count")
        .eq("event_id", eventId),
    ]);

    if (error) throwMappedError(error, "Failed to load gallery");
    const rows = (data ?? []) as Array<{
      selfie_id: string;
      event_id: string;
      contestant_name: string;
      class_name: string;
      storage_path: string;
      submitted_at: string;
    }>;

    const voteMap = new Map(
      ((leaderboardRows ?? []) as Array<{ selfie_id: string; vote_count: number }>).map(
        (r) => [r.selfie_id, r.vote_count]
      )
    );
    const signed = await this.signPaths(rows.map((r) => r.storage_path));

    return {
      items: rows.map((r) => ({
        selfie_id: r.selfie_id,
        event_id: r.event_id,
        contestant_name: r.contestant_name,
        class_name: r.class_name,
        submitted_at: r.submitted_at,
        image_url: signed.get(r.storage_path) ?? "",
        vote_count: voteMap.get(r.selfie_id) ?? 0,
      })),
      total: count ?? 0,
    };
  }

  async listLeaderboard(eventId: string): Promise<LeaderboardEntry[]> {
    const client = this.db();
    const [{ data, error }, { data: galleryRows }] = await Promise.all([
      client
        .from("event_leaderboard")
        .select("*")
        .eq("event_id", eventId)
        .order("rank_position", { ascending: true }),
      client
        .from("public_gallery")
        .select("selfie_id, storage_path")
        .eq("event_id", eventId),
    ]);

    if (error) throwMappedError(error, "Failed to load leaderboard");
    const pathMap = new Map(
      ((galleryRows ?? []) as Array<{ selfie_id: string; storage_path: string }>).map(
        (r) => [r.selfie_id, r.storage_path]
      )
    );
    const signed = await this.signPaths(Array.from(pathMap.values()));

    return ((data ?? []) as LeaderboardEntry[]).map((row) => {
      const sp = pathMap.get(row.selfie_id);
      return {
        ...row,
        image_url: sp ? signed.get(sp) ?? "" : "",
      };
    });
  }

  async getWinners(eventId: string): Promise<WinnerEntry[]> {
    const client = this.db();
    const { data, error } = await client
      .from("event_winners")
      .select(
        "event_id, place, selfie_id, vote_count_snapshot, finalized_at, selfies(storage_path, students(full_name, class_name))"
      )
      .eq("event_id", eventId)
      .order("place", { ascending: true });

    if (error) throwMappedError(error, "Failed to load winners");

    const rows = (data ?? []) as Array<Record<string, unknown>>;
    const paths = rows
      .map((r) => (r.selfies as { storage_path?: string } | null)?.storage_path)
      .filter((p): p is string => Boolean(p));
    const signed = await this.signPaths(paths);

    return rows.map((r) => {
      const sf = r.selfies as {
        storage_path?: string;
        students?: { full_name?: string; class_name?: string } | null;
      } | null;
      return {
        event_id: r.event_id as string,
        place: r.place as number,
        selfie_id: r.selfie_id as string,
        vote_count_snapshot: r.vote_count_snapshot as number,
        finalized_at: r.finalized_at as string,
        contestant_name: sf?.students?.full_name ?? "Winner",
        class_name: sf?.students?.class_name ?? "",
        image_url: sf?.storage_path ? signed.get(sf.storage_path) ?? "" : "",
      };
    });
  }

  async getVoterStatus(
    eventId: string,
    authUserId: string
  ): Promise<{ votedSelfieId: string | null; displayName: string | null }> {
    const client = this.db();
    const { data: voter } = await client
      .from("voters")
      .select("id, display_name")
      .eq("event_id", eventId)
      .eq("auth_user_id", authUserId)
      .maybeSingle();

    if (!voter) return { votedSelfieId: null, displayName: null };

    const { data: vote } = await client
      .from("votes")
      .select("selfie_id")
      .eq("event_id", eventId)
      .eq("voter_id", voter.id)
      .eq("status", "cast")
      .maybeSingle();

    return {
      votedSelfieId: (vote?.selfie_id as string | undefined) ?? null,
      displayName: voter.display_name as string,
    };
  }

  async castVote(params: {
    eventId: string;
    authUserId: string;
    phoneE164: string;
    displayName: string;
    selfieId: string;
  }): Promise<{ id: string; selfie_id: string; cast_at: string }> {
    const { data, error } = await this.db().rpc("cast_vote", {
      p_event_id: params.eventId,
      p_auth_user_id: params.authUserId,
      p_phone_e164: params.phoneE164,
      p_display_name: params.displayName,
      p_selfie_id: params.selfieId,
    });
    if (error) {
      if (error.code === "23505") {
        throw new AppError(
          "You have already cast your one vote for this event.",
          409,
          error.code
        );
      }
      throwMappedError(error, "Vote failed");
    }
    return data as { id: string; selfie_id: string; cast_at: string };
  }

  async listSelfiesForModeration(
    eventId: string
  ): Promise<ModerationSelfieItem[]> {
    const client = this.db();
    const [{ data, error }, { data: leaderboardRows }] = await Promise.all([
      client
        .from("selfies")
        .select("*, students(full_name, class_name, roll_number)")
        .eq("event_id", eventId)
        .order("submitted_at", { ascending: false }),
      client
        .from("event_leaderboard")
        .select("selfie_id, vote_count")
        .eq("event_id", eventId),
    ]);

    if (error) throwMappedError(error, "Failed to load selfies");
    const rows = (data ?? []) as Array<Record<string, unknown>>;
    const signed = await this.signPaths(
      rows.map((r) => r.storage_path as string)
    );
    const voteMap = new Map(
      ((leaderboardRows ?? []) as Array<{ selfie_id: string; vote_count: number }>).map(
        (r) => [r.selfie_id, r.vote_count]
      )
    );

    return rows.map((row) => {
      const st = row.students as
        | { full_name?: string; class_name?: string; roll_number?: string }
        | null;
      return {
        id: row.id as string,
        event_id: row.event_id as string,
        student_id: row.student_id as string,
        contestant_name: st?.full_name ?? "Student",
        class_name: st?.class_name ?? "",
        roll_number: st?.roll_number ?? "",
        status: row.status as "published" | "removed",
        submitted_at: row.submitted_at as string,
        removed_at: (row.removed_at as string | null) ?? null,
        removal_reason: (row.removal_reason as string | null) ?? null,
        vote_count: voteMap.get(row.id as string) ?? 0,
        image_url: signed.get(row.storage_path as string) ?? "",
      };
    });
  }

  async moderateRemoveSelfie(
    selfieId: string,
    actorUserId: string,
    reason: string
  ): Promise<SelfieRecord> {
    const { data, error } = await this.db().rpc("moderate_remove_selfie", {
      p_selfie_id: selfieId,
      p_actor_user_id: actorUserId,
      p_reason: reason,
    });
    if (error) throwMappedError(error, "Failed to remove selfie");
    return data as SelfieRecord;
  }

  async updateEventSettings(
    eventId: string,
    actorUserId: string,
    input: UpdateEventSettingsInput
  ): Promise<EventRecord> {
    const client = this.db();
    const { data: role } = await client
      .from("event_admin_roles")
      .select("role")
      .eq("event_id", eventId)
      .eq("user_id", actorUserId)
      .eq("role", "super_admin")
      .maybeSingle();

    if (!role) throw new AppError("Only Super Admin can change event settings", 403);

    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.collegeName !== undefined) patch.college_name = input.collegeName;
    if (input.contestTitle !== undefined) patch.contest_title = input.contestTitle;
    if (input.timezone !== undefined) patch.timezone = input.timezone;
    if (input.status !== undefined) patch.status = input.status;
    if (input.songControlMode !== undefined)
      patch.song_control_mode = input.songControlMode;
    if (input.songManualOpen !== undefined)
      patch.song_manual_open = input.songManualOpen;
    if (input.songOpensAt !== undefined) patch.song_opens_at = input.songOpensAt;
    if (input.songClosesAt !== undefined) patch.song_closes_at = input.songClosesAt;
    if (input.selfieControlMode !== undefined)
      patch.selfie_control_mode = input.selfieControlMode;
    if (input.selfieManualOpen !== undefined)
      patch.selfie_manual_open = input.selfieManualOpen;
    if (input.selfieOpensAt !== undefined)
      patch.selfie_opens_at = input.selfieOpensAt;
    if (input.selfieClosesAt !== undefined)
      patch.selfie_closes_at = input.selfieClosesAt;
    if (input.votingControlMode !== undefined)
      patch.voting_control_mode = input.votingControlMode;
    if (input.votingManualOpen !== undefined)
      patch.voting_manual_open = input.votingManualOpen;
    if (input.votingOpensAt !== undefined)
      patch.voting_opens_at = input.votingOpensAt;
    if (input.votingClosesAt !== undefined)
      patch.voting_closes_at = input.votingClosesAt;
    if (input.songCouponCost !== undefined)
      patch.song_coupon_cost = input.songCouponCost;
    if (input.selfieCouponCost !== undefined)
      patch.selfie_coupon_cost = input.selfieCouponCost;

    const { data, error } = await client
      .from("events")
      .update(patch)
      .eq("id", eventId)
      .select("*")
      .single();

    if (error) throwMappedError(error, "Failed to update event settings");

    await client.from("audit_logs").insert({
      event_id: eventId,
      actor_user_id: actorUserId,
      action:
        input.status === "archived" ? "event.archived" : "event.settings_updated",
      entity_type: "event",
      entity_id: eventId,
      details: patch,
    });

    return data as EventRecord;
  }

  async finalizeEventWinners(
    eventId: string,
    actorUserId: string
  ): Promise<number> {
    const { data, error } = await this.db().rpc("finalize_event_winners", {
      p_event_id: eventId,
      p_actor_user_id: actorUserId,
    });
    if (error) throwMappedError(error, "Failed to finalize winners");
    return (data as number) ?? 0;
  }

  async listAuditLogs(eventId: string, limit = 80): Promise<AuditLogRecord[]> {
    const { data, error } = await this.db()
      .from("audit_logs")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throwMappedError(error, "Failed to load audit logs");
    return (data as AuditLogRecord[]) ?? [];
  }

  async getAdminOverviewStats(eventId: string): Promise<AdminOverviewStats> {
    const client = this.db();
    const [
      studentsPending,
      studentsVerified,
      studentsRejected,
      songsPending,
      songsInQueue,
      songsPlayingOrPlayed,
      selfiesPendingAuth,
      selfiesPublished,
      selfiesRemoved,
      totalVotesCast,
    ] = await Promise.all([
      client
        .from("students")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("verification_status", "pending"),
      client
        .from("students")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("verification_status", "verified"),
      client
        .from("students")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("verification_status", "rejected"),
      client
        .from("song_requests")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("approval_status", "pending"),
      client
        .from("song_requests")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("playback_status", "in_queue"),
      client
        .from("song_requests")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .in("playback_status", ["currently_playing", "played"]),
      client
        .from("selfie_authorizations")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("status", "requested"),
      client
        .from("selfies")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("status", "published"),
      client
        .from("selfies")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("status", "removed"),
      client
        .from("votes")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("status", "cast"),
    ]);

    return {
      studentsPending: studentsPending.count ?? 0,
      studentsVerified: studentsVerified.count ?? 0,
      studentsRejected: studentsRejected.count ?? 0,
      songsPending: songsPending.count ?? 0,
      songsInQueue: songsInQueue.count ?? 0,
      songsPlayingOrPlayed: songsPlayingOrPlayed.count ?? 0,
      selfiesPendingAuth: selfiesPendingAuth.count ?? 0,
      selfiesPublished: selfiesPublished.count ?? 0,
      selfiesRemoved: selfiesRemoved.count ?? 0,
      totalVotesCast: totalVotesCast.count ?? 0,
    };
  }

  async getAdminContextForUser(
    eventId: string,
    userId: string,
    email: string
  ): Promise<AdminUserContext | null> {
    const client = this.db();
    const [{ data: roleRows }, { data: profile }] = await Promise.all([
      client
        .from("event_admin_roles")
        .select("role")
        .eq("event_id", eventId)
        .eq("user_id", userId),
      client
        .from("profiles")
        .select("display_name")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    const roles = ((roleRows ?? []) as Array<{ role: AppRole }>).map(
      (r) => r.role
    );
    if (roles.length === 0) return null;

    return {
      userId,
      email,
      displayName: (profile?.display_name as string | undefined) ?? email,
      roles,
    };
  }

  async listEventRoles(eventId: string): Promise<EventRoleAssignment[]> {
    const client = this.db();
    const { data, error } = await client
      .from("event_admin_roles")
      .select("id, event_id, user_id, role, created_at")
      .eq("event_id", eventId);
    if (error) throwMappedError(error, "Failed to load roles");

    const rows = (data ?? []) as Array<{
      id: string;
      event_id: string;
      user_id: string;
      role: AppRole;
      created_at: string;
    }>;

    const { data: profiles } = await client
      .from("profiles")
      .select("user_id, display_name")
      .in(
        "user_id",
        rows.map((r) => r.user_id)
      );
    const nameMap = new Map(
      ((profiles ?? []) as Array<{ user_id: string; display_name: string }>).map(
        (p) => [p.user_id, p.display_name]
      )
    );

    const { data: usersPage } = await client.auth.admin.listUsers({
      perPage: 200,
    });
    const emailMap = new Map(
      (usersPage?.users ?? []).map((u) => [u.id, u.email ?? ""])
    );

    return rows.map((r) => ({
      id: r.id,
      event_id: r.event_id,
      user_id: r.user_id,
      display_name: nameMap.get(r.user_id) ?? "Staff",
      email: emailMap.get(r.user_id) ?? "",
      role: r.role,
      created_at: r.created_at,
    }));
  }

  async assignEventRole(
    eventId: string,
    actorUserId: string,
    input: { email: string; displayName: string; role: AppRole }
  ): Promise<EventRoleAssignment> {
    const client = this.db();
    const { data: actorRole } = await client
      .from("event_admin_roles")
      .select("role")
      .eq("event_id", eventId)
      .eq("user_id", actorUserId)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!actorRole) throw new AppError("Only Super Admin can assign roles", 403);

    const { data: usersPage } = await client.auth.admin.listUsers({
      perPage: 200,
    });
    const target = usersPage?.users.find(
      (u) => u.email?.toLowerCase() === input.email.trim().toLowerCase()
    );
    if (!target) {
      throw new AppError(
        "No Supabase Auth user found with that email. Create the user in Supabase Auth first.",
        404
      );
    }

    await client.from("profiles").upsert({
      user_id: target.id,
      display_name: input.displayName.trim(),
    });

    const { data, error } = await client
      .from("event_admin_roles")
      .insert({
        event_id: eventId,
        user_id: target.id,
        role: input.role,
        granted_by: actorUserId,
      })
      .select("*")
      .single();

    if (error) throwMappedError(error, "Could not assign role");

    await client.from("audit_logs").insert({
      event_id: eventId,
      actor_user_id: actorUserId,
      action: "role.assigned",
      entity_type: "event_admin_role",
      entity_id: (data as { id: string }).id,
      details: { email: target.email, role: input.role },
    });

    return {
      id: (data as { id: string }).id,
      event_id: eventId,
      user_id: target.id,
      display_name: input.displayName.trim(),
      email: target.email ?? input.email,
      role: input.role,
      created_at: (data as { created_at: string }).created_at,
    };
  }

  async removeEventRole(
    eventId: string,
    roleId: string,
    actorUserId: string
  ): Promise<void> {
    const client = this.db();
    const { data: actorRole } = await client
      .from("event_admin_roles")
      .select("role")
      .eq("event_id", eventId)
      .eq("user_id", actorUserId)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!actorRole) throw new AppError("Only Super Admin can remove roles", 403);

    const { error } = await client
      .from("event_admin_roles")
      .delete()
      .eq("event_id", eventId)
      .eq("id", roleId);
    if (error) throwMappedError(error, "Could not remove role");

    await client.from("audit_logs").insert({
      event_id: eventId,
      actor_user_id: actorUserId,
      action: "role.removed",
      entity_type: "event_admin_role",
      entity_id: roleId,
    });
  }
}
