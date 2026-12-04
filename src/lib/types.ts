export type EventStatus = "draft" | "live" | "archived";
export type ControlMode = "manual" | "scheduled";
export type StudentVerificationStatus = "pending" | "verified" | "rejected";
export type AppRole =
  | "super_admin"
  | "verification_admin"
  | "dj_operator"
  | "moderator";
export type RequestApprovalStatus = "pending" | "approved" | "rejected";
export type SongPlaybackStatus =
  | "not_queued"
  | "in_queue"
  | "currently_playing"
  | "played"
  | "skipped";
export type SelfieAuthorizationStatus =
  | "requested"
  | "ready_for_capture"
  | "consumed"
  | "rejected"
  | "expired";
export type SelfieStatus = "published" | "removed";
export type VoteStatus = "cast" | "voided";

export interface EventRecord {
  id: string;
  name: string;
  slug: string;
  college_name: string;
  timezone: string;
  starts_at: string | null;
  ends_at: string | null;
  status: EventStatus;
  song_control_mode: ControlMode;
  song_manual_open: boolean;
  song_opens_at: string | null;
  song_closes_at: string | null;
  selfie_control_mode: ControlMode;
  selfie_manual_open: boolean;
  selfie_opens_at: string | null;
  selfie_closes_at: string | null;
  voting_control_mode: ControlMode;
  voting_manual_open: boolean;
  voting_opens_at: string | null;
  voting_closes_at: string | null;
  song_coupon_cost: number;
  selfie_coupon_cost: number;
  contest_title: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicEventState {
  id: string;
  name: string;
  slug: string;
  college_name: string;
  timezone: string;
  starts_at: string | null;
  ends_at: string | null;
  status: EventStatus;
  contest_title: string;
  song_coupon_cost: number;
  selfie_coupon_cost: number;
  activities: {
    songOpen: boolean;
    selfieOpen: boolean;
    votingOpen: boolean;
  };
  currently_playing: {
    id: string;
    song_title: string;
    artist: string | null;
    dedication: string | null;
    requester_name: string;
    currently_playing_at: string;
  } | null;
  winners_finalized: boolean;
}

export interface StudentRecord {
  id: string;
  event_id: string;
  full_name: string;
  roll_number: string;
  college_name: string;
  department: string;
  class_name: string;
  phone_e164: string;
  verification_status: StudentVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface SongRequestRecord {
  id: string;
  event_id: string;
  student_id: string;
  song_title: string;
  artist: string | null;
  dedication: string | null;
  coupons_required_snapshot: number;
  coupon_received_at: string | null;
  coupon_received_by: string | null;
  approval_status: RequestApprovalStatus;
  approved_at: string | null;
  approved_by: string | null;
  rejection_reason: string | null;
  playback_status: SongPlaybackStatus;
  queue_position: number | null;
  queued_at: string | null;
  currently_playing_at: string | null;
  played_at: string | null;
  submitted_at: string;
  created_at: string;
  updated_at: string;
}

export interface SongStatusHistoryRecord {
  id: string;
  event_id: string;
  song_request_id: string;
  from_approval_status: RequestApprovalStatus | null;
  to_approval_status: RequestApprovalStatus;
  from_playback_status: SongPlaybackStatus | null;
  to_playback_status: SongPlaybackStatus;
  actor_user_id: string | null;
  note: string | null;
  changed_at: string;
}

export interface SelfieAuthorizationRecord {
  id: string;
  event_id: string;
  student_id: string;
  coupons_required_snapshot: number;
  status: SelfieAuthorizationStatus;
  coupon_received_at: string | null;
  coupon_received_by: string | null;
  approved_at: string | null;
  approved_by: string | null;
  capture_token_hash: string | null;
  capture_token_expires_at: string | null;
  consumed_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface SelfieRecord {
  id: string;
  event_id: string;
  student_id: string;
  storage_path: string;
  image_mime_type: string;
  image_size_bytes: number;
  status: SelfieStatus;
  submitted_at: string;
  removed_at: string | null;
  removed_by: string | null;
  removal_reason: string | null;
  created_at: string;
}

export interface PublicGalleryItem {
  selfie_id: string;
  event_id: string;
  contestant_name: string;
  class_name: string;
  submitted_at: string;
  image_url: string;
  vote_count?: number;
}

export interface LeaderboardEntry {
  event_id: string;
  selfie_id: string;
  contestant_name: string;
  class_name: string;
  vote_count: number;
  submitted_at: string;
  rank_position: number;
  image_url?: string;
}

export interface WinnerEntry {
  event_id: string;
  place: number;
  selfie_id: string;
  vote_count_snapshot: number;
  finalized_at: string;
  contestant_name: string;
  class_name: string;
  image_url: string;
}

export interface AuditLogRecord {
  id: number;
  event_id: string;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminUserContext {
  userId: string;
  email: string;
  displayName: string;
  roles: AppRole[];
}

export interface VoterSessionContext {
  authUserId: string;
  phoneE164: string;
  displayName: string | null;
  votedSelfieId: string | null;
}
