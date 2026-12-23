-- Snap IN chat retention choices
-- Historical messages are covered because retention is evaluated by conversation,
-- using each message's original created_at date, not the date Keep Chat was enabled.
alter table public.chat_retention_saves
  add column if not exists retention_days integer,
  add column if not exists keep_forever boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

-- Preserve all existing Keep Chat rows indefinitely.
update public.chat_retention_saves set keep_forever=true,retention_days=null
where keep_forever is distinct from true;

alter table public.chat_retention_saves drop constraint if exists chat_retention_saves_retention_days_check;
alter table public.chat_retention_saves add constraint chat_retention_saves_retention_days_check
check (retention_days is null or retention_days in (10,30,90,180));

drop policy if exists snapin_chat_retention_update_own on public.chat_retention_saves;
create policy snapin_chat_retention_update_own on public.chat_retention_saves
for update to authenticated using (user_id=(select auth.uid()))
with check (user_id=(select auth.uid()));

select cron.schedule('snapin-delete-expired-chat-messages-ist','30 18 * * *',$job$
 delete from public.messages m
 where (m.created_at at time zone 'Asia/Kolkata')::date <=
   ((now() at time zone 'Asia/Kolkata')::date -
    greatest(
      coalesce((select s.retention_days from public.chat_retention_saves s where s.user_id=m.sender_id and s.friend_id=m.receiver_id),30),
      coalesce((select s.retention_days from public.chat_retention_saves s where s.user_id=m.receiver_id and s.friend_id=m.sender_id),30)
    ))
 and not exists(select 1 from public.message_retention_saves ms where ms.message_id=m.id)
 and not exists(select 1 from public.chat_retention_saves cs where cs.keep_forever=true and
   ((cs.user_id=m.sender_id and cs.friend_id=m.receiver_id) or (cs.user_id=m.receiver_id and cs.friend_id=m.sender_id)));
$job$);
