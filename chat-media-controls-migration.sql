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

create or replace function public.snapin_toggle_message_pin(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message public.messages%rowtype;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select * into v_message from public.messages where id = p_message_id for update;
  if not found or (v_message.sender_id <> auth.uid() and v_message.receiver_id <> auth.uid()) then
    raise exception 'Not authorized to pin this message';
  end if;
  if v_message.pinned_at is null then
    update public.messages set pinned_at = now(), pinned_by = auth.uid() where id = p_message_id;
  else
    update public.messages set pinned_at = null, pinned_by = null where id = p_message_id;
  end if;
end;
$$;
revoke all on function public.snapin_toggle_message_pin(uuid) from public, anon;
grant execute on function public.snapin_toggle_message_pin(uuid) to authenticated;
commit;
