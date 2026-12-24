-- Keep Chat Lock password-reset requests live in the chat list and indexed for fast lookup.
create index if not exists chat_lock_reset_friend_pending_created_idx
  on public.chat_lock_reset_requests (friend_id, status, created_at desc);
create index if not exists chat_lock_reset_requester_created_idx
  on public.chat_lock_reset_requests (requester_id, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_lock_reset_requests'
  ) then
    alter publication supabase_realtime add table public.chat_lock_reset_requests;
  end if;
end $$;
