// The Supabase client. The library is imported lazily and only when the Supabase settings are
// filled in, so the page works without an account and offline, and the library is not downloaded
// in that case.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const enabled = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

/** The name of the storage bucket for pictures. */
export const BUCKET = 'images';

let client = null;

export async function supabase() {
  if (!enabled) throw new Error('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return client;
}
