-- Campus Fest App — migration 0002
-- Indexes, updated_at/status-history/moderation triggers, and read models.

begin;

-- High-value lookup and uniqueness indexes.
create index events_status_idx on public.events(status);
create index event_admin_roles_user_idx on public.event_admin_roles(user_id, event_id);
create index students_event_verification_idx on public.students(event_id, verification_status, created_at);
create unique index students_event_roll_number_uq
    on public.students(event_id, lower(btrim(roll_number)));
create index students_event_phone_idx on public.students(event_id, phone_e164);

create index student_sessions_student_idx on public.student_sessions(event_id, student_id);
create index student_sessions_active_expiry_idx
    on public.student_sessions(expires_at)
    where revoked_at is null;

create index song_requests_student_idx on public.song_requests(event_id, student_id, submitted_at desc);
create index song_requests_approval_idx on public.song_requests(event_id, approval_status, submitted_at);
create index song_requests_queue_idx
    on public.song_requests(event_id, queue_position)
    where playback_status = 'in_queue';
create unique index song_requests_queue_position_uq
    on public.song_requests(event_id, queue_position)
    where queue_position is not null;
create unique index song_requests_one_current_per_event_uq
    on public.song_requests(event_id)
    where playback_status = 'currently_playing';
create index song_history_request_idx
    on public.song_request_status_history(event_id, song_request_id, changed_at desc);

create index selfie_authorizations_status_idx
    on public.selfie_authorizations(event_id, status, created_at);
create index selfies_public_gallery_idx
    on public.selfies(event_id, submitted_at desc)
    where status = 'published';
create index selfies_student_idx on public.selfies(event_id, student_id);

create index voters_event_idx on public.voters(event_id, verified_at desc);
create unique index votes_one_active_vote_per_voter_uq
    on public.votes(event_id, voter_id)
    where status = 'cast';
create index votes_active_selfie_tally_idx
    on public.votes(event_id, selfie_id)
    where status = 'cast';
create index event_winners_event_idx on public.event_winners(event_id, place);
create index audit_logs_event_created_idx on public.audit_logs(event_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs(event_id, entity_type, entity_id);

-- Generic updated_at trigger.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

create trigger events_set_updated_at
before update on public.events
for each row execute function public.set_updated_at();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger students_set_updated_at
before update on public.students
for each row execute function public.set_updated_at();

create trigger song_requests_set_updated_at
before update on public.song_requests
for each row execute function public.set_updated_at();

create trigger selfie_authorizations_set_updated_at
before update on public.selfie_authorizations
for each row execute function public.set_updated_at();

-- Keep a durable history of student-visible song state changes.
create or replace function public.log_song_request_state_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_actor uuid;
begin
    v_actor := nullif(current_setting('app.actor_user_id', true), '')::uuid;

    if tg_op = 'INSERT' then
        insert into public.song_request_status_history (
            event_id, song_request_id,
            from_approval_status, to_approval_status,
            from_playback_status, to_playback_status,
            actor_user_id, note
        ) values (
            new.event_id, new.id,
            null, new.approval_status,
            null, new.playback_status,
            v_actor, 'Request submitted'
        );
        return new;
    end if;

    if old.approval_status is distinct from new.approval_status
       or old.playback_status is distinct from new.playback_status then
        insert into public.song_request_status_history (
            event_id, song_request_id,
            from_approval_status, to_approval_status,
            from_playback_status, to_playback_status,
            actor_user_id, note
        ) values (
            new.event_id, new.id,
            old.approval_status, new.approval_status,
            old.playback_status, new.playback_status,
            v_actor, null
        );
    end if;
    return new;
end;
$$;

create trigger song_requests_log_state
 after insert or update of approval_status, playback_status
 on public.song_requests
 for each row execute function public.log_song_request_state_change();

-- If a selfie is removed, void its active votes. The voter can then cast a new
-- vote for another published selfie. The old vote remains in the audit trail.
create or replace function public.void_votes_when_selfie_removed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if old.status = 'published' and new.status = 'removed' then
        update public.votes
           set status = 'voided',
               voided_at = now(),
               voided_by = new.removed_by,
               void_reason = coalesce(new.removal_reason, 'Selfie removed by moderator')
         where event_id = new.event_id
           and selfie_id = new.id
           and status = 'cast';
    end if;
    return new;
end;
$$;

create trigger selfies_void_votes_after_removal
 after update of status on public.selfies
 for each row execute function public.void_votes_when_selfie_removed();

-- Public gallery read model. The API signs storage URLs; do not expose storage paths
-- as permanent public URLs and do not return student phone/roll-number data.
create or replace view public.public_gallery
with (security_invoker = true)
as
select
    sf.id as selfie_id,
    sf.event_id,
    st.full_name as contestant_name,
    st.class_name,
    sf.storage_path,
    sf.submitted_at
from public.selfies sf
join public.students st
  on st.event_id = sf.event_id and st.id = sf.student_id
where sf.status = 'published';

-- Current leaderboard includes only published selfies and non-voided votes.
-- Stable tie-break: earlier selfie submission wins the tie, then UUID order.
create or replace view public.event_leaderboard
with (security_invoker = true)
as
with tally as (
    select
        sf.event_id,
        sf.id as selfie_id,
        st.full_name as contestant_name,
        st.class_name,
        sf.submitted_at,
        count(v.id)::integer as vote_count
    from public.selfies sf
    join public.students st
      on st.event_id = sf.event_id and st.id = sf.student_id
    left join public.votes v
      on v.event_id = sf.event_id
     and v.selfie_id = sf.id
     and v.status = 'cast'
    where sf.status = 'published'
    group by sf.event_id, sf.id, st.full_name, st.class_name, sf.submitted_at
)
select
    event_id,
    selfie_id,
    contestant_name,
    class_name,
    vote_count,
    submitted_at,
    row_number() over (
        partition by event_id
        order by vote_count desc, submitted_at asc, selfie_id asc
    )::integer as rank_position
from tally;

commit;
