-- Add support for making the mobile number Public as well as Private.
begin;

alter table public.profile_public_data
  add column if not exists phone_number text;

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

commit;
