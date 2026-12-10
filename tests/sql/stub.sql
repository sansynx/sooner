-- Stand-ins for what Amplify provides, so the migrations run on plain PostgreSQL.
create schema auth;
create table auth."user" (id text primary key);
create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('app.uid', true), '') $$;
create role authenticated nologin;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
