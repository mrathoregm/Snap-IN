-- Applied on Supabase project qxmrjwugyoqxnvtruznd; migration history version 20261224023352.
-- Snap AI Knowledge Base, Phase 1
-- Owner-private source records, extracted documents, searchable chunks and RLS-safe search.
begin;

create table if not exists public.snap_ai_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  url text not null,
  canonical_url text not null,
  domain text not null,
  title text,
  status text not null default 'saved' check (status in ('saved','fetching','indexed','failed')),
  http_status integer,
  content_hash text,
  last_fetched_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint snap_ai_sources_owner_url_key unique (owner_id, canonical_url)
);

create table if not exists public.snap_ai_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_id uuid not null unique references public.snap_ai_sources(id) on delete cascade,
  title text not null,
  source_url text not null,
  content text not null,
  language text not null default 'und',
  content_hash text not null,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.snap_ai_chunks (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.snap_ai_documents(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  content text not null,
  search_vector tsvector generated always as (to_tsvector('simple'::regconfig, content)) stored,
  created_at timestamptz not null default now(),
  constraint snap_ai_chunks_document_index_key unique (document_id, chunk_index)
);

create index if not exists snap_ai_sources_owner_created_idx on public.snap_ai_sources(owner_id, created_at desc);
create index if not exists snap_ai_documents_owner_created_idx on public.snap_ai_documents(owner_id, created_at desc);
create index if not exists snap_ai_chunks_search_vector_idx on public.snap_ai_chunks using gin(search_vector);
create index if not exists snap_ai_chunks_owner_document_idx on public.snap_ai_chunks(owner_id, document_id, chunk_index);

alter table public.snap_ai_sources enable row level security;
alter table public.snap_ai_documents enable row level security;
alter table public.snap_ai_chunks enable row level security;

drop policy if exists snap_ai_sources_select_own on public.snap_ai_sources;
create policy snap_ai_sources_select_own on public.snap_ai_sources for select to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists snap_ai_documents_select_own on public.snap_ai_documents;
create policy snap_ai_documents_select_own on public.snap_ai_documents for select to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists snap_ai_chunks_select_own on public.snap_ai_chunks;
create policy snap_ai_chunks_select_own on public.snap_ai_chunks for select to authenticated
using ((select auth.uid()) = owner_id);

create or replace function public.snap_ai_search(query_text text, match_count integer default 6)
returns table (chunk_id bigint, document_id uuid, title text, source_url text, content text, rank real)
language sql stable security invoker set search_path = public
as $$
  select c.id, d.id, d.title, d.source_url, c.content,
         ts_rank_cd(c.search_vector, websearch_to_tsquery('simple', query_text))::real
  from public.snap_ai_chunks c
  join public.snap_ai_documents d on d.id = c.document_id
  where c.owner_id = (select auth.uid())
    and d.owner_id = (select auth.uid())
    and c.search_vector @@ websearch_to_tsquery('simple', query_text)
  order by ts_rank_cd(c.search_vector, websearch_to_tsquery('simple', query_text)) desc
  limit greatest(1, least(coalesce(match_count, 6), 20));
$$;

revoke all on function public.snap_ai_search(text, integer) from public, anon;
grant execute on function public.snap_ai_search(text, integer) to authenticated;
grant select on public.snap_ai_sources, public.snap_ai_documents, public.snap_ai_chunks to authenticated;

commit;