-- Campus Fest App — migration 0004
-- Lock table access to server-side routes. No anon/authenticated table policies
-- are intentionally created in this starter security model.

begin;

grant usage on schema public to service_role;

alter table public.events enable row level security;
alter table public.profiles enable row level security;
alter table public.event_admin_roles enable row level security;
alter table public.students enable row level security;
alter table public.student_sessions enable row level security;
alter table public.song_requests enable row level security;
alter table public.song_request_status_history enable row level security;
alter table public.selfie_authorizations enable row level security;
alter table public.selfies enable row level security;
alter table public.voters enable row level security;
alter table public.votes enable row level security;
alter table public.event_winners enable row level security;
alter table public.audit_logs enable row level security;

-- Remove direct browser access. The Next.js server uses service_role only after
-- verifying Supabase Auth sessions / student session tokens and application roles.
revoke all on table
    public.events,
    public.profiles,
    public.event_admin_roles,
    public.students,
    public.student_sessions,
    public.song_requests,
    public.song_request_status_history,
    public.selfie_authorizations,
    public.selfies,
    public.voters,
    public.votes,
    public.event_winners,
    public.audit_logs
from anon, authenticated;

grant all on table
    public.events,
    public.profiles,
    public.event_admin_roles,
    public.students,
    public.student_sessions,
    public.song_requests,
    public.song_request_status_history,
    public.selfie_authorizations,
    public.selfies,
    public.voters,
    public.votes,
    public.event_winners,
    public.audit_logs
to service_role;

revoke all on table public.public_gallery, public.event_leaderboard from anon, authenticated;
grant select on table public.public_gallery, public.event_leaderboard to service_role;

-- Explicitly limit privileged workflow functions to service_role. The API must
-- authenticate the real caller and pass that user's UUID to the role-checking RPC.
revoke all on function public.is_event_activity_open(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.verify_student_identity(uuid, uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.approve_song_request(uuid, uuid) from public, anon, authenticated;
revoke all on function public.approve_selfie_authorization(uuid, uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.complete_selfie_submission(uuid, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public.cast_vote(uuid, uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.mark_song_currently_playing(uuid, uuid) from public, anon, authenticated;
revoke all on function public.mark_song_played(uuid, uuid) from public, anon, authenticated;
revoke all on function public.skip_song_request(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.reject_song_request(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.reorder_song_queue(uuid, uuid[], uuid) from public, anon, authenticated;
revoke all on function public.moderate_remove_selfie(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.finalize_event_winners(uuid, uuid) from public, anon, authenticated;

grant execute on function public.is_event_activity_open(uuid, text, timestamptz) to service_role;
grant execute on function public.verify_student_identity(uuid, uuid, boolean, text) to service_role;
grant execute on function public.approve_song_request(uuid, uuid) to service_role;
grant execute on function public.approve_selfie_authorization(uuid, uuid, text, timestamptz) to service_role;
grant execute on function public.complete_selfie_submission(uuid, text, text, text, bigint) to service_role;
grant execute on function public.cast_vote(uuid, uuid, text, text, uuid) to service_role;
grant execute on function public.mark_song_currently_playing(uuid, uuid) to service_role;
grant execute on function public.mark_song_played(uuid, uuid) to service_role;
grant execute on function public.skip_song_request(uuid, uuid, text) to service_role;
grant execute on function public.reject_song_request(uuid, uuid, text) to service_role;
grant execute on function public.reorder_song_queue(uuid, uuid[], uuid) to service_role;
grant execute on function public.moderate_remove_selfie(uuid, uuid, text) to service_role;
grant execute on function public.finalize_event_winners(uuid, uuid) to service_role;

commit;
