-- Snap IN canonical database migration
-- Idempotent, additive, and aligned with app.js. Keep snappin-media private.
-- Apply with the Supabase migration runner; never run the old public-bucket script.

begin;

-- 1) Profile fields used by app.js and the profile view.
alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists display_name text,
  add column if not exists date_of_birth date,
  add column if not exists status text,
  add column if not exists bio text,
  add column if not exists custom_details jsonb not null default '[]'::jsonb,
  add column if not exists profile_picture_url text,
  add column if not exists avatar_url text,
  add column if not exists is_private boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username)) where username is not null;

-- 2) Tables used by app.js. Existing rows are retained.
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text,
  image_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  constraint friend_requests_no_self check (sender_id <> receiver_id)
);

create table if not exists public.private_location_shares (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint private_location_shares_no_self check (sender_id <> receiver_id),
  constraint private_location_shares_sender_receiver_key unique(sender_id, receiver_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  notification_type text not null,
  title text not null,
  message text,
  data jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  content text not null default '',
  image_url text,
  created_at timestamptz not null default now(),
  constraint messages_no_self check (sender_id <> receiver_id)
);

create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  call_type text not null check (call_type in ('audio','video')),
  status text not null default 'ringing'
    check (status in ('ringing','answered','declined','missed','ended','failed')),
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint call_sessions_no_self check (caller_id <> receiver_id)
);

create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid references auth.users(id) on delete cascade,
  signal_type text not null check (signal_type in ('offer','answer','ice','end')),
  payload jsonb,
  created_at timestamptz not null default now()
);

-- Location upsert in app.js depends on this unique pair.

create index if not exists posts_created_at_idx on public.posts(created_at desc);
create index if not exists friend_requests_receiver_status_idx
  on public.friend_requests(receiver_id, status);
create index if not exists call_sessions_participants_created_idx
  on public.call_sessions(caller_id, receiver_id, created_at desc);
create index if not exists call_signals_call_created_idx
  on public.call_signals(call_id, created_at);
create index if not exists notifications_recipient_created_idx
  on public.notifications(recipient_id, created_at desc);
create index if not exists call_sessions_receiver_created_idx
  on public.call_sessions(receiver_id, created_at desc);
create index if not exists call_signals_sender_created_idx
  on public.call_signals(sender_id, created_at desc);
create index if not exists call_signals_receiver_created_idx
  on public.call_signals(receiver_id, created_at desc);
create index if not exists notifications_sender_created_idx
  on public.notifications(sender_id, created_at desc);
create index if not exists posts_user_created_idx
  on public.posts(user_id, created_at desc);
create index if not exists private_location_shares_receiver_expiry_idx
  on public.private_location_shares(receiver_id, expires_at);

-- 3) Enable RLS on every app table.
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.friend_requests enable row level security;
alter table public.private_location_shares enable row level security;
alter table public.notifications enable row level security;
alter table public.messages enable row level security;
alter table public.call_sessions enable row level security;
alter table public.call_signals enable row level security;

-- 4) Replace the public profile view without dropping it (avoids dependency breakage).
create or replace view public.public_profiles
with (security_invoker = true) as
select id, username, display_name, first_name, last_name, status,
       bio, profile_picture_url, is_private
from public.profiles
where id = auth.uid()
   or coalesce(is_private, true) = false
   or exists (
     select 1 from public.friend_requests fr
     where fr.status = 'accepted'
       and ((fr.sender_id = auth.uid() and fr.receiver_id = profiles.id)
         or (fr.receiver_id = auth.uid() and fr.sender_id = profiles.id))
   );
grant select on public.public_profiles to authenticated;

-- 5) Profiles: private fields remain visible only to owner; view exposes the safe subset.
drop policy if exists "Users can view permitted profiles" on public.profiles;
drop policy if exists snapin_profiles_read_public on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists snapin_profiles_update_own on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;

-- RLS permits only public profiles, accepted friends, and the user's own row.
-- Column grants below prevent exposure of email, DOB, and custom private fields.
create policy snapin_profiles_select on public.profiles
for select to authenticated
using (
  (select auth.uid()) = id
  or coalesce(is_private, true) = false
  or exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = (select auth.uid()) and fr.receiver_id = profiles.id)
        or (fr.receiver_id = (select auth.uid()) and fr.sender_id = profiles.id))
  )
);
create policy snapin_profiles_update on public.profiles
for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);
create policy snapin_profiles_insert on public.profiles
for insert to authenticated
with check ((select auth.uid()) = id);

-- 6) Posts: own posts, public posts, and accepted-friend posts.
drop policy if exists "Users can create own posts" on public.posts;
drop policy if exists "Users can delete own posts" on public.posts;
drop policy if exists "Users can update own posts" on public.posts;
drop policy if exists "Users can view posts based on privacy" on public.posts;
drop policy if exists snapin_posts_select on public.posts;
drop policy if exists snapin_posts_insert on public.posts;
drop policy if exists snapin_posts_update on public.posts;
drop policy if exists snapin_posts_delete on public.posts;

create policy snapin_posts_select on public.posts
for select to authenticated
using (
  (select auth.uid()) = user_id
  or exists (
    select 1 from public.public_profiles p
    where p.id = posts.user_id
  )
);
create policy snapin_posts_insert on public.posts
for insert to authenticated with check ((select auth.uid()) = user_id);
create policy snapin_posts_update on public.posts
for update to authenticated using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy snapin_posts_delete on public.posts
for delete to authenticated using ((select auth.uid()) = user_id);

-- 7) Friend requests.
drop policy if exists "Users can view their own friend requests" on public.friend_requests;
drop policy if exists "Receivers can respond to friend requests" on public.friend_requests;
drop policy if exists "Senders can cancel pending requests" on public.friend_requests;
drop policy if exists snapin_friend_requests_select on public.friend_requests;
drop policy if exists snapin_friend_requests_insert on public.friend_requests;
drop policy if exists snapin_friend_requests_update on public.friend_requests;
drop policy if exists snapin_friend_requests_delete on public.friend_requests;

create policy snapin_friend_requests_select on public.friend_requests
for select to authenticated
using ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id);
create policy snapin_friend_requests_insert on public.friend_requests
for insert to authenticated
with check ((select auth.uid()) = sender_id and sender_id <> receiver_id and status = 'pending');
create policy snapin_friend_requests_update on public.friend_requests
for update to authenticated
using ((select auth.uid()) = receiver_id and status = 'pending')
with check ((select auth.uid()) = receiver_id and status in ('accepted','rejected'));
create policy snapin_friend_requests_delete on public.friend_requests
for delete to authenticated
using ((select auth.uid()) = sender_id and status = 'pending');

-- 8) Messages: only accepted friends can message; only participants can read.
drop policy if exists snapin_messages_select on public.messages;
drop policy if exists snapin_messages_insert on public.messages;
drop policy if exists snapin_messages_delete on public.messages;
create policy snapin_messages_select on public.messages
for select to authenticated
using ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id);
create policy snapin_messages_insert on public.messages
for insert to authenticated
with check (
  (select auth.uid()) = sender_id and sender_id <> receiver_id
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = messages.sender_id and fr.receiver_id = messages.receiver_id)
        or (fr.receiver_id = messages.sender_id and fr.sender_id = messages.receiver_id))
  )
);
create policy snapin_messages_delete on public.messages
for delete to authenticated using ((select auth.uid()) = sender_id);

-- 9) Notifications are recipient-private. Sender notification inserts require accepted friendship.
drop policy if exists "Users can view own notifications" on public.notifications;
drop policy if exists "Users can update own notifications" on public.notifications;
drop policy if exists "Users can delete own notifications" on public.notifications;
drop policy if exists snapin_notifications_select on public.notifications;
drop policy if exists snapin_notifications_insert on public.notifications;
drop policy if exists snapin_notifications_update on public.notifications;
drop policy if exists snapin_notifications_delete on public.notifications;
create policy snapin_notifications_select on public.notifications
for select to authenticated using ((select auth.uid()) = recipient_id);
create policy snapin_notifications_insert on public.notifications
for insert to authenticated
with check (
  sender_id = (select auth.uid()) and sender_id <> recipient_id
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = notifications.sender_id and fr.receiver_id = notifications.recipient_id)
        or (fr.receiver_id = notifications.sender_id and fr.sender_id = notifications.recipient_id))
  )
);
create policy snapin_notifications_update on public.notifications
for update to authenticated
using ((select auth.uid()) = recipient_id)
with check ((select auth.uid()) = recipient_id);
create policy snapin_notifications_delete on public.notifications
for delete to authenticated using ((select auth.uid()) = recipient_id);

-- 10) Location sharing: sender controls it; accepted recipient can read until expiry.
drop policy if exists snapin_location_select on public.private_location_shares;
drop policy if exists snapin_location_insert on public.private_location_shares;
drop policy if exists snapin_location_update on public.private_location_shares;
drop policy if exists snapin_location_delete on public.private_location_shares;
create policy snapin_location_select on public.private_location_shares
for select to authenticated
using (
  (select auth.uid()) = sender_id
  or (
    (select auth.uid()) = receiver_id and expires_at > now()
    and exists (
      select 1 from public.friend_requests fr
      where fr.status = 'accepted'
        and ((fr.sender_id = private_location_shares.sender_id and fr.receiver_id = private_location_shares.receiver_id)
          or (fr.receiver_id = private_location_shares.sender_id and fr.sender_id = private_location_shares.receiver_id))
    )
  )
);
create policy snapin_location_insert on public.private_location_shares
for insert to authenticated
with check (
  (select auth.uid()) = sender_id and sender_id <> receiver_id and expires_at > now()
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = private_location_shares.sender_id and fr.receiver_id = private_location_shares.receiver_id)
        or (fr.receiver_id = private_location_shares.sender_id and fr.sender_id = private_location_shares.receiver_id))
  )
);
create policy snapin_location_update on public.private_location_shares
for update to authenticated
using ((select auth.uid()) = sender_id)
with check (
  (select auth.uid()) = sender_id and sender_id <> receiver_id and expires_at > now()
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = private_location_shares.sender_id and fr.receiver_id = private_location_shares.receiver_id)
        or (fr.receiver_id = private_location_shares.sender_id and fr.sender_id = private_location_shares.receiver_id))
  )
);
create policy snapin_location_delete on public.private_location_shares
for delete to authenticated using ((select auth.uid()) = sender_id);

-- 11) Calls: participants only; calls/signals only between accepted friends.
drop policy if exists snapin_call_sessions_select on public.call_sessions;
drop policy if exists snapin_call_sessions_insert on public.call_sessions;
drop policy if exists snapin_call_sessions_update on public.call_sessions;
drop policy if exists snapin_call_sessions_delete on public.call_sessions;
create policy snapin_call_sessions_select on public.call_sessions
for select to authenticated
using ((select auth.uid()) = caller_id or (select auth.uid()) = receiver_id);
create policy snapin_call_sessions_insert on public.call_sessions
for insert to authenticated
with check (
  (select auth.uid()) = caller_id and caller_id <> receiver_id
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = call_sessions.caller_id and fr.receiver_id = call_sessions.receiver_id)
        or (fr.receiver_id = call_sessions.caller_id and fr.sender_id = call_sessions.receiver_id))
  )
);
create policy snapin_call_sessions_update on public.call_sessions
for update to authenticated
using ((select auth.uid()) = caller_id or (select auth.uid()) = receiver_id)
with check ((select auth.uid()) = caller_id or (select auth.uid()) = receiver_id);
create policy snapin_call_sessions_delete on public.call_sessions
for delete to authenticated
using ((select auth.uid()) = caller_id or (select auth.uid()) = receiver_id);

drop policy if exists snapin_call_signals_select on public.call_signals;
drop policy if exists snapin_call_signals_insert on public.call_signals;
drop policy if exists snapin_call_signals_delete on public.call_signals;
create policy snapin_call_signals_select on public.call_signals
for select to authenticated
using (
  exists (
    select 1 from public.call_sessions cs
    where cs.id = call_signals.call_id
      and ((select auth.uid()) = cs.caller_id or (select auth.uid()) = cs.receiver_id)
  )
);
create policy snapin_call_signals_insert on public.call_signals
for insert to authenticated
with check (
  (select auth.uid()) = sender_id and receiver_id is not null and sender_id <> receiver_id
  and exists (
    select 1 from public.call_sessions cs
    where cs.id = call_signals.call_id
      and (
        (cs.caller_id = call_signals.sender_id and cs.receiver_id = call_signals.receiver_id)
        or (cs.receiver_id = call_signals.sender_id and cs.caller_id = call_signals.receiver_id)
      )
  )
);
create policy snapin_call_signals_delete on public.call_signals
for delete to authenticated using ((select auth.uid()) = sender_id);

-- 12) Private storage. Paths: <uid>/<file> for posts/profile media,
-- messages/<uid>/<file> for message attachments.
insert into storage.buckets (id, name, public)
values ('snappin-media', 'snappin-media', false)
on conflict (id) do update set public = false;

drop policy if exists snapin_media_read on storage.objects;
drop policy if exists snapin_media_insert on storage.objects;
drop policy if exists snapin_media_update on storage.objects;
drop policy if exists snapin_media_delete on storage.objects;
create policy snapin_media_read on storage.objects
for select to authenticated
using (
  bucket_id = 'snappin-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.posts p
      join public.public_profiles pr on pr.id = p.user_id
      where p.image_url = objects.name
    )
    or exists (
      select 1 from public.messages m
      where m.image_url = objects.name
        and ((m.sender_id = (select auth.uid())) or (m.receiver_id = (select auth.uid())))
    )
  )
);
create policy snapin_media_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'snappin-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((storage.foldername(name))[1] = 'messages'
        and (storage.foldername(name))[2] = (select auth.uid())::text)
  )
);
create policy snapin_media_update on storage.objects
for update to authenticated
using (
  bucket_id = 'snappin-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((storage.foldername(name))[1] = 'messages'
        and (storage.foldername(name))[2] = (select auth.uid())::text)
  )
)
with check (
  bucket_id = 'snappin-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((storage.foldername(name))[1] = 'messages'
        and (storage.foldername(name))[2] = (select auth.uid())::text)
  )
);
create policy snapin_media_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'snappin-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((storage.foldername(name))[1] = 'messages'
        and (storage.foldername(name))[2] = (select auth.uid())::text)
  )
);

-- 13) Realtime used by the app (all eight data tables).
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','posts','friend_requests','private_location_shares',
    'notifications','messages','call_sessions','call_signals'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 14) Profile RPC remains invoker-security and authenticated-only.
create or replace function public.get_my_profile()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select to_jsonb(p)
  from public.profiles as p
  where p.id = (select auth.uid())
  limit 1;
$$;
-- This narrowly-scoped SECURITY DEFINER RPC returns only the caller's own row.
-- The empty search_path and explicit auth.uid() predicate prevent object shadowing
-- and cross-user reads. Direct table reads remain limited by column grants.
alter function public.get_my_profile() security definer;
revoke all on function public.get_my_profile() from public, anon, authenticated;
grant execute on function public.get_my_profile() to authenticated;

revoke select on table public.profiles from anon, authenticated;
grant select (id, username, display_name, first_name, last_name, status,
              bio, profile_picture_url, avatar_url, is_private, created_at)
on public.profiles to authenticated;

commit;


-- Safe signed-in user directory: authenticated users can search identity fields only.
-- Restrict profile-table column SELECT grants before allowing directory visibility.
do $
declare
  granted_columns text;
begin
  select string_agg(format('%I', column_name), ', ')
    into granted_columns
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'profiles'
    and has_column_privilege('authenticated', 'public.profiles', column_name, 'SELECT');
  if granted_columns is not null then
    execute format('revoke select (%s) on table public.profiles from authenticated', granted_columns);
  end if;
end
$;

grant select (id, username, display_name) on table public.profiles to authenticated;

drop policy if exists snapin_profiles_directory_select on public.profiles;
create policy snapin_profiles_directory_select
on public.profiles for select to authenticated using (true);

create or replace view public.user_directory
with (security_barrier = true, security_invoker = true)
as
select p.id, p.username, p.display_name
from public.profiles p
where (select auth.uid()) is not null;

revoke all on public.user_directory from public, anon;
grant select on public.user_directory to authenticated;


-- 15) Friend request cancellation/resend and profile details/update fields.
alter table public.profiles
  add column if not exists location text,
  add column if not exists phone_number text;

grant select (first_name, last_name, location, created_at)
  on table public.profiles to authenticated;

create or replace view public.user_directory
with (security_barrier = true, security_invoker = true)
as
select p.id, p.username, p.display_name, p.first_name, p.last_name,
       p.location, p.created_at
from public.profiles p
where (select auth.uid()) is not null;

revoke all on public.user_directory from public, anon;
grant select on public.user_directory to authenticated;

grant update on table public.friend_requests to authenticated;

drop policy if exists snapin_friend_requests_delete on public.friend_requests;
create policy snapin_friend_requests_delete
on public.friend_requests
for delete to authenticated
using (
  ((select auth.uid()) = sender_id and status in ('pending', 'rejected'))
  or
  (status = 'accepted' and (
    (select auth.uid()) = sender_id
    or (select auth.uid()) = receiver_id
  ))
);

-- 16) Allow friend-list profile view to read only the fields it exposes.
-- Keep phone_number and other private columns unavailable to authenticated users.
grant select (status, bio, profile_picture_url, is_private)
  on table public.profiles to authenticated;


-- 17) Either participant can remove an accepted friendship; one shared row represents the relationship for both sides.


-- 18) Expose avatar and visible profile details to privacy-filtered friend profiles.
grant select (avatar_url, profile_picture_url, location, created_at, custom_details)
  on table public.profiles to authenticated;

create or replace view public.public_profiles
with (security_barrier = true, security_invoker = true)
as
select p.id, p.username, p.display_name, p.first_name, p.last_name,
       p.status, p.bio, p.profile_picture_url, p.is_private,
       p.avatar_url, p.location, p.created_at, p.custom_details
from public.profiles p
where (
  p.id = (select auth.uid())
  or coalesce(p.is_private, true) = false
  or exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.sender_id = (select auth.uid()) and fr.receiver_id = p.id)
        or (fr.receiver_id = (select auth.uid()) and fr.sender_id = p.id)
      )
  )
);

revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated;

-- 19) Either participant can delete a message for both sides.
drop policy if exists snapin_messages_delete on public.messages;
create policy snapin_messages_delete
on public.messages for delete to authenticated
using ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id);


-- 20) Message actions: edit, pin, and per-user delete.
alter table public.messages
  add column if not exists edited_at timestamptz,
  add column if not exists pinned_at timestamptz,
  add column if not exists pinned_by uuid references auth.users(id) on delete set null;
drop policy if exists snapin_messages_update_sender on public.messages;
create policy snapin_messages_update_sender on public.messages
for update to authenticated using ((select auth.uid()) = sender_id)
with check ((select auth.uid()) = sender_id);
drop policy if exists snapin_messages_pin_participant on public.messages;
create table if not exists public.hidden_messages (
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.hidden_messages enable row level security;
revoke all on public.hidden_messages from public, anon;
grant select, insert, delete on public.hidden_messages to authenticated;
drop policy if exists snapin_hidden_messages_select_own on public.hidden_messages;
create policy snapin_hidden_messages_select_own on public.hidden_messages
for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists snapin_hidden_messages_insert_own on public.hidden_messages;
create policy snapin_hidden_messages_insert_own on public.hidden_messages
for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.messages m where m.id = message_id
    and (m.sender_id = (select auth.uid()) or m.receiver_id = (select auth.uid()))
  )
);
drop policy if exists snapin_hidden_messages_delete_own on public.hidden_messages;
create policy snapin_hidden_messages_delete_own on public.hidden_messages
for delete to authenticated using ((select auth.uid()) = user_id);


-- 21) Voice message attachments.
alter table public.messages add column if not exists audio_url text;
drop policy if exists snapin_audio_message_read on storage.objects;
create policy snapin_audio_message_read on storage.objects
for select to authenticated using (
  bucket_id = 'snappin-media'
  and exists (
    select 1 from public.messages m
    where m.audio_url = objects.name
      and (m.sender_id = (select auth.uid()) or m.receiver_id = (select auth.uid()))
  )
);


-- 22) WhatsApp-style replies, reactions, delivery/read receipts and presence.
alter table public.messages
  add column if not exists reply_to_id uuid references public.messages(id) on delete set null,
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz;

alter table public.profiles
  add column if not exists is_online boolean not null default false,
  add column if not exists last_seen_at timestamptz;

grant select (is_online, last_seen_at) on public.profiles to authenticated;
grant update (is_online, last_seen_at) on public.profiles to authenticated;

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('❤️','😂','👍','😮','😢','🙏')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from public, anon;
grant select, insert, delete on public.message_reactions to authenticated;

drop policy if exists snapin_reactions_select_participant on public.message_reactions;
create policy snapin_reactions_select_participant on public.message_reactions
for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id
    and ((select auth.uid()) = m.sender_id or (select auth.uid()) = m.receiver_id))
);
drop policy if exists snapin_reactions_insert_own on public.message_reactions;
create policy snapin_reactions_insert_own on public.message_reactions
for insert to authenticated with check (
  (select auth.uid()) = user_id and exists (
    select 1 from public.messages m where m.id = message_id
      and ((select auth.uid()) = m.sender_id or (select auth.uid()) = m.receiver_id))
);
drop policy if exists snapin_reactions_delete_own on public.message_reactions;
create policy snapin_reactions_delete_own on public.message_reactions
for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.snapin_mark_chat_delivered(p_sender_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_sender_id = auth.uid() then raise exception 'Not authorized'; end if;
  update public.messages set delivered_at = coalesce(delivered_at, now())
  where sender_id = p_sender_id and receiver_id = auth.uid() and delivered_at is null;
end;
$$;

create or replace function public.snapin_mark_chat_read(p_sender_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_sender_id = auth.uid() then raise exception 'Not authorized'; end if;
  update public.messages set delivered_at = coalesce(delivered_at, now()), read_at = coalesce(read_at, now())
  where sender_id = p_sender_id and receiver_id = auth.uid() and read_at is null;
end;
$$;

revoke all on function public.snapin_mark_chat_delivered(uuid) from public, anon;
revoke all on function public.snapin_mark_chat_read(uuid) from public, anon;
grant execute on function public.snapin_mark_chat_delivered(uuid) to authenticated;
grant execute on function public.snapin_mark_chat_read(uuid) to authenticated;

create or replace view public.public_profiles
with (security_barrier = true, security_invoker = true)
as
select p.id, p.username, p.display_name, p.first_name, p.last_name,
       p.status, p.bio, p.profile_picture_url, p.is_private,
       p.avatar_url, p.location, p.created_at, p.custom_details,
       case when p.id = (select auth.uid()) or exists (
         select 1 from public.friend_requests fr
         where fr.status='accepted'
           and ((fr.sender_id=(select auth.uid()) and fr.receiver_id=p.id)
             or (fr.receiver_id=(select auth.uid()) and fr.sender_id=p.id))
       ) then p.is_online else null end as is_online,
       case when p.id = (select auth.uid()) or exists (
         select 1 from public.friend_requests fr
         where fr.status='accepted'
           and ((fr.sender_id=(select auth.uid()) and fr.receiver_id=p.id)
             or (fr.receiver_id=(select auth.uid()) and fr.sender_id=p.id))
       ) then p.last_seen_at else null end as last_seen_at
from public.profiles p
where (
  p.id = (select auth.uid())
  or coalesce(p.is_private, true) = false
  or exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = (select auth.uid()) and fr.receiver_id = p.id)
        or (fr.receiver_id = (select auth.uid()) and fr.sender_id = p.id))
  )
);
revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated;

create or replace view public.friend_presence
with (security_barrier = true, security_invoker = true)
as
select p.id, p.is_online, p.last_seen_at
from public.profiles p
where p.id = (select auth.uid())
   or exists (
     select 1 from public.friend_requests fr
     where fr.status = 'accepted'
       and ((fr.sender_id = (select auth.uid()) and fr.receiver_id = p.id)
         or (fr.receiver_id = (select auth.uid()) and fr.sender_id = p.id))
   );
revoke all on public.friend_presence from public, anon;
grant select on public.friend_presence to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='message_reactions') then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='profiles') then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;


-- 23) Restrict Realtime presence and typing to accepted friends.
drop policy if exists snapin_presence_read_friends on realtime.messages;
create policy snapin_presence_read_friends on realtime.messages
for select to authenticated using (
  extension = 'presence'
  and (select realtime.topic()) like 'snapin-presence:%'
  and (
    split_part((select realtime.topic()), ':', 2)::uuid = (select auth.uid())
    or exists (
      select 1 from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = (select auth.uid()) and fr.receiver_id = split_part((select realtime.topic()), ':', 2)::uuid)
          or (fr.receiver_id = (select auth.uid()) and fr.sender_id = split_part((select realtime.topic()), ':', 2)::uuid)
        )
    )
  )
);
drop policy if exists snapin_presence_write_own on realtime.messages;
create policy snapin_presence_write_own on realtime.messages
for insert to authenticated with check (
  extension = 'presence'
  and (select realtime.topic()) = 'snapin-presence:' || (select auth.uid())::text
);

drop policy if exists snapin_typing_read_friends on realtime.messages;
create policy snapin_typing_read_friends on realtime.messages
for select to authenticated using (
  extension = 'broadcast'
  and (select realtime.topic()) like 'snapin-typing:%'
  and (select auth.uid()) in (
    split_part((select realtime.topic()), ':', 2)::uuid,
    split_part((select realtime.topic()), ':', 3)::uuid
  )
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.sender_id = split_part((select realtime.topic()), ':', 2)::uuid and fr.receiver_id = split_part((select realtime.topic()), ':', 3)::uuid)
        or (fr.receiver_id = split_part((select realtime.topic()), ':', 2)::uuid and fr.sender_id = split_part((select realtime.topic()), ':', 3)::uuid)
      )
  )
);
drop policy if exists snapin_typing_write_friends on realtime.messages;
create policy snapin_typing_write_friends on realtime.messages
for insert to authenticated with check (
  extension = 'broadcast'
  and (select realtime.topic()) like 'snapin-typing:%'
  and (select auth.uid()) in (
    split_part((select realtime.topic()), ':', 2)::uuid,
    split_part((select realtime.topic()), ':', 3)::uuid
  )
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.sender_id = split_part((select realtime.topic()), ':', 2)::uuid and fr.receiver_id = split_part((select realtime.topic()), ':', 3)::uuid)
        or (fr.receiver_id = split_part((select realtime.topic()), ':', 2)::uuid and fr.sender_id = split_part((select realtime.topic()), ':', 3)::uuid)
      )
  )
);


-- 24) Index newly added chat relationship columns.
create index if not exists message_reactions_user_id_idx
  on public.message_reactions(user_id);
create index if not exists messages_reply_to_id_idx
  on public.messages(reply_to_id);


-- Private 24-hour Stories
create table if not exists public.snapin_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_type text not null check (media_type in ('image','video','text')),
  media_path text,
  content text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint snapin_stories_payload_check check (
    (media_type='text' and media_path is null and content is not null and length(btrim(content)) between 1 and 700)
    or (media_type in ('image','video') and media_path is not null and content is not null and length(content)<=700)
  ),
  constraint snapin_stories_path_owner_check check (media_path is null or media_path like user_id::text || '/%')
);
create index if not exists snapin_stories_expiry_idx on public.snapin_stories(expires_at desc);
create index if not exists snapin_stories_user_expiry_idx on public.snapin_stories(user_id,expires_at desc);

create or replace function public.snapin_set_story_expiry()
returns trigger language plpgsql set search_path=''
as $$ begin new.created_at:=now(); new.expires_at:=now()+interval '24 hours'; return new; end; $$;
drop trigger if exists snapin_stories_set_expiry on public.snapin_stories;
create trigger snapin_stories_set_expiry before insert on public.snapin_stories
for each row execute function public.snapin_set_story_expiry();

alter table public.snapin_stories enable row level security;
grant select,insert,delete on public.snapin_stories to authenticated;
drop policy if exists snapin_stories_select_circle on public.snapin_stories;
drop policy if exists snapin_stories_insert_own on public.snapin_stories;
drop policy if exists snapin_stories_delete_own on public.snapin_stories;
create policy snapin_stories_select_circle on public.snapin_stories for select to authenticated using (
 user_id=(select auth.uid()) or (
  expires_at>now() and exists(select 1 from public.friend_requests fr where fr.status='accepted' and
   ((fr.sender_id=snapin_stories.user_id and fr.receiver_id=(select auth.uid())) or
    (fr.receiver_id=snapin_stories.user_id and fr.sender_id=(select auth.uid()))))
  and not exists(select 1 from public.chat_blocks b where
   (b.blocker_id=(select auth.uid()) and b.blocked_id=snapin_stories.user_id) or
   (b.blocked_id=(select auth.uid()) and b.blocker_id=snapin_stories.user_id))
 ));
create policy snapin_stories_insert_own on public.snapin_stories for insert to authenticated with check (
 user_id=(select auth.uid()) and
 ((media_type='text' and media_path is null) or
  (media_type in ('image','video') and media_path like (select auth.uid())::text || '/%'))
);
create policy snapin_stories_delete_own on public.snapin_stories for delete to authenticated using(user_id=(select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('snapin-stories','snapin-stories',false,31457280,array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists snapin_stories_media_insert on storage.objects;
drop policy if exists snapin_stories_media_select on storage.objects;
drop policy if exists snapin_stories_media_delete on storage.objects;
create policy snapin_stories_media_insert on storage.objects for insert to authenticated with check (
 bucket_id='snapin-stories' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy snapin_stories_media_select on storage.objects for select to authenticated using (
 bucket_id='snapin-stories' and exists(select 1 from public.snapin_stories s where s.media_path=objects.name and (
  s.user_id=(select auth.uid()) or (
   s.expires_at>now() and exists(select 1 from public.friend_requests fr where fr.status='accepted' and
    ((fr.sender_id=s.user_id and fr.receiver_id=(select auth.uid())) or
     (fr.receiver_id=s.user_id and fr.sender_id=(select auth.uid()))))
   and not exists(select 1 from public.chat_blocks b where
    (b.blocker_id=(select auth.uid()) and b.blocked_id=s.user_id) or
    (b.blocked_id=(select auth.uid()) and b.blocker_id=s.user_id))
  )
 ))
);
create policy snapin_stories_media_delete on storage.objects for delete to authenticated using (
 bucket_id='snapin-stories' and (storage.foldername(name))[1]=(select auth.uid())::text
);
do $$ begin alter publication supabase_realtime add table public.snapin_stories;
exception when duplicate_object then null; when undefined_object then null; end $$;


-- Stories are photo and text only; no video feature.
alter table public.snapin_stories drop constraint if exists snapin_stories_media_type_check;
alter table public.snapin_stories add constraint snapin_stories_media_type_check
  check (media_type in ('image','text'));
alter table public.snapin_stories drop constraint if exists snapin_stories_payload_check;
alter table public.snapin_stories add constraint snapin_stories_payload_check check (
  (media_type='text' and media_path is null and content is not null and length(btrim(content)) between 1 and 700)
  or (media_type='image' and media_path is not null and content is not null and length(content)<=700)
);
update storage.buckets
set allowed_mime_types=array['image/jpeg','image/png','image/webp']
where id='snapin-stories';
