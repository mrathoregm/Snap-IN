-- Snap-IN: field-by-field profile privacy and full-screen profile photo support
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

create or replace view public.public_profiles
with (security_barrier = true, security_invoker = false)
as
select
  p.id,
  p.username,
  case when access.can_view_private or coalesce(p.privacy_settings->>'full_name','private') = 'public' then p.display_name else null end as display_name,
  case when access.can_view_private or coalesce(p.privacy_settings->>'full_name','private') = 'public' then p.first_name else null end as first_name,
  case when access.can_view_private or coalesce(p.privacy_settings->>'full_name','private') = 'public' then p.last_name else null end as last_name,
  case when access.can_view_private or coalesce(p.privacy_settings->>'status','private') = 'public' then p.status else null end as status,
  case when access.can_view_private or coalesce(p.privacy_settings->>'bio','private') = 'public' then p.bio else null end as bio,
  case when access.can_view_private or coalesce(p.privacy_settings->>'profile_picture','private') = 'public' then p.profile_picture_url else null end as profile_picture_url,
  p.is_private,
  case when access.can_view_private or coalesce(p.privacy_settings->>'profile_picture','private') = 'public' then p.avatar_url else null end as avatar_url,
  case when access.can_view_private or coalesce(p.privacy_settings->>'location','private') = 'public' then p.location else null end as location,
  case when access.can_view_private or coalesce(p.privacy_settings->>'member_since','private') = 'public' then p.created_at else null end as created_at,
  (select coalesce(jsonb_agg(d.item), '[]'::jsonb)
   from jsonb_array_elements(coalesce(p.custom_details, '[]'::jsonb)) as d(item)
   where d.item->>'visibility' = 'public'
      or (access.can_view_private and d.item->>'visibility' = 'private')
      or (d.item->>'visibility' is null and coalesce((d.item->>'visible')::boolean, true) = true)
  ) as custom_details,
  case when access.can_view_private then p.is_online else null end as is_online,
  case when access.can_view_private then p.last_seen_at else null end as last_seen_at,
  case when access.can_view_private or coalesce(p.privacy_settings->>'date_of_birth','private') = 'public' then p.date_of_birth else null end as date_of_birth,
  case when access.can_view_private or coalesce(p.privacy_settings->>'phone_number','private') = 'public' then p.phone_number else null end as phone_number
from public.profiles p
cross join lateral (
  select (
    p.id = (select auth.uid())
    or exists (
      select 1 from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = (select auth.uid()) and fr.receiver_id = p.id)
          or (fr.receiver_id = (select auth.uid()) and fr.sender_id = p.id)
        )
    )
  ) as can_view_private
) access
where (select auth.uid()) is not null;

revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated;

create or replace view public.user_directory
with (security_barrier = true, security_invoker = false)
as
select
  p.id,
  p.username,
  case when access.can_view_private or coalesce(p.privacy_settings->>'full_name','private') = 'public' then p.display_name else null end as display_name,
  case when access.can_view_private or coalesce(p.privacy_settings->>'full_name','private') = 'public' then p.first_name else null end as first_name,
  case when access.can_view_private or coalesce(p.privacy_settings->>'full_name','private') = 'public' then p.last_name else null end as last_name,
  case when access.can_view_private or coalesce(p.privacy_settings->>'location','private') = 'public' then p.location else null end as location,
  case when access.can_view_private or coalesce(p.privacy_settings->>'member_since','private') = 'public' then p.created_at else null end as created_at,
  case when access.can_view_private or coalesce(p.privacy_settings->>'profile_picture','private') = 'public' then p.profile_picture_url else null end as profile_picture_url,
  case when access.can_view_private or coalesce(p.privacy_settings->>'profile_picture','private') = 'public' then p.avatar_url else null end as avatar_url
from public.profiles p
cross join lateral (
  select (
    p.id = (select auth.uid())
    or exists (
      select 1 from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = (select auth.uid()) and fr.receiver_id = p.id)
          or (fr.receiver_id = (select auth.uid()) and fr.sender_id = p.id)
        )
    )
  ) as can_view_private
) access
where (select auth.uid()) is not null;

revoke all on public.user_directory from public, anon;
grant select on public.user_directory to authenticated;

create or replace view public.friend_presence
with (security_barrier = true, security_invoker = false)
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

-- Keep direct profile reads limited to the ID used by own-row UPDATE operations.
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
grant select (id) on table public.profiles to authenticated;

commit;
