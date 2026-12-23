// The Supabase project's URL and public key, read from environment variables at build time.
//
// - Locally: copy .env.example to .env.local and fill it in (the file is git-ignored).
// - On Vercel: set the same two variables under Project Settings → Environment Variables.
// - Found in Supabase under Project Settings → API (or Connect).
//
// Both values are safe to ship to the browser: the key is public and only reaches what the
// database's security rules (Row Level Security, see supabase/schema.sql) allow.
// NEVER put a "secret key" or "service_role key" in a VITE_ variable.
//
// If they are empty the page works without an account, with everything saved in the browser.

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? '';
export const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';

/** The Strava app's Client ID, which is public. Empty = no Strava. The Client Secret only lives in Supabase. */
export const STRAVA_CLIENT_ID = import.meta.env.VITE_STRAVA_CLIENT_ID ?? '';
