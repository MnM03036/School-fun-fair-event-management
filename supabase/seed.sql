-- Bootstrap seed for Fun Fair — Hillgreen High School and Jr. College
-- Run after applying migrations 0001 through 0004.
-- Also create a private Storage bucket named "event-selfies" in Supabase Storage.

insert into public.events (
    name,
    slug,
    college_name,
    timezone,
    status,
    song_control_mode,
    song_manual_open,
    selfie_control_mode,
    selfie_manual_open,
    voting_control_mode,
    voting_manual_open,
    song_coupon_cost,
    selfie_coupon_cost,
    contest_title
) values (
    'Fun Fair',
    'fun-fair',
    'Hillgreen High School and Jr. College',
    'Asia/Kolkata',
    'live',
    'manual',
    true,
    'manual',
    true,
    'manual',
    true,
    1,
    2,
    'Fun Fair Selfie Contest'
)
on conflict (slug) do nothing;

-- After creating your first admin user in Supabase Auth (Email + Password),
-- replace the two placeholders below and execute:
--
-- insert into public.profiles (user_id, display_name)
-- values ('REPLACE_WITH_AUTH_USER_UUID'::uuid, 'Super Admin')
-- on conflict (user_id) do update set display_name = excluded.display_name;
--
-- insert into public.event_admin_roles (event_id, user_id, role, granted_by)
-- select e.id, 'REPLACE_WITH_AUTH_USER_UUID'::uuid, 'super_admin', 'REPLACE_WITH_AUTH_USER_UUID'::uuid
-- from public.events e
-- where e.slug = 'fun-fair'
-- on conflict (event_id, user_id, role) do nothing;
