-- Snap-IN: make all profile fields Private by default.
-- Run after profile-privacy-migration.sql and profile-public-phone-privacy.sql.
-- This preserves the profile values in profile_private_data while removing them
-- from public profile data until the user explicitly chooses Public.

do $block$
declare
  fn text := pg_get_functiondef('private.sync_profile_visibility()'::regprocedure);
begin
  fn := replace(
    fn,
    $old$where coalesce(d.item->>'visibility',
        case when d.item->>'visible' = 'false' then 'private' else 'public' end) = 'public'$old$,
    $new$where coalesce(d.item->>'visibility','private') = 'public'$new$
  );
  fn := replace(
    fn,
    $old$where d.item->>'visibility' = 'private'
        and coalesce((d.item->>'visible')::boolean, true) = true$old$,
    $new$where coalesce(d.item->>'visibility','private') = 'private'
        and coalesce((d.item->>'visible')::boolean, true) = true$new$
  );
  if fn not like '%coalesce(d.item->>''visibility'',''private'') = ''public''%' then
    raise exception 'Could not apply private-by-default trigger change';
  end if;
  execute fn;
end
$block$;

update public.profiles
set privacy_settings = '{"username":"private","full_name":"private","date_of_birth":"private","status":"private","bio":"private","location":"private","phone_number":"private","profile_picture":"private","member_since":"private"}'::jsonb,
    is_private = true,
    custom_details = coalesce((
      select jsonb_agg(jsonb_set(item, '{visibility}', '"private"'::jsonb, true) order by ordinality)
      from jsonb_array_elements(coalesce(public.profiles.custom_details, '[]'::jsonb)) with ordinality as x(item, ordinality)
    ), '[]'::jsonb),
    updated_at = now();
