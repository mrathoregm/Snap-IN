-- Snap-IN: server-side 30-day chat retention with per-user keep-forever opt-in.
-- A message is retained while at least one participant has a save row.
create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.message_retention_saves (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.message_retention_saves enable row level security;
revoke all on public.message_retention_saves from public, anon;
grant select, insert, delete on public.message_retention_saves to authenticated;

drop policy if exists snapin_retention_saves_select_participant on public.message_retention_saves;
create policy snapin_retention_saves_select_participant
on public.message_retention_saves for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.messages m
    where m.id = message_id
      and (m.sender_id = (select auth.uid()) or m.receiver_id = (select auth.uid()))
  )
);

drop policy if exists snapin_retention_saves_insert_own on public.message_retention_saves;
create policy snapin_retention_saves_insert_own
on public.message_retention_saves for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    where m.id = message_id
      and (m.sender_id = (select auth.uid()) or m.receiver_id = (select auth.uid()))
  )
);

drop policy if exists snapin_retention_saves_delete_own on public.message_retention_saves;
create policy snapin_retention_saves_delete_own
on public.message_retention_saves for delete to authenticated
using (user_id = (select auth.uid()));

create index if not exists message_retention_saves_user_id_idx
  on public.message_retention_saves(user_id);

select cron.schedule(
  'snapin-delete-expired-chat-messages-ist',
  '30 18 * * *',
  $job$
    delete from public.messages m
    where (m.created_at at time zone 'Asia/Kolkata')::date
          <= ((now() at time zone 'Asia/Kolkata')::date - 30)
      and not exists (
        select 1
        from public.message_retention_saves s
        where s.message_id = m.id
      );
  $job$
);
