// Calls the server function in supabase/functions/strava, which holds the Strava secret and tokens.
import { supabase } from './supabase.js';

export async function strava(action, params = {}) {
  const { data, error } = await (await supabase()).functions.invoke('strava', { body: { ...params, action } });
  if (!error) return data;
  // The function answers { error: code }. Anything else means that it could not be reached.
  const body = await error.context?.json?.().catch(() => null);
  throw Object.assign(new Error(error.message), { code: typeof body?.error === 'string' ? body.error : 'unavailable' });
}
