-- Imitación mínima de lo que Supabase trae de fábrica, para probar las
-- migraciones en un Postgres común (local o en CI). No se despliega.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end;
$$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid
);
alter table storage.objects enable row level security;

-- Un bucket del portal, para comprobar que Crearticulo no lo afecta.
insert into storage.buckets (id, name) values ('interface-captures', 'interface-captures') on conflict do nothing;
create policy portal_capturas on storage.objects for all to authenticated
  using (bucket_id = 'interface-captures') with check (bucket_id = 'interface-captures');

create or replace function storage.foldername(name text)
returns text[]
language sql
immutable
as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1];
$$;

grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant references on auth.users to postgres;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant select, insert on storage.objects to authenticated;
grant usage on schema storage to authenticated;
grant all on storage.objects, storage.buckets to service_role;
grant select on auth.users to service_role;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end;
$$;

-- Una tabla que hace de "portal" en public, para comprobar que la migración de
-- Crearticulo no toca nada fuera de su schema.
create table if not exists public.portal_sentinela (id int primary key);
grant select on public.portal_sentinela to anon, authenticated;
