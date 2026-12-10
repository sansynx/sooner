-- Provider shim for plain PostgreSQL (Neon). Amplify's managed Postgres provides these objects itself,
-- so this file is applied only when DB_PROVIDER=neon. It never runs on Amplify.
create schema if not exists auth;
create table if not exists auth."user" (id text primary key);
create or replace function auth.uid() returns text language sql stable as
  $$ select nullif(current_setting('app.uid', true), '') $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
