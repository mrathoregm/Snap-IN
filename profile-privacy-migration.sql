-- Snap-IN: field-by-field profile privacy and full-screen profile photo support.
-- Public/private profile values are separated into two RLS-protected data tables.
-- All exposed views use SECURITY INVOKER; no profile view bypasses RLS.

begin;

alter table public.profiles
  add column if not exists privacy_settings jsonb not null
  default '{"full_name":"private","date_of_birth":"private","status":"private","bio":"private","location":"private","phone_number":"private","profile_picture":"private","member_since":"private"}'::jsonb;

update public.profiles
set privacy_settings = case
  when coalesce(is_private, true) then
    '{"full_name":"private","date_of_birth":"private","status":"private","bio":"private","location":"private","phone_number":"private","profile_picture":"private","member_since":"private"}'::jsonb
  else
    '{"full_name":"public","date_of_birth":"private","status":"public","bio":"public","location":"public","phone_number":"private","profile_picture":"public","member_since":"public"}'::jsonb
end;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.profile_public_data (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  username text,
  display_name text,
  first_name text,
  last_name text,
  date_of_birth date,
  status text,
  bio text,
  profile_picture_url text,
  avatar_url text,
  is_private boolean not null default true,
  location text,
  created_at timestamptz,
  phone_number text,
  custom_details jsonb not null default '[]'::jsonb
);

alter table public.profile_public_data add column if not exists phone_number text;

create table if not exists public.profile_private_data (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text,
  first_name text,
  last_name text,
  date_of_birth date,
  status text,
  bio text,
  profile_picture_url text,
  avatar_url text,
  location text,
  created_at timestamptz,
  phone_number text,
  custom_details jsonb not null default '[]'::jsonb
);

alter table public.profile_public_data enable row level security;
alter table public.profile_private_data enable row level security;
revoke all on public.profile_public_data from public, anon, authenticated;
revoke all on public.profile_private_data from public, anon, authenticated;
grant select on public.profile_public_data to authenticated;
grant select on public.profile_private_data to authenticated;

drop policy if exists snapin_profile_public_data_read on public.profile_public_data;
create policy snapin_profile_public_data_read
on public.profile_public_data for select to authenticated
using ((select auth.uid()) is not null);

drop policy if exists snapin_profile_private_data_read on public.profile_private_data;
create policy snapin_profile_private_data_read
on public.profile_private_data for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.sender_id = (select auth.uid()) and fr.receiver_id = profile_private_data.user_id)
        or (fr.receiver_id = (select auth.uid()) and fr.sender_id = profile_private_data.user_id)
      )
  )
);

create or replace function private.sync_profile_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profile_public_data (
    user_id, username, display_name, first_name, last_name, date_of_birth,
    status, bio, profile_picture_url, avatar_url, is_private, location,
    created_at, phone_number, custom_details
  )
  values (
    new.id,
    new.username,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'public' then new.display_name else null end,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'public' then new.first_name else null end,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'public' then new.last_name else null end,
    case when coalesce(new.privacy_settings->>'date_of_birth','private') = 'public' then new.date_of_birth else null end,
    case when coalesce(new.privacy_settings->>'status','private') = 'public' then new.status else null end,
    case when coalesce(new.privacy_settings->>'bio','private') = 'public' then new.bio else null end,
    case when coalesce(new.privacy_settings->>'profile_picture','private') = 'public' then new.profile_picture_url else null end,
    case when coalesce(new.privacy_settings->>'profile_picture','private') = 'public' then new.avatar_url else null end,
    coalesce(new.is_private, true),
    case when coalesce(new.privacy_settings->>'location','private') = 'public' then new.location else null end,
    case when coalesce(new.privacy_settings->>'member_since','private') = 'public' then new.created_at else null end,
    case when coalesce(new.privacy_settings->>'phone_number','private') = 'public' then new.phone_number else null end,
    (
      select coalesce(jsonb_agg(d.item order by d.ordinality), '[]'::jsonb)
      from jsonb_array_elements(coalesce(new.custom_details, '[]'::jsonb))
           with ordinality as d(item, ordinality)
      where coalesce(d.item->>'visibility',
        case when d.item->>'visible' = 'false' then 'private' else 'public' end) = 'public'
    )
  )
  on conflict (user_id) do update set
    username = excluded.username,
    display_name = excluded.display_name,
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    date_of_birth = excluded.date_of_birth,
    status = excluded.status,
    bio = excluded.bio,
    profile_picture_url = excluded.profile_picture_url,
    avatar_url = excluded.avatar_url,
    is_private = excluded.is_private,
    location = excluded.location,
    created_at = excluded.created_at,
    phone_number = excluded.phone_number,
    custom_details = excluded.custom_details;

  insert into public.profile_private_data (
    user_id, display_name, first_name, last_name, date_of_birth, status,
    bio, profile_picture_url, avatar_url, location, created_at, phone_number,
    custom_details
  )
  values (
    new.id,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'private' then new.display_name else null end,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'private' then new.first_name else null end,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'private' then new.last_name else null end,
    case when coalesce(new.privacy_settings->>'date_of_birth','private') = 'private' then new.date_of_birth else null end,
    case when coalesce(new.privacy_settings->>'status','private') = 'private' then new.status else null end,
    case when coalesce(new.privacy_settings->>'bio','private') = 'private' then new.bio else null end,
    case when coalesce(new.privacy_settings->>'profile_picture','private') = 'private' then new.profile_picture_url else null end,
    case when coalesce(new.privacy_settings->>'profile_picture','private') = 'private' then new.avatar_url else null end,
    case when coalesce(new.privacy_settings->>'location','private') = 'private' then new.location else null end,
    case when coalesce(new.privacy_settings->>'member_since','private') = 'private' then new.created_at else null end,
    case when coalesce(new.privacy_settings->>'phone_number','private') = 'private' then new.phone_number else null end,
    (
      select coalesce(jsonb_agg(d.item order by d.ordinality), '[]'::jsonb)
      from jsonb_array_elements(coalesce(new.custom_details, '[]'::jsonb))
           with ordinality as d(item, ordinality)
      where d.item->>'visibility' = 'private'
        and coalesce((d.item->>'visible')::boolean, true) = true
    )
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    date_of_birth = excluded.date_of_birth,
    status = excluded.status,
    bio = excluded.bio,
    profile_picture_url = excluded.profile_picture_url,
    avatar_url = excluded.avatar_url,
    location = excluded.location,
    created_at = excluded.created_at,
    phone_number = excluded.phone_number,
    custom_details = excluded.custom_details;

  return new;
end;
$$;

revoke all on function private.sync_profile_visibility() from public, anon, authenticated;
drop trigger if exists snapin_sync_profile_visibility on public.profiles;
create trigger snapin_sync_profile_visibility
after insert or update on public.profiles
for each row execute function private.sync_profile_visibility();

-- Backfill the two RLS-protected profile data tables for all existing accounts.
update public.profiles set privacy_settings = privacy_settings;

-- Replace the earlier broad profile SELECT policies with presence-only access.
drop policy if exists snapin_profiles_directory_select on public.profiles;
drop policy if exists snapin_profiles_select on public.profiles;
drop policy if exists snapin_profiles_presence_select on public.profiles;
create policy snapin_profiles_presence_select
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.sender_id = (select auth.uid()) and fr.receiver_id = profiles.id)
        or (fr.receiver_id = (select auth.uid()) and fr.sender_id = profiles.id)
      )
  )
);

-- Base profiles table exposes only the presence fields used by the app.
revoke select on table public.profiles from public, anon, authenticated;
do $$
declare
  granted_columns text;
begin
  select string_agg(format('%I', column_name), ', ')
    into granted_columns
  from information_schema.column_privileges
  where table_schema = 'public'
    and table_name = 'profiles'
    and grantee = 'authenticated'
    and privilege_type = 'SELECT';
  if granted_columns is not null then
    execute format('revoke select (%s) on table public.profiles from authenticated', granted_columns);
  end if;
end
$$;
grant select (id, is_online, last_seen_at) on table public.profiles to authenticated;

create or replace view public.public_profiles
with (security_barrier = true, security_invoker = true)
as
select
  pub.user_id as id,
  pub.username,
  coalesce(pub.display_name, priv.display_name) as display_name,
  coalesce(pub.first_name, priv.first_name) as first_name,
  coalesce(pub.last_name, priv.last_name) as last_name,
  coalesce(pub.status, priv.status) as status,
  coalesce(pub.bio, priv.bio) as bio,
  coalesce(pub.profile_picture_url, priv.profile_picture_url) as profile_picture_url,
  pub.is_private,
  coalesce(pub.avatar_url, priv.avatar_url) as avatar_url,
  coalesce(pub.location, priv.location) as location,
  coalesce(pub.created_at, priv.created_at) as created_at,
  coalesce(pub.custom_details, '[]'::jsonb) || coalesce(priv.custom_details, '[]'::jsonb) as custom_details,
  p.is_online,
  p.last_seen_at,
  coalesce(pub.date_of_birth, priv.date_of_birth) as date_of_birth,
  coalesce(pub.phone_number, priv.phone_number) as phone_number
from public.profile_public_data pub
left join public.profile_private_data priv on priv.user_id = pub.user_id
left join public.profiles p on p.id = pub.user_id;

revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated;

create or replace view public.user_directory
with (security_barrier = true, security_invoker = true)
as
select
  pub.user_id as id,
  pub.username,
  coalesce(pub.display_name, priv.display_name) as display_name,
  coalesce(pub.first_name, priv.first_name) as first_name,
  coalesce(pub.last_name, priv.last_name) as last_name,
  coalesce(pub.location, priv.location) as location,
  coalesce(pub.created_at, priv.created_at) as created_at,
  coalesce(pub.profile_picture_url, priv.profile_picture_url) as profile_picture_url,
  coalesce(pub.avatar_url, priv.avatar_url) as avatar_url
from public.profile_public_data pub
left join public.profile_private_data priv on priv.user_id = pub.user_id;

revoke all on public.user_directory from public, anon;
grant select on public.user_directory to authenticated;

create or replace view public.friend_presence
with (security_barrier = true, security_invoker = true)
as
select p.id, p.is_online, p.last_seen_at
from public.profiles p
where p.id = (select auth.uid())
   or exists (
     select 1 from public.friend_requests fr
     where fr.status = 'accepted'
       and (
         (fr.sender_id = (select auth.uid()) and fr.receiver_id = p.id)
         or (fr.receiver_id = (select auth.uid()) and fr.sender_id = p.id)
       )
   );

revoke all on public.friend_presence from public, anon;
grant select on public.friend_presence to authenticated;

commit;
