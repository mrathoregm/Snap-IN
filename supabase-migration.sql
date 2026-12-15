-- Snap IN migration for profile, messaging, calls, RLS and Realtime.
-- Run this in the Supabase SQL editor while connected as the project owner.

-- Keep profiles created for every Supabase Auth registration.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'username', ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do update
  set username = coalesce(profiles.username, excluded.username);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists profile_picture_url text,
  add column if not exists avatar_url text,
  add column if not exists date_of_birth date,
  add column if not exists bio text,
  add column if not exists status text,
  add column if not exists custom_details jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz;

create unique index if not exists profiles_username_unique_idx
  on public.profiles (lower(username))
  where username is not null;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  content text not null default '',
  image_url text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists messages_participants_created_idx
  on public.messages (sender_id, receiver_id, created_at desc);

create index if not exists messages_receiver_created_idx
  on public.messages (receiver_id, created_at desc);

alter table public.messages enable row level security;

drop policy if exists snapin_messages_select on public.messages;
create policy snapin_messages_select
  on public.messages for select
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists snapin_messages_insert on public.messages;
create policy snapin_messages_insert
  on public.messages for insert
  with check (
    auth.uid() = sender_id
    and exists (
      select 1
      from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = auth.uid() and fr.receiver_id = receiver_id)
          or
          (fr.receiver_id = auth.uid() and fr.sender_id = receiver_id)
        )
    )
  );

drop policy if exists snapin_messages_delete on public.messages;
create policy snapin_messages_delete
  on public.messages for delete
  using (auth.uid() = sender_id);

create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  call_type text not null check (call_type in ('audio', 'video')),
  status text not null default 'ringing'
    check (status in ('ringing', 'answered', 'declined', 'missed', 'ended', 'failed')),
  started_at timestamptz not null default timezone('utc', now()),
  answered_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists call_sessions_participants_created_idx
  on public.call_sessions (caller_id, receiver_id, created_at desc);

alter table public.call_sessions enable row level security;

drop policy if exists snapin_call_sessions_select on public.call_sessions;
create policy snapin_call_sessions_select
  on public.call_sessions for select
  using (auth.uid() = caller_id or auth.uid() = receiver_id);

drop policy if exists snapin_call_sessions_insert on public.call_sessions;
create policy snapin_call_sessions_insert
  on public.call_sessions for insert
  with check (
    auth.uid() = caller_id
    and exists (
      select 1
      from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = auth.uid() and fr.receiver_id = receiver_id)
          or
          (fr.receiver_id = auth.uid() and fr.sender_id = receiver_id)
        )
    )
  );

drop policy if exists snapin_call_sessions_update on public.call_sessions;
create policy snapin_call_sessions_update
  on public.call_sessions for update
  using (auth.uid() = caller_id or auth.uid() = receiver_id)
  with check (auth.uid() = caller_id or auth.uid() = receiver_id);

create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  signal_type text not null check (signal_type in ('offer', 'answer', 'ice')),
  payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists call_signals_call_created_idx
  on public.call_signals (call_id, created_at);

alter table public.call_signals enable row level security;

drop policy if exists snapin_call_signals_select on public.call_signals;
create policy snapin_call_signals_select
  on public.call_signals for select
  using (
    auth.uid() = sender_id
    or auth.uid() = receiver_id
  );

drop policy if exists snapin_call_signals_insert on public.call_signals;
create policy snapin_call_signals_insert
  on public.call_signals for insert
  with check (
    auth.uid() = sender_id
    and exists (
      select 1
      from public.call_sessions cs
      where cs.id = call_id
        and (cs.caller_id = auth.uid() or cs.receiver_id = auth.uid())
        and (cs.caller_id = receiver_id or cs.receiver_id = receiver_id)
    )
  );

-- Safe public profile view. It intentionally excludes private fields and custom details.
drop view if exists public.public_profiles;
create or replace view public.public_profiles
  with (security_invoker = true) as
  select
    id,
    username,
    first_name,
    last_name,
    profile_picture_url,
    avatar_url,
    status,
    is_private,
    created_at
  from public.profiles;

grant select on public.public_profiles to anon, authenticated;

-- Allow each user to update their own profile.
drop policy if exists snapin_profiles_update_own on public.profiles;
create policy snapin_profiles_update_own
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Add a public/participant profile read policy only if it does not already exist.
drop policy if exists snapin_profiles_read_public on public.profiles;
create policy snapin_profiles_read_public
  on public.profiles for select
  using (
    auth.uid() = id
    or coalesce(is_private, false) = false
    or exists (
      select 1
      from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.sender_id = auth.uid() and fr.receiver_id = id)
          or
          (fr.receiver_id = auth.uid() and fr.sender_id = id)
        )
    )
  );

-- Storage bucket and policies for profile pictures and message/post media.
insert into storage.buckets (id, name, public)
values ('snappin-media', 'snappin-media', true)
on conflict (id) do update set public = true;

drop policy if exists snapin_media_read on storage.objects;
create policy snapin_media_read
  on storage.objects for select
  using (bucket_id = 'snappin-media');

drop policy if exists snapin_media_insert on storage.objects;
create policy snapin_media_insert
  on storage.objects for insert
  with check (
    bucket_id = 'snappin-media'
    and auth.role() = 'authenticated'
  );

drop policy if exists snapin_media_update on storage.objects;
create policy snapin_media_update
  on storage.objects for update
  using (
    bucket_id = 'snappin-media'
    and auth.role() = 'authenticated'
  );

drop policy if exists snapin_media_delete on storage.objects;
create policy snapin_media_delete
  on storage.objects for delete
  using (
    bucket_id = 'snappin-media'
    and auth.role() = 'authenticated'
  );

-- Enable Realtime publications where each table is not already enabled.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_sessions'
  ) then
    alter publication supabase_realtime add table public.call_sessions;
  end;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_signals'
  ) then
    alter publication supabase_realtime add table public.call_signals;
  end;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friend_requests'
  ) then
    alter publication supabase_realtime add table public.friend_requests;
  end;
end $$;
