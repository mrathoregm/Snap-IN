-- Snap IN chat retention migration
-- A save by either participant protects the entire conversation from 30-day cleanup.
begin;
create table if not exists public.chat_retention_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint chat_retention_saves_pk primary key (user_id, friend_id),
  constraint chat_retention_saves_no_self check (user_id <> friend_id)
);
create index if not exists chat_retention_saves_friend_idx on public.chat_retention_saves(friend_id, user_id);
alter table public.chat_retention_saves enable row level security;
revoke all on public.chat_retention_saves from public, anon;
grant select, insert, delete on public.chat_retention_saves to authenticated;
drop policy if exists snapin_chat_retention_select_participant on public.chat_retention_saves;
create policy snapin_chat_retention_select_participant on public.chat_retention_saves
for select to authenticated using (user_id = (select auth.uid()) or friend_id = (select auth.uid()));
drop policy if exists snapin_chat_retention_insert_own on public.chat_retention_saves;
create policy snapin_chat_retention_insert_own on public.chat_retention_saves
for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.friend_requests fr where fr.status = 'accepted'
    and ((fr.sender_id = chat_retention_saves.user_id and fr.receiver_id = chat_retention_saves.friend_id)
      or (fr.receiver_id = chat_retention_saves.user_id and fr.sender_id = chat_retention_saves.friend_id))
  )
);
drop policy if exists snapin_chat_retention_delete_own on public.chat_retention_saves;
create policy snapin_chat_retention_delete_own on public.chat_retention_saves
for delete to authenticated using (user_id = (select auth.uid()));
select cron.schedule('snapin-delete-expired-chat-messages-ist', '30 18 * * *', $job$
  delete from public.messages m
  where (m.created_at at time zone 'Asia/Kolkata')::date <= ((now() at time zone 'Asia/Kolkata')::date - 30)
    and not exists (select 1 from public.message_retention_saves s where s.message_id = m.id)
    and not exists (select 1 from public.chat_retention_saves cs
      where (cs.user_id = m.sender_id and cs.friend_id = m.receiver_id)
         or (cs.user_id = m.receiver_id and cs.friend_id = m.sender_id));
$job$);
commit;
