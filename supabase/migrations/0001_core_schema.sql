-- Campus Fest App — migration 0001
-- Core enums and tables. Run against a Supabase PostgreSQL project.
-- Assumes Supabase's auth schema and roles (anon, authenticated, service_role) exist.

begin;

create type public.event_status as enum ('draft', 'live', 'archived');
create type public.control_mode as enum ('manual', 'scheduled');
create type public.student_verification_status as enum ('pending', 'verified', 'rejected');
create type public.app_role as enum ('super_admin', 'verification_admin', 'dj_operator', 'moderator');
create type public.request_approval_status as enum ('pending', 'approved', 'rejected');
create type public.song_playback_status as enum ('not_queued', 'in_queue', 'currently_playing', 'played', 'skipped');
create type public.selfie_authorization_status as enum ('requested', 'ready_for_capture', 'consumed', 'rejected', 'expired');
create type public.selfie_status as enum ('published', 'removed');
create type public.vote_status as enum ('cast', 'voided');

create table public.events (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    slug text not null unique,
    college_name text not null,
    timezone text not null default 'Asia/Kolkata',
    starts_at timestamptz,
    ends_at timestamptz,
    status public.event_status not null default 'draft',

    -- Each activity can be opened manually or by a configured time window.
    song_control_mode public.control_mode not null default 'manual',
    song_manual_open boolean not null default false,
    song_opens_at timestamptz,
    song_closes_at timestamptz,

    selfie_control_mode public.control_mode not null default 'manual',
    selfie_manual_open boolean not null default false,
    selfie_opens_at timestamptz,
    selfie_closes_at timestamptz,

    voting_control_mode public.control_mode not null default 'manual',
    voting_manual_open boolean not null default false,
    voting_opens_at timestamptz,
    voting_closes_at timestamptz,

    -- Coupon amounts are event settings. Each request stores a snapshot.
    song_coupon_cost smallint not null default 1 check (song_coupon_cost >= 1),
    selfie_coupon_cost smallint not null default 2 check (selfie_coupon_cost >= 1),
    contest_title text not null default 'Selfie Contest',

    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint events_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    constraint events_dates_order check (starts_at is null or ends_at is null or starts_at < ends_at),
    constraint events_song_schedule check (
        (song_control_mode <> 'scheduled') or
        (song_opens_at is not null and song_closes_at is not null and song_opens_at < song_closes_at)
    ),
    constraint events_selfie_schedule check (
        (selfie_control_mode <> 'scheduled') or
        (selfie_opens_at is not null and selfie_closes_at is not null and selfie_opens_at < selfie_closes_at)
    ),
    constraint events_voting_schedule check (
        (voting_control_mode <> 'scheduled') or
        (voting_opens_at is not null and voting_closes_at is not null and voting_opens_at < voting_closes_at)
    )
);

create table public.profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    display_name text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Role assignments are event-scoped. A user can have multiple roles for one event.
create table public.event_admin_roles (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null references public.events(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    role public.app_role not null,
    granted_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    constraint event_admin_roles_unique unique (event_id, user_id, role)
);

create table public.students (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null references public.events(id) on delete cascade,
    full_name text not null,
    roll_number text not null,
    college_name text not null,
    department text not null,
    class_name text not null,
    phone_e164 text not null,
    verification_status public.student_verification_status not null default 'pending',
    verified_by uuid references auth.users(id) on delete set null,
    verified_at timestamptz,
    rejection_reason text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint students_phone_e164_format check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
    constraint students_verification_fields_paired check (
        (verified_at is null) = (verified_by is null)
    ),
    constraint students_verification_stamp check (
        (verification_status = 'verified') = (verified_at is not null and verified_by is not null)
    ),
    constraint students_event_id_id_unique unique (event_id, id)
);

-- Browser sessions for the student workflow. Store only a SHA-256 token hash,
-- never the raw bearer token. Student sessions are managed by Next.js server routes.
create table public.student_sessions (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null,
    student_id uuid not null,
    token_hash text not null unique,
    expires_at timestamptz not null,
    revoked_at timestamptz,
    last_seen_at timestamptz,
    created_at timestamptz not null default now(),
    constraint student_sessions_token_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
    constraint student_sessions_expiry check (expires_at > created_at),
    constraint student_sessions_student_fk foreign key (event_id, student_id)
        references public.students(event_id, id) on delete cascade
);

create table public.song_requests (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null,
    student_id uuid not null,
    song_title text not null,
    artist text,
    dedication text,
    coupons_required_snapshot smallint not null check (coupons_required_snapshot >= 1),

    -- The physical coupon is recorded as received/not received, not as inventory.
    coupon_received_at timestamptz,
    coupon_received_by uuid references auth.users(id) on delete set null,

    approval_status public.request_approval_status not null default 'pending',
    approved_at timestamptz,
    approved_by uuid references auth.users(id) on delete set null,
    rejection_reason text,

    playback_status public.song_playback_status not null default 'not_queued',
    queue_position bigint,
    queued_at timestamptz,
    currently_playing_at timestamptz,
    played_at timestamptz,

    submitted_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint song_requests_student_fk foreign key (event_id, student_id)
        references public.students(event_id, id) on delete restrict,
    constraint song_requests_event_id_id_unique unique (event_id, id),
    constraint song_requests_coupon_stamp check (
        (coupon_received_at is null) = (coupon_received_by is null)
    ),
    constraint song_requests_approval_stamp check (
        approval_status <> 'approved' or
        (coupon_received_at is not null and approved_at is not null and approved_by is not null)
    ),
    constraint song_requests_queue_position check (
        (playback_status = 'in_queue' and queue_position is not null and queue_position > 0 and queued_at is not null) or
        (playback_status <> 'in_queue' and queue_position is null)
    ),
    constraint song_requests_queued_requires_approval check (
        playback_status in ('not_queued') or approval_status = 'approved'
    ),
    constraint song_requests_rejected_not_queued check (
        approval_status <> 'rejected' or playback_status = 'not_queued'
    ),
    constraint song_requests_pending_not_queued check (
        approval_status <> 'pending' or playback_status = 'not_queued'
    ),
    constraint song_requests_current_timestamp check (
        playback_status <> 'currently_playing' or currently_playing_at is not null
    ),
    constraint song_requests_played_timestamp check (
        playback_status <> 'played' or played_at is not null
    )
);

create table public.song_request_status_history (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null,
    song_request_id uuid not null,
    from_approval_status public.request_approval_status,
    to_approval_status public.request_approval_status not null,
    from_playback_status public.song_playback_status,
    to_playback_status public.song_playback_status not null,
    actor_user_id uuid references auth.users(id) on delete set null,
    note text,
    changed_at timestamptz not null default now(),
    constraint song_history_request_fk foreign key (event_id, song_request_id)
        references public.song_requests(event_id, id) on delete cascade
);

create table public.selfie_authorizations (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null,
    student_id uuid not null,
    coupons_required_snapshot smallint not null check (coupons_required_snapshot >= 1),
    status public.selfie_authorization_status not null default 'requested',

    coupon_received_at timestamptz,
    coupon_received_by uuid references auth.users(id) on delete set null,
    approved_at timestamptz,
    approved_by uuid references auth.users(id) on delete set null,

    -- One-time capture ticket. The raw ticket is returned only to the student browser;
    -- its SHA-256 hash is stored here and expires after a short period.
    capture_token_hash text,
    capture_token_expires_at timestamptz,
    consumed_at timestamptz,
    rejected_at timestamptz,
    rejection_reason text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint selfie_authorizations_student_fk foreign key (event_id, student_id)
        references public.students(event_id, id) on delete restrict,
    constraint selfie_authorizations_one_per_student unique (event_id, student_id),
    constraint selfie_authorizations_coupon_stamp check (
        (coupon_received_at is null) = (coupon_received_by is null)
    ),
    constraint selfie_authorizations_approval_stamp check (
        status not in ('ready_for_capture', 'consumed') or
        (coupon_received_at is not null and approved_at is not null and approved_by is not null)
    ),
    constraint selfie_authorizations_token_format check (
        capture_token_hash is null or capture_token_hash ~ '^[0-9a-f]{64}$'
    ),
    constraint selfie_authorizations_ready_token check (
        status <> 'ready_for_capture' or
        (capture_token_hash is not null and capture_token_expires_at is not null and consumed_at is null)
    ),
    constraint selfie_authorizations_consumed_stamp check (
        status <> 'consumed' or
        (capture_token_hash is null and consumed_at is not null)
    )
);

create table public.selfies (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null,
    student_id uuid not null,
    storage_path text not null unique,
    image_mime_type text not null,
    image_size_bytes bigint not null,
    status public.selfie_status not null default 'published',
    submitted_at timestamptz not null default now(),
    removed_at timestamptz,
    removed_by uuid references auth.users(id) on delete set null,
    removal_reason text,
    created_at timestamptz not null default now(),

    constraint selfies_student_fk foreign key (event_id, student_id)
        references public.students(event_id, id) on delete restrict,
    constraint selfies_one_per_student unique (event_id, student_id),
    constraint selfies_event_id_id_unique unique (event_id, id),
    constraint selfies_mime_type check (image_mime_type in ('image/jpeg', 'image/png', 'image/webp')),
    constraint selfies_image_size check (image_size_bytes between 1 and 12582912),
    constraint selfies_moderation_stamp check (
        (status = 'published' and removed_at is null and removed_by is null) or
        (status = 'removed' and removed_at is not null and removed_by is not null)
    )
);

-- A voter is any OTP-verified phone holder: student, teacher, or visitor.
-- This is deliberately separate from student verification.
create table public.voters (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null references public.events(id) on delete cascade,
    auth_user_id uuid not null references auth.users(id) on delete restrict,
    phone_e164 text not null,
    display_name text not null,
    verified_at timestamptz not null,
    created_at timestamptz not null default now(),
    constraint voters_phone_e164_format check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
    constraint voters_one_record_per_phone unique (event_id, phone_e164),
    constraint voters_one_record_per_auth_user unique (event_id, auth_user_id),
    constraint voters_event_id_id_unique unique (event_id, id)
);

create table public.votes (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null,
    voter_id uuid not null,
    selfie_id uuid not null,
    status public.vote_status not null default 'cast',
    cast_at timestamptz not null default now(),
    voided_at timestamptz,
    voided_by uuid references auth.users(id) on delete set null,
    void_reason text,

    constraint votes_voter_fk foreign key (event_id, voter_id)
        references public.voters(event_id, id) on delete restrict,
    constraint votes_selfie_fk foreign key (event_id, selfie_id)
        references public.selfies(event_id, id) on delete restrict,
    constraint votes_void_stamp check (
        (status = 'cast' and voided_at is null and void_reason is null) or
        (status = 'voided' and voided_at is not null and void_reason is not null)
    )
);

create table public.event_winners (
    event_id uuid not null references public.events(id) on delete cascade,
    place smallint not null check (place between 1 and 5),
    selfie_id uuid not null,
    vote_count_snapshot integer not null check (vote_count_snapshot >= 0),
    finalized_by uuid references auth.users(id) on delete set null,
    finalized_at timestamptz not null default now(),
    primary key (event_id, place),
    constraint event_winners_unique_selfie unique (event_id, selfie_id),
    constraint event_winners_selfie_fk foreign key (event_id, selfie_id)
        references public.selfies(event_id, id) on delete restrict
);

create table public.audit_logs (
    id bigint generated always as identity primary key,
    event_id uuid not null references public.events(id) on delete cascade,
    actor_user_id uuid references auth.users(id) on delete set null,
    action text not null,
    entity_type text not null,
    entity_id uuid,
    details jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

commit;
