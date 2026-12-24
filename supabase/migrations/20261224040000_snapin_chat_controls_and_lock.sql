-- Snap IN: per-user chat controls, app-level Chat Lock, reset requests, blocks and reports.
-- Additive migration: existing messages and friendships are not deleted or modified.

create table if not exists public.chat_user_settings (
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  is_muted boolean not null default false,
  is_archived boolean not null default false,
  is_pinned boolean not null default false,
  is_unread boolean not null default false,
  is_locked boolean not null default false,
  lock_salt text,
  lock_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  constraint chat_user_settings_no_self check (user_id <> friend_id),
  constraint chat_user_settings_lock_pair check (
    is_locked = false or
    (lock_salt ~ '^[0-9a-f]{32}$' and lock_hash ~ '^[0-9a-f]{64}$')
  )
);
alter table public.chat_user_settings enable row level security;
revoke all on public.chat_user_settings from anon, public;
grant select, insert, update, delete on public.chat_user_settings to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_user_settings' and policyname='snapin_chat_settings_owner_all') then
    create policy snapin_chat_settings_owner_all on public.chat_user_settings for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
end $$;

create table if not exists public.chat_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint chat_blocks_no_self check (blocker_id <> blocked_id)
);
alter table public.chat_blocks enable row level security;
revoke all on public.chat_blocks from anon, public;
grant select, insert, delete on public.chat_blocks to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_blocks' and policyname='snapin_chat_blocks_owner_all') then
    create policy snapin_chat_blocks_owner_all on public.chat_blocks for all to authenticated
      using ((select auth.uid()) = blocker_id) with check ((select auth.uid()) = blocker_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_blocks' and policyname='snapin_chat_blocks_participant_select') then
    create policy snapin_chat_blocks_participant_select on public.chat_blocks for select to authenticated
      using ((select auth.uid()) = blocker_id or (select auth.uid()) = blocked_id);
  end if;
end $$;

create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('spam','harassment','scam','inappropriate','other')),
  details text,
  created_at timestamptz not null default now(),
  constraint chat_reports_no_self check (reporter_id <> reported_id),
  constraint chat_reports_details_length check (details is null or char_length(details) <= 2000)
);
alter table public.chat_reports enable row level security;
revoke all on public.chat_reports from anon, public;
grant select, insert on public.chat_reports to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_reports' and policyname='snapin_chat_reports_owner_select') then
    create policy snapin_chat_reports_owner_select on public.chat_reports for select to authenticated
      using ((select auth.uid()) = reporter_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_reports' and policyname='snapin_chat_reports_owner_insert') then
    create policy snapin_chat_reports_owner_insert on public.chat_reports for insert to authenticated
      with check ((select auth.uid()) = reporter_id);
  end if;
end $$;

create table if not exists public.chat_lock_reset_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','denied')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint chat_lock_reset_no_self check (requester_id <> friend_id)
);
alter table public.chat_lock_reset_requests enable row level security;
revoke all on public.chat_lock_reset_requests from anon, public;
grant select, insert, update, delete on public.chat_lock_reset_requests to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_lock_reset_requests' and policyname='snapin_chat_lock_reset_participant_select') then
    create policy snapin_chat_lock_reset_participant_select on public.chat_lock_reset_requests for select to authenticated
      using ((select auth.uid()) = requester_id or (select auth.uid()) = friend_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_lock_reset_requests' and policyname='snapin_chat_lock_reset_requester_insert') then
    create policy snapin_chat_lock_reset_requester_insert on public.chat_lock_reset_requests for insert to authenticated
      with check ((select auth.uid()) = requester_id and status = 'pending');
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_lock_reset_requests' and policyname='snapin_chat_lock_reset_friend_update') then
    create policy snapin_chat_lock_reset_friend_update on public.chat_lock_reset_requests for update to authenticated
      using ((select auth.uid()) = friend_id) with check ((select auth.uid()) = friend_id and status in ('approved','denied'));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='chat_lock_reset_requests' and policyname='snapin_chat_lock_reset_requester_delete') then
    create policy snapin_chat_lock_reset_requester_delete on public.chat_lock_reset_requests for delete to authenticated
      using ((select auth.uid()) = requester_id);
  end if;
end $$;

-- Restrict chat message inserts if either participant has blocked the other.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='messages' and policyname='snapin_messages_reject_blocked_pairs') then
    create policy snapin_messages_reject_blocked_pairs on public.messages as restrictive for insert to authenticated
      with check (not exists (
        select 1 from public.chat_blocks b
        where (b.blocker_id = (select auth.uid()) and b.blocked_id = receiver_id)
           or (b.blocked_id = (select auth.uid()) and b.blocker_id = receiver_id)
      ));
  end if;
end $$;
