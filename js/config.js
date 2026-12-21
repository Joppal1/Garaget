// Supabase-projektets adress och publika nyckel.
// Hittas i Supabase under Project Settings → API (eller Connect).
//
// Båda får ligga i koden: nyckeln är publik och når bara det som databasens
// säkerhetsregler (Row Level Security, se supabase/schema.sql) tillåter.
// Lägg ALDRIG in en "secret key" eller "service_role key" här.
//
// Lämnas fälten tomma fungerar sidan som förut, med allt sparat i webbläsaren.

export const SUPABASE_URL = 'https://dptsswlvvwazgpyxwxwy.supabase.co';               // t.ex. 'https://abcdefgh.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_DxGOKT9jQLPDxJA-Ce2QSw_edPhUdno';   // t.ex. 'sb_publishable_...' (eller den äldre anon-nyckeln)
