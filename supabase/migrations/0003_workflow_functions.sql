-- Campus Fest App — migration 0003
-- Transactional workflow functions. Call these only from authenticated Next.js
-- server routes using the Supabase service-role client. Never expose service_role
-- credentials to browsers.

begin;

create or replace function public.is_event_activity_open(
    p_event_id uuid,
    p_activity text,
    p_check_at timestamptz default now()
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
    e public.events%rowtype;
begin
    select * into e from public.events where id = p_event_id;
    if not found or e.status <> 'live' then
        return false;
    end if;

    if p_activity = 'song' then
        if e.song_control_mode = 'manual' then
            return e.song_manual_open;
        end if;
        return p_check_at >= e.song_opens_at and p_check_at < e.song_closes_at;
    elsif p_activity = 'selfie' then
        if e.selfie_control_mode = 'manual' then
            return e.selfie_manual_open;
        end if;
        return p_check_at >= e.selfie_opens_at and p_check_at < e.selfie_closes_at;
    elsif p_activity = 'voting' then
        if e.voting_control_mode = 'manual' then
            return e.voting_manual_open;
        end if;
        return p_check_at >= e.voting_opens_at and p_check_at < e.voting_closes_at;
    else
        raise exception 'Unknown event activity: %', p_activity using errcode = '22023';
    end if;
end;
$$;

create or replace function public.verify_student_identity(
    p_student_id uuid,
    p_actor_user_id uuid,
    p_approve boolean,
    p_rejection_reason text default null
)
returns public.students
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    s public.students%rowtype;
    v_event_status public.event_status;
begin
    select * into s from public.students where id = p_student_id for update;
    if not found then raise exception 'Student record not found'; end if;
    select status into v_event_status from public.events where id = s.event_id;
    if v_event_status = 'archived' then raise exception 'Event is archived'; end if;

    if not exists (
        select 1 from public.event_admin_roles r
         where r.event_id = s.event_id
           and r.user_id = p_actor_user_id
           and r.role in ('super_admin', 'verification_admin')
    ) then
        raise exception 'Insufficient permission to verify students' using errcode = '42501';
    end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);

    if p_approve then
        update public.students
           set verification_status = 'verified',
               verified_by = p_actor_user_id,
               verified_at = now(),
               rejection_reason = null
         where id = p_student_id
         returning * into s;
    else
        update public.students
           set verification_status = 'rejected',
               verified_by = null,
               verified_at = null,
               rejection_reason = nullif(btrim(p_rejection_reason), '')
         where id = p_student_id
         returning * into s;
    end if;

    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
    values (s.event_id, p_actor_user_id,
            case when p_approve then 'student.verified' else 'student.rejected' end,
            'student', s.id,
            jsonb_build_object('verification_status', s.verification_status,
                               'rejection_reason', s.rejection_reason));
    return s;
end;
$$;

-- Admin confirms physical coupon collection and approves the request in one
-- transaction. The approved request is inserted into the DJ queue automatically.
create or replace function public.approve_song_request(
    p_song_request_id uuid,
    p_actor_user_id uuid
)
returns public.song_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    r public.song_requests%rowtype;
    e public.events%rowtype;
    st public.students%rowtype;
    v_next_position bigint;
begin
    select * into e
      from public.events
     where id = (select event_id from public.song_requests where id = p_song_request_id)
     for update;
    if not found then raise exception 'Event or song request not found'; end if;
    select * into r from public.song_requests where id = p_song_request_id for update;
    if not found then raise exception 'Song request not found'; end if;

    if e.status = 'archived' then raise exception 'Event is archived'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = r.event_id
           and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'verification_admin')
    ) then
        raise exception 'Insufficient permission to approve song requests' using errcode = '42501';
    end if;
    if r.approval_status <> 'pending' then
        raise exception 'Song request is not pending approval';
    end if;

    select * into st
      from public.students
     where event_id = r.event_id
       and id = r.student_id
       for update;
    if not found then
        raise exception 'Student record not found';
    end if;
    if st.verification_status = 'rejected' then
        raise exception 'Student registration has been rejected';
    end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);

    if st.verification_status = 'pending' then
        update public.students
           set verification_status = 'verified',
               verified_by = p_actor_user_id,
               verified_at = now(),
               rejection_reason = null
         where id = st.id
         returning * into st;

        insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
        values (st.event_id, p_actor_user_id, 'student.verified', 'student', st.id,
                jsonb_build_object('verification_status', st.verification_status,
                                   'rejection_reason', st.rejection_reason));
    end if;

    -- Persist the approval transition separately so the history timeline records
    -- Submitted -> Approved -> In queue, even though both updates commit together.
    update public.song_requests
       set coupon_received_at = now(),
           coupon_received_by = p_actor_user_id,
           approval_status = 'approved',
           approved_at = now(),
           approved_by = p_actor_user_id
     where id = p_song_request_id
     returning * into r;

    select coalesce(max(queue_position), 0) + 1
      into v_next_position
      from public.song_requests
     where event_id = r.event_id
       and playback_status = 'in_queue';

    update public.song_requests
       set playback_status = 'in_queue',
           queue_position = v_next_position,
           queued_at = now()
     where id = p_song_request_id
     returning * into r;

    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
    values (r.event_id, p_actor_user_id, 'song_request.approved_and_queued', 'song_request', r.id,
            jsonb_build_object('coupons_required', r.coupons_required_snapshot));
    return r;
end;
$$;

-- Admin confirms collection of the required physical coupons and unlocks the
-- camera with a short-lived, one-time capture ticket.
create or replace function public.approve_selfie_authorization(
    p_authorization_id uuid,
    p_actor_user_id uuid,
    p_capture_token_hash text,
    p_token_expires_at timestamptz
)
returns public.selfie_authorizations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    a public.selfie_authorizations%rowtype;
    e public.events%rowtype;
    st public.students%rowtype;
begin
    select * into a from public.selfie_authorizations where id = p_authorization_id for update;
    if not found then raise exception 'Selfie authorization not found'; end if;

    select * into e from public.events where id = a.event_id for update;
    if e.status = 'archived' then raise exception 'Event is archived'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = a.event_id
           and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'verification_admin')
    ) then
        raise exception 'Insufficient permission to approve selfie capture' using errcode = '42501';
    end if;
    if a.status not in ('requested', 'expired', 'ready_for_capture') then
        raise exception 'Selfie authorization is not awaiting approval or re-authorization';
    end if;
    if a.status = 'ready_for_capture' and a.capture_token_expires_at > now() then
        raise exception 'The current capture ticket has not expired yet';
    end if;
    if p_capture_token_hash is null or p_capture_token_hash !~ '^[0-9a-f]{64}$'
       or p_token_expires_at is null or p_token_expires_at <= now() then
        raise exception 'Invalid or expired capture ticket';
    end if;

    select * into st
      from public.students
     where event_id = a.event_id
       and id = a.student_id
       for update;
    if not found then
        raise exception 'Student record not found';
    end if;
    if st.verification_status = 'rejected' then
        raise exception 'Student registration has been rejected';
    end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);

    if st.verification_status = 'pending' then
        update public.students
           set verification_status = 'verified',
               verified_by = p_actor_user_id,
               verified_at = now(),
               rejection_reason = null
         where id = st.id
         returning * into st;

        insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
        values (st.event_id, p_actor_user_id, 'student.verified', 'student', st.id,
                jsonb_build_object('verification_status', st.verification_status,
                                   'rejection_reason', st.rejection_reason));
    end if;

    update public.selfie_authorizations
       set status = 'ready_for_capture',
           coupon_received_at = coalesce(coupon_received_at, now()),
           coupon_received_by = coalesce(coupon_received_by, p_actor_user_id),
           approved_at = now(),
           approved_by = p_actor_user_id,
           capture_token_hash = p_capture_token_hash,
           capture_token_expires_at = p_token_expires_at,
           consumed_at = null,
           rejected_at = null,
           rejection_reason = null
     where id = p_authorization_id
     returning * into a;

    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
    values (a.event_id, p_actor_user_id, 'selfie_capture.authorized', 'selfie_authorization', a.id,
            jsonb_build_object('coupons_required', a.coupons_required_snapshot,
                               'token_expires_at', p_token_expires_at));
    return a;
end;
$$;

-- Called only after the server has confirmed the uploaded object exists in the
-- private storage bucket. The authorization ticket is consumed exactly once.
create or replace function public.complete_selfie_submission(
    p_authorization_id uuid,
    p_capture_token_hash text,
    p_storage_path text,
    p_image_mime_type text,
    p_image_size_bytes bigint
)
returns public.selfies
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    a public.selfie_authorizations%rowtype;
    v_selfie public.selfies%rowtype;
begin
    select * into a from public.selfie_authorizations where id = p_authorization_id for update;
    if not found then raise exception 'Selfie authorization not found'; end if;
    perform 1 from public.events where id = a.event_id for share;
    if a.status <> 'ready_for_capture' then raise exception 'Capture is not authorized'; end if;
    if a.capture_token_hash is distinct from p_capture_token_hash then
        raise exception 'Invalid capture ticket' using errcode = '42501';
    end if;
    if a.capture_token_expires_at <= now() then raise exception 'Capture ticket has expired'; end if;
    if not public.is_event_activity_open(a.event_id, 'selfie') then
        raise exception 'Selfie submissions are currently closed';
    end if;
    if p_storage_path is null or p_storage_path not like a.event_id::text || '/' || a.student_id::text || '/%' then
        raise exception 'Invalid selfie storage path';
    end if;
    if p_image_mime_type is null or p_image_mime_type not in ('image/jpeg', 'image/png', 'image/webp')
       or p_image_size_bytes is null or p_image_size_bytes not between 1 and 12582912 then
        raise exception 'Unsupported image type or size';
    end if;

    insert into public.selfies (
        event_id, student_id, storage_path, image_mime_type, image_size_bytes, status
    ) values (
        a.event_id, a.student_id, p_storage_path, p_image_mime_type, p_image_size_bytes, 'published'
    ) returning * into v_selfie;

    update public.selfie_authorizations
       set status = 'consumed',
           capture_token_hash = null,
           capture_token_expires_at = null,
           consumed_at = now()
     where id = p_authorization_id;

    insert into public.audit_logs(event_id, action, entity_type, entity_id, details)
    values (a.event_id, 'selfie.submitted', 'selfie', v_selfie.id,
            jsonb_build_object('student_id', a.student_id));
    return v_selfie;
end;
$$;

-- OTP verification itself is performed by Supabase Auth. This function checks
-- that the authenticated Supabase user has a confirmed matching phone number,
-- then records exactly one active vote per phone/event.
create or replace function public.cast_vote(
    p_event_id uuid,
    p_auth_user_id uuid,
    p_phone_e164 text,
    p_display_name text,
    p_selfie_id uuid
)
returns public.votes
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
    v_voter_id uuid;
    v_vote public.votes%rowtype;
    e public.events%rowtype;
    sf public.selfies%rowtype;
begin
    select * into e from public.events where id = p_event_id for share;
    if not found then raise exception 'Event not found'; end if;
    if not public.is_event_activity_open(p_event_id, 'voting') then
        raise exception 'Voting is currently closed';
    end if;
    if p_phone_e164 !~ '^\+[1-9][0-9]{7,14}$' then
        raise exception 'Invalid phone number';
    end if;
    if not exists (
        select 1 from auth.users u
         where u.id = p_auth_user_id
           and ltrim(coalesce(u.phone, ''), '+') = ltrim(p_phone_e164, '+')
           and u.phone_confirmed_at is not null
    ) then
        raise exception 'A verified matching phone session is required' using errcode = '42501';
    end if;
    select * into sf
      from public.selfies
     where event_id = p_event_id and id = p_selfie_id
     for share;
    if not found or sf.status <> 'published' then
        raise exception 'This selfie is not eligible for voting';
    end if;

    insert into public.voters as existing(event_id, auth_user_id, phone_e164, display_name, verified_at)
    values (p_event_id, p_auth_user_id, p_phone_e164, p_display_name, now())
    on conflict (event_id, phone_e164)
    do update set
        display_name = excluded.display_name,
        verified_at = excluded.verified_at
    where existing.auth_user_id = excluded.auth_user_id
    returning id into v_voter_id;

    if v_voter_id is null then
        raise exception 'This phone number is already associated with another voting identity';
    end if;

    insert into public.votes(event_id, voter_id, selfie_id)
    values (p_event_id, v_voter_id, p_selfie_id)
    returning * into v_vote;

    insert into public.audit_logs(event_id, action, entity_type, entity_id, details)
    values (p_event_id, 'vote.cast', 'vote', v_vote.id,
            jsonb_build_object('selfie_id', p_selfie_id));
    return v_vote;
end;
$$;

create or replace function public.mark_song_currently_playing(
    p_song_request_id uuid,
    p_actor_user_id uuid
)
returns public.song_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    r public.song_requests%rowtype;
    v_event_id uuid;
begin
    select event_id into v_event_id from public.song_requests where id = p_song_request_id;
    if not found then raise exception 'Song request not found'; end if;
    perform 1 from public.events where id = v_event_id for update;
    if exists (select 1 from public.events where id = v_event_id and status = 'archived') then
        raise exception 'Event is archived';
    end if;
    select * into r from public.song_requests where id = p_song_request_id for update;
    if not found then raise exception 'Song request not found'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = r.event_id and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'dj_operator')
    ) then raise exception 'Insufficient DJ permission' using errcode = '42501'; end if;
    if r.playback_status <> 'in_queue' then raise exception 'Song is not in the queue'; end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);
    update public.song_requests
       set playback_status = 'currently_playing',
           queue_position = null,
           currently_playing_at = now()
     where id = p_song_request_id
     returning * into r;

    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id)
    values (r.event_id, p_actor_user_id, 'song.started', 'song_request', r.id);
    return r;
end;
$$;

create or replace function public.mark_song_played(
    p_song_request_id uuid,
    p_actor_user_id uuid
)
returns public.song_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    r public.song_requests%rowtype;
    v_event_id uuid;
begin
    select event_id into v_event_id from public.song_requests where id = p_song_request_id;
    if not found then raise exception 'Song request not found'; end if;
    perform 1 from public.events where id = v_event_id for update;
    if exists (select 1 from public.events where id = v_event_id and status = 'archived') then
        raise exception 'Event is archived';
    end if;
    select * into r from public.song_requests where id = p_song_request_id for update;
    if not found then raise exception 'Song request not found'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = r.event_id and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'dj_operator')
    ) then raise exception 'Insufficient DJ permission' using errcode = '42501'; end if;
    if r.playback_status <> 'currently_playing' then raise exception 'Song is not currently playing'; end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);
    update public.song_requests set playback_status = 'played', played_at = now()
     where id = p_song_request_id returning * into r;
    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id)
    values (r.event_id, p_actor_user_id, 'song.played', 'song_request', r.id);
    return r;
end;
$$;

create or replace function public.skip_song_request(
    p_song_request_id uuid,
    p_actor_user_id uuid,
    p_reason text default null
)
returns public.song_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    r public.song_requests%rowtype;
    v_event_id uuid;
begin
    select event_id into v_event_id from public.song_requests where id = p_song_request_id;
    if not found then raise exception 'Song request not found'; end if;
    perform 1 from public.events where id = v_event_id for update;
    if exists (select 1 from public.events where id = v_event_id and status = 'archived') then
        raise exception 'Event is archived';
    end if;
    select * into r from public.song_requests where id = p_song_request_id for update;
    if not found then raise exception 'Song request not found'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = r.event_id and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'dj_operator')
    ) then raise exception 'Insufficient DJ permission' using errcode = '42501'; end if;
    if r.playback_status not in ('in_queue', 'currently_playing') then
        raise exception 'Only queued or currently playing songs can be skipped';
    end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);
    update public.song_requests
       set playback_status = 'skipped',
           queue_position = null,
           rejection_reason = coalesce(nullif(btrim(p_reason), ''), rejection_reason)
     where id = p_song_request_id
     returning * into r;
    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
    values (r.event_id, p_actor_user_id, 'song.skipped', 'song_request', r.id,
            jsonb_build_object('reason', p_reason));
    return r;
end;
$$;

create or replace function public.reject_song_request(
    p_song_request_id uuid,
    p_actor_user_id uuid,
    p_reason text
)
returns public.song_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    r public.song_requests%rowtype;
    v_event_id uuid;
begin
    select event_id into v_event_id from public.song_requests where id = p_song_request_id;
    if not found then raise exception 'Song request not found'; end if;
    perform 1 from public.events where id = v_event_id for update;
    if exists (select 1 from public.events where id = v_event_id and status = 'archived') then
        raise exception 'Event is archived';
    end if;
    select * into r from public.song_requests where id = p_song_request_id for update;
    if not found then raise exception 'Song request not found'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = r.event_id and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'verification_admin', 'dj_operator')
    ) then raise exception 'Insufficient permission to reject song requests' using errcode = '42501'; end if;
    if r.playback_status in ('currently_playing', 'played') then
        raise exception 'A song that is playing or already played cannot be rejected';
    end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);
    update public.song_requests
       set approval_status = 'rejected',
           playback_status = 'not_queued',
           queue_position = null,
           rejection_reason = nullif(btrim(p_reason), '')
     where id = p_song_request_id
     returning * into r;
    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
    values (r.event_id, p_actor_user_id, 'song.rejected', 'song_request', r.id,
            jsonb_build_object('reason', p_reason));
    return r;
end;
$$;

-- Reorder by passing the complete ordered list of currently queued request IDs.
-- Event-row locking serializes concurrent queue edits and avoids position collisions.
create or replace function public.reorder_song_queue(
    p_event_id uuid,
    p_ordered_song_request_ids uuid[],
    p_actor_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_queue_count integer;
    v_input_count integer;
    v_distinct_count integer;
    v_event_status public.event_status;
begin
    select status into v_event_status from public.events where id = p_event_id for update;
    if not found then raise exception 'Event not found'; end if;
    if v_event_status = 'archived' then raise exception 'Event is archived'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = p_event_id and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'dj_operator')
    ) then raise exception 'Insufficient DJ permission' using errcode = '42501'; end if;

    select count(*) into v_queue_count
      from public.song_requests
     where event_id = p_event_id and playback_status = 'in_queue';
    v_input_count := coalesce(cardinality(p_ordered_song_request_ids), 0);
    select count(distinct id) into v_distinct_count
      from unnest(coalesce(p_ordered_song_request_ids, '{}'::uuid[])) as u(id);

    if v_input_count <> v_queue_count or v_distinct_count <> v_queue_count then
        raise exception 'Pass every queued song exactly once';
    end if;
    if exists (
        select 1
          from unnest(coalesce(p_ordered_song_request_ids, '{}'::uuid[])) as x(id)
          left join public.song_requests s
            on s.id = x.id and s.event_id = p_event_id and s.playback_status = 'in_queue'
         where s.id is null
    ) then
        raise exception 'Queue contains an invalid song request';
    end if;

    perform set_config('app.actor_user_id', p_actor_user_id::text, true);
    update public.song_requests
       set queue_position = queue_position + 1000000000000
     where event_id = p_event_id and playback_status = 'in_queue';

    update public.song_requests s
       set queue_position = ordered.song_id_position * 1024
      from (
          select id, ordinality as song_id_position
            from unnest(coalesce(p_ordered_song_request_ids, '{}'::uuid[]))
                 with ordinality as u(id, ordinality)
      ) ordered
     where s.event_id = p_event_id
       and s.id = ordered.id
       and s.playback_status = 'in_queue';

    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, details)
    values (p_event_id, p_actor_user_id, 'song_queue.reordered', 'song_queue',
            jsonb_build_object('song_request_ids', p_ordered_song_request_ids));
end;
$$;

create or replace function public.moderate_remove_selfie(
    p_selfie_id uuid,
    p_actor_user_id uuid,
    p_reason text
)
returns public.selfies
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    sf public.selfies%rowtype;
    v_deleted_winners integer := 0;
begin
    select * into sf from public.selfies where id = p_selfie_id for update;
    if not found then raise exception 'Selfie not found'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = sf.event_id and ar.user_id = p_actor_user_id
           and ar.role in ('super_admin', 'moderator')
    ) then raise exception 'Insufficient moderation permission' using errcode = '42501'; end if;
    if sf.status = 'removed' then return sf; end if;

    update public.selfies
       set status = 'removed', removed_at = now(), removed_by = p_actor_user_id,
           removal_reason = nullif(btrim(p_reason), '')
     where id = p_selfie_id
     returning * into sf;

    -- If results had already been finalized, invalidate the snapshot because
    -- removing this contestant changes the eligible top-five calculation.
    delete from public.event_winners where event_id = sf.event_id;
    get diagnostics v_deleted_winners = row_count;

    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, entity_id, details)
    values (sf.event_id, p_actor_user_id, 'selfie.removed', 'selfie', sf.id,
            jsonb_build_object('reason', p_reason, 'winner_snapshot_invalidated', v_deleted_winners > 0));
    return sf;
end;
$$;

-- Snapshot the five highest-voted published selfies after voting closes.
-- Tie-break order: vote count DESC, earlier submission ASC, selfie UUID ASC.
create or replace function public.finalize_event_winners(
    p_event_id uuid,
    p_actor_user_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    e public.events%rowtype;
    v_inserted integer;
    v_now timestamptz := now();
begin
    select * into e from public.events where id = p_event_id for update;
    if not found then raise exception 'Event not found'; end if;
    if e.status = 'draft' then raise exception 'Activate the event before finalizing winners'; end if;
    if not exists (
        select 1 from public.event_admin_roles ar
         where ar.event_id = p_event_id and ar.user_id = p_actor_user_id
           and ar.role = 'super_admin'
    ) then raise exception 'Only a super admin can finalize winners' using errcode = '42501'; end if;

    if e.status <> 'archived' then
        if e.voting_control_mode = 'manual' and e.voting_manual_open then
            raise exception 'Close voting before finalizing winners';
        elsif e.voting_control_mode = 'scheduled'
              and v_now < e.voting_closes_at then
            raise exception 'Wait until the scheduled voting window closes';
        end if;
    end if;

    if exists (select 1 from public.event_winners w where w.event_id = p_event_id) then
        raise exception 'Winners have already been finalized';
    end if;

    insert into public.event_winners(
        event_id, place, selfie_id, vote_count_snapshot, finalized_by, finalized_at
    )
    select
        p_event_id,
        row_number() over (order by l.vote_count desc, l.submitted_at asc, l.selfie_id asc)::smallint,
        l.selfie_id,
        l.vote_count,
        p_actor_user_id,
        v_now
    from public.event_leaderboard l
    where l.event_id = p_event_id
    order by l.vote_count desc, l.submitted_at asc, l.selfie_id asc
    limit 5;

    get diagnostics v_inserted = row_count;
    insert into public.audit_logs(event_id, actor_user_id, action, entity_type, details)
    values (p_event_id, p_actor_user_id, 'event.winners_finalized', 'event_winners',
            jsonb_build_object('winner_count', v_inserted));
    return v_inserted;
end;
$$;

commit;
