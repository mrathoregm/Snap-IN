create table if not exists public.api_hub_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('owner','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.api_hub_connections (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('admin','user')),
  owner_id uuid references auth.users(id) on delete cascade,
  provider_id text not null,
  connection_name text not null default 'Default',
  secret_id uuid not null references vault.secrets(id) on delete restrict,
  enabled boolean not null default true,
  status text not null default 'not_tested' check (status in ('not_tested','connected','error','disabled')),
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint api_hub_scope_owner_check check (
    (scope = 'admin' and owner_id is null) or
    (scope = 'user' and owner_id is not null)
  )
);

create unique index if not exists api_hub_admin_connection_unique
  on public.api_hub_connections(provider_id, connection_name) where scope = 'admin';
create unique index if not exists api_hub_user_connection_unique
  on public.api_hub_connections(owner_id, provider_id, connection_name) where scope = 'user';
create index if not exists api_hub_connections_owner_idx
  on public.api_hub_connections(owner_id, scope, enabled);

create table if not exists public.api_hub_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  connection_id uuid references public.api_hub_connections(id) on delete set null,
  action text not null,
  scope text not null check (scope in ('admin','user')),
  provider_id text,
  created_at timestamptz not null default now()
);

alter table public.api_hub_admins enable row level security;
alter table public.api_hub_connections enable row level security;
alter table public.api_hub_audit enable row level security;

revoke all on public.api_hub_admins from anon, authenticated;
revoke all on public.api_hub_connections from anon, authenticated;
revoke all on public.api_hub_audit from anon, authenticated;
grant all on public.api_hub_admins to service_role;
grant all on public.api_hub_connections to service_role;
grant all on public.api_hub_audit to service_role;
grant usage, select on sequence public.api_hub_audit_id_seq to service_role;

create or replace function public.api_hub_create_secret(p_secret text, p_name text, p_description text default '')
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, vault
as $$
declare
  v_id uuid;
begin
  if p_secret is null or length(p_secret) < 8 or length(p_secret) > 12000 then
    raise exception 'Invalid secret length';
  end if;
  v_id := vault.create_secret(p_secret, left(coalesce(p_name, 'Snap-IN API connection'), 120), left(coalesce(p_description, ''), 300), null);
  return v_id;
end;
$$;

create or replace function public.api_hub_read_secret(p_secret_id uuid)
returns text
language sql
security definer
set search_path = pg_catalog, public, vault
as $$
  select ds.decrypted_secret
  from vault.decrypted_secrets ds
  where ds.id = p_secret_id
  limit 1;
$$;

create or replace function public.api_hub_delete_secret(p_secret_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, vault
as $$
begin
  delete from vault.secrets where id = p_secret_id;
  return found;
end;
$$;

revoke all on function public.api_hub_create_secret(text,text,text) from public, anon, authenticated;
revoke all on function public.api_hub_read_secret(uuid) from public, anon, authenticated;
revoke all on function public.api_hub_delete_secret(uuid) from public, anon, authenticated;
grant execute on function public.api_hub_create_secret(text,text,text) to service_role;
grant execute on function public.api_hub_read_secret(uuid) to service_role;
grant execute on function public.api_hub_delete_secret(uuid) to service_role;
