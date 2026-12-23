-- Snap IN chat media controls, upload metadata and participant pinning
begin;
alter table public.messages
  add column if not exists media_type text,
  add column if not exists allow_download boolean not null default true,
  add column if not exists allow_screenshot boolean not null default true;

alter table public.messages
  drop constraint if exists messages_media_type_check;
alter table public.messages
  add constraint messages_media_type_check
  check (media_type is null or media_type in ('image','video'));

-- Limit message updates by column and permit either chat participant to pin.
revoke update on table public.messages from authenticated;
grant update (content, edited_at, pinned_at, pinned_by)
  on table public.messages to authenticated;

drop policy if exists snapin_messages_pin_participant on public.messages;
create policy snapin_messages_pin_participant on public.messages
for update to authenticated
using ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id)
with check ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id);

drop function if exists public.snapin_toggle_message_pin(uuid);
commit;
