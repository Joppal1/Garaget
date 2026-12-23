-- Strava: the sign-in keys (tokens) of each connected user.
-- Run once in Supabase, after schema.sql: SQL Editor -> New query -> paste -> Run.
--
-- Only the server function "strava" may read this table. No activities are stored here: the function
-- passes them on to the browser, because Strava only allows its data to be cached for seven days.
create table if not exists public.strava_accounts (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  athlete_id    bigint not null unique,
  access_token  text not null,
  refresh_token text not null,
  expires_at    timestamptz not null,
  updated_at    timestamptz not null default now()
);

-- Row Level Security without any policy, and no rights: browsers can never reach the tokens.
alter table public.strava_accounts enable row level security;
revoke all on table public.strava_accounts from anon, authenticated;
grant select, insert, update, delete on table public.strava_accounts to service_role;
