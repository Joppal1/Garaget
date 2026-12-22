// The user's whole garage is stored as one document. The row is only visible to its owner.
import { supabase } from './supabase.js';

/** The saved garage for a user as { data, updated_at }, or null if there is none yet. */
export async function loadGarage(userId) {
  const { data, error } = await (await supabase())
    .from('garages').select('data, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveGarage(userId, garage) {
  const { error } = await (await supabase())
    .from('garages')
    .upsert({ user_id: userId, data: garage, updated_at: new Date().toISOString() });
  if (error) throw error;
}
