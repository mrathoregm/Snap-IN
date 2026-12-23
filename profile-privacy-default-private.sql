-- Snap-IN: make every profile field Private by default, including Username.
-- Run after profile-privacy-migration.sql and profile-public-phone-privacy.sql.
-- Private values stay in the RLS-protected profile_private_data table.
-- A Private username is hidden from username search; account login still uses profiles.username.

alter table public.profile_private_data add column if not exists username text;

alter table public.profiles
  alter column privacy_settings set default '{"username":"private","full_name":"private","date_of_birth":"private","status":"private","bio":"private","location":"private","phone_number":"private","profile_picture":"private","member_since":"private"}'::jsonb;

do $block$
declare
  fn text := pg_get_functiondef('private.sync_profile_visibility()'::regprocedure);
begin
  fn := replace(
    fn,
    $old$    new.username,$old$,
    $new$    case when coalesce(new.privacy_settings->>'username','private') = 'public' then new.username else null end,$new$
  );
  fn := replace(
    fn,
    $old$user_id, display_name, first_name, last_name, date_of_birth, status,$old$,
    $new$user_id, username, display_name, first_name, last_name, date_of_birth, status,$new$
  );
  fn := replace(
    fn,
    $old$  values (
    new.id,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'private' then new.display_name$old$,
    $new$  values (
    new.id,
    case when coalesce(new.privacy_settings->>'username','private') = 'private' then new.username else null end,
    case when coalesce(new.privacy_settings->>'full_name','private') = 'private' then new.display_name$new$
  );
  fn := replace(
    fn,
    $old$  on conflict (user_id) do update set
    display_name = excluded.display_name,$old$,
    $new$  on conflict (user_id) do update set
    username = excluded.username,
    display_name = excluded.display_name,$new$
  );
  if fn not like '%privacy_settings->>''username''%' then
    raise exception 'Could not add username privacy to profile sync trigger';
  end if;
  execute fn;
end
$block$;

create or replace view public.public_profiles
with (security_barrier = true, security_invoker = true)
as
select
  pub.user_id as id,
  coalesce(pub.username, priv.username) as username,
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

update public.profiles
set privacy_settings = '{"username":"private","full_name":"private","date_of_birth":"private","status":"private","bio":"private","location":"private","phone_number":"private","profile_picture":"private","member_since":"private"}'::jsonb,
    is_private = true,
    custom_details = coalesce((
      select jsonb_agg(jsonb_set(item, '{visibility}', '"private"'::jsonb, true) order by ordinality)
      from jsonb_array_elements(coalesce(public.profiles.custom_details, '[]'::jsonb)) with ordinality as x(item, ordinality)
    ), '[]'::jsonb),
    updated_at = now();
