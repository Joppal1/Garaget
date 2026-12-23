-- Garage: databas och bildlagring i Supabase.
-- Kör hela filen en gång i Supabase: SQL Editor → New query → klistra in → Run.

-- 1. Varje användares garage som ett dokument (samma format som webbsidan använder).
create table if not exists public.garages (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- Gör tabellen nåbar för inloggade via sidans API (behövs när "Grant API access to new
-- tables automatically" är avstängt). Säkerhetsreglerna nedan bestämmer vilka rader.
grant select, insert, update, delete on table public.garages to authenticated;
revoke all on table public.garages from anon;

-- Row Level Security: man kan bara läsa och ändra sin egen rad.
alter table public.garages enable row level security;

drop policy if exists "Läsa eget garage" on public.garages;
create policy "Läsa eget garage" on public.garages
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Skapa eget garage" on public.garages;
create policy "Skapa eget garage" on public.garages
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Ändra eget garage" on public.garages;
create policy "Ändra eget garage" on public.garages
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Ta bort eget garage" on public.garages;
create policy "Ta bort eget garage" on public.garages
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 2. Bilder: en mapp per användare, images/<användar-id>/<fil>.
-- Mappen är publik för läsning (adresserna är slumpade och går inte att gissa),
-- men bara ägaren kan lägga till, byta och ta bort bilder i sin mapp.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

-- Läsrätt i den egna mappen behövs för att kunna ta bort och byta bilder via API:t.
drop policy if exists "Se egna bilder" on storage.objects;
create policy "Se egna bilder" on storage.objects
  for select to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Ladda upp egna bilder" on storage.objects;
create policy "Ladda upp egna bilder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Ändra egna bilder" on storage.objects;
create policy "Ändra egna bilder" on storage.objects
  for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Ta bort egna bilder" on storage.objects;
create policy "Ta bort egna bilder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);
