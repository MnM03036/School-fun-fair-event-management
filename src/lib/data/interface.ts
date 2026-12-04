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

export class AppError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface StudentSessionDetails {
  student: StudentRecord;
  event: EventRecord;
  selfieAuthorization: SelfieAuthorizationRecord | null;
  captureTicket: string | null;
  selfie: SelfieRecord | null;
}

export interface SongRequestWithStudent extends SongRequestRecord {
  student_name: string;
  student_class: string;
  student_roll_number: string;
}

export interface StudentSongWithHistory extends SongRequestRecord {
  history: SongStatusHistoryRecord[];
}

export interface SelfieAuthWithStudent extends SelfieAuthorizationRecord {
  student_name: string;
  student_class: string;
  student_roll_number: string;
  student_department: string;
}

export interface ModerationSelfieItem {
  id: string;
  event_id: string;
  student_id: string;
  contestant_name: string;
  class_name: string;
  roll_number: string;
  status: "published" | "removed";
  submitted_at: string;
  removed_at: string | null;
  removal_reason: string | null;
  vote_count: number;
  image_url: string;
}

export interface AdminOverviewStats {
  studentsPending: number;
  studentsVerified: number;
  studentsRejected: number;
  songsPending: number;
  songsInQueue: number;
  songsPlayingOrPlayed: number;
  selfiesPendingAuth: number;
  selfiesPublished: number;
  selfiesRemoved: number;
  totalVotesCast: number;
}

export interface EventRoleAssignment {
  id: string;
  event_id: string;
  user_id: string;
  display_name: string;
  email: string;
  role: AppRole;
  created_at: string;
}

export interface RegisterStudentInput {
  fullName: string;
  rollNumber: string;
  collegeName: string;
  department: string;
  className: string;
  phone: string;
}

export interface UpdateEventSettingsInput {
  name?: string;
  collegeName?: string;
  contestTitle?: string;
  timezone?: string;
  status?: "draft" | "live" | "archived";
  songControlMode?: "manual" | "scheduled";
  songManualOpen?: boolean;
  songOpensAt?: string | null;
  songClosesAt?: string | null;
  selfieControlMode?: "manual" | "scheduled";
  selfieManualOpen?: boolean;
  selfieOpensAt?: string | null;
  selfieClosesAt?: string | null;
  votingControlMode?: "manual" | "scheduled";
  votingManualOpen?: boolean;
  votingOpensAt?: string | null;
  votingClosesAt?: string | null;
  songCouponCost?: number;
  selfieCouponCost?: number;
}

export interface FestRepository {
  getEventBySlug(slug: string): Promise<EventRecord | null>;
  getEventById(eventId: string): Promise<EventRecord | null>;
  getPublicEventState(slug: string): Promise<PublicEventState | null>;

  registerStudent(
    eventId: string,
    input: RegisterStudentInput
  ): Promise<{ student: StudentRecord; rawToken: string; expiresAt: Date }>;
  getStudentBySessionToken(rawToken: string): Promise<StudentSessionDetails | null>;
  issueStudentRecoverySession(
    eventId: string,
    studentId: string,
    actorUserId: string
  ): Promise<{ rawToken: string; expiresAt: Date }>;

  listStudentsForAdmin(
    eventId: string,
    status?: string,
    query?: string
  ): Promise<StudentRecord[]>;
  verifyStudentIdentity(
    studentId: string,
    actorUserId: string,
    approve: boolean,
    rejectionReason?: string
  ): Promise<StudentRecord>;

  createSongRequest(
    eventId: string,
    studentId: string,
    input: { songTitle: string; artist?: string; dedication?: string }
  ): Promise<SongRequestRecord>;
  listStudentSongRequests(
    eventId: string,
    studentId: string
  ): Promise<StudentSongWithHistory[]>;
  listSongRequestsForAdmin(
    eventId: string,
    approvalStatus?: string
  ): Promise<SongRequestWithStudent[]>;
  approveSongRequest(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord>;
  rejectSongRequest(
    songRequestId: string,
    actorUserId: string,
    reason: string
  ): Promise<SongRequestRecord>;

  getDjQueue(eventId: string): Promise<{
    currentlyPlaying: SongRequestWithStudent | null;
    queue: SongRequestWithStudent[];
    history: SongRequestWithStudent[];
  }>;
  reorderSongQueue(
    eventId: string,
    orderedSongRequestIds: string[],
    actorUserId: string
  ): Promise<void>;
  markSongCurrentlyPlaying(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord>;
  markSongPlayed(
    songRequestId: string,
    actorUserId: string
  ): Promise<SongRequestRecord>;
  skipSongRequest(
    songRequestId: string,
    actorUserId: string,
    reason?: string
  ): Promise<SongRequestRecord>;

  requestSelfieAuthorization(
    eventId: string,
    studentId: string
  ): Promise<SelfieAuthorizationRecord>;
  listSelfieAuthorizationsForAdmin(
    eventId: string
  ): Promise<SelfieAuthWithStudent[]>;
  approveSelfieAuthorization(
    authorizationId: string,
    actorUserId: string
  ): Promise<{ authorization: SelfieAuthorizationRecord; expiresAt: Date }>;
  rejectSelfieAuthorization(
    authorizationId: string,
    actorUserId: string,
    reason: string
  ): Promise<SelfieAuthorizationRecord>;
  submitSelfieCapture(params: {
    eventId: string;
    studentId: string;
    authorizationId: string;
    captureToken: string;
    buffer: Buffer;
    mimeType: "image/jpeg" | "image/png" | "image/webp";
    sizeBytes: number;
  }): Promise<SelfieRecord>;

  listGallery(
    eventId: string,
    page: number,
    pageSize: number
  ): Promise<{ items: PublicGalleryItem[]; total: number }>;
  listLeaderboard(eventId: string): Promise<LeaderboardEntry[]>;
  getWinners(eventId: string): Promise<WinnerEntry[]>;

  getVoterStatus(
    eventId: string,
    authUserId: string
  ): Promise<{ votedSelfieId: string | null; displayName: string | null }>;
  castVote(params: {
    eventId: string;
    authUserId: string;
    phoneE164: string;
    displayName: string;
    selfieId: string;
  }): Promise<{ id: string; selfie_id: string; cast_at: string }>;

  listSelfiesForModeration(eventId: string): Promise<ModerationSelfieItem[]>;
  moderateRemoveSelfie(
    selfieId: string,
    actorUserId: string,
    reason: string
  ): Promise<SelfieRecord>;

  updateEventSettings(
    eventId: string,
    actorUserId: string,
    input: UpdateEventSettingsInput
  ): Promise<EventRecord>;
  finalizeEventWinners(eventId: string, actorUserId: string): Promise<number>;
  listAuditLogs(eventId: string, limit?: number): Promise<AuditLogRecord[]>;
  getAdminOverviewStats(eventId: string): Promise<AdminOverviewStats>;

  getAdminContextForUser(
    eventId: string,
    userId: string,
    email: string
  ): Promise<AdminUserContext | null>;
  listEventRoles(eventId: string): Promise<EventRoleAssignment[]>;
  assignEventRole(
    eventId: string,
    actorUserId: string,
    input: { email: string; displayName: string; role: AppRole }
  ): Promise<EventRoleAssignment>;
  removeEventRole(
    eventId: string,
    roleId: string,
    actorUserId: string
  ): Promise<void>;

  // Dev-mode helpers (no-op in Supabase mode)
  devAdminSignIn?(email: string, password: string): Promise<{ userId: string; email: string }>;
  devSendVoterOtp?(phoneE164: string): Promise<{ devCode: string }>;
  devVerifyVoterOtp?(
    phoneE164: string,
    token: string,
    displayName: string
  ): Promise<VoterSessionContext>;
}
