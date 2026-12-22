// Sign-in, database and image storage through Supabase.
// The library is imported lazily and only when the Supabase settings are filled in, so the page works
// without an account and offline, and the library is not downloaded in that case.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const enabled = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
const BUCKET = 'images';
let client = null;

async function supabase() {
  if (!enabled) throw new Error('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return client;
}

// MARK: - Sign-in

/** The signed-in user, or null. Also picks up the sign-in when arriving from the link in the email. */
export async function currentUser() {
  if (!enabled) return null;
  const { data } = await (await supabase()).auth.getSession();
  return data.session?.user ?? null;
}

/** Sends a sign-in link. No password is needed: whoever has access to the email gets in. */
export async function sendLoginLink(email) {
  const { error } = await (await supabase()).auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

/** Signs in with the code from the email. Also works if the mail client has already "opened" the link. */
export async function verifyCode(email, code) {
  const { data, error } = await (await supabase()).auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
  return data.user;
}

export async function signOut() {
  await (await supabase()).auth.signOut();
}

// MARK: - The garage

/** The user's whole garage is stored as one document. The row is only visible to its owner. */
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

// MARK: - Images

/** Uploads an image to the user's own folder and returns its URL. */
export async function uploadImage(userId, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const storage = (await supabase()).storage.from(BUCKET);
  const { error } = await storage.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw error;
  return storage.getPublicUrl(path).data.publicUrl;
}

/** Removes an uploaded image when it is replaced. Images that ship with the site (img/…) are left alone. */
export async function removeImage(userId, url) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  if (!url?.includes(marker)) return;
  const path = decodeURIComponent(url.split(marker)[1]);
  if (!path.startsWith(`${userId}/`)) return;
  await (await supabase()).storage.from(BUCKET).remove([path]);
}
