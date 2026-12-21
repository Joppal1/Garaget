// Inloggning, databas och bildlagring via Supabase.
// Laddas bara när config.js är ifylld, så att sidan fungerar utan konto och utan nät.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const enabled = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
const BUCKET = 'images';
let client = null;

async function supabase() {
  if (!enabled) throw new Error('Supabase är inte inställt i js/config.js.');
  if (!client) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return client;
}

// MARK: - Inloggning

/** Den inloggade användaren, eller null. Tar också emot inloggningen när man kommer från länken i mejlet. */
export async function currentUser() {
  if (!enabled) return null;
  const { data } = await (await supabase()).auth.getSession();
  return data.session?.user ?? null;
}

/** Skickar en inloggningslänk. Inget lösenord behövs: den som har tillgång till mejlen kommer in. */
export async function sendLoginLink(email) {
  const { error } = await (await supabase()).auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

/** Loggar in med koden från mejlet. Fungerar även om mejlprogrammet redan har "öppnat" länken. */
export async function verifyCode(email, code) {
  const { data, error } = await (await supabase()).auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
  return data.user;
}

export async function signOut() {
  await (await supabase()).auth.signOut();
}

// MARK: - Garaget

/** Hela användarens garage sparas som ett dokument. Raden syns bara för sin ägare. */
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

// MARK: - Bilder

/** Laddar upp en bild till användarens egen mapp och returnerar dess adress. */
export async function uploadImage(userId, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const storage = (await supabase()).storage.from(BUCKET);
  const { error } = await storage.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw error;
  return storage.getPublicUrl(path).data.publicUrl;
}

/** Tar bort en uppladdad bild när den byts ut. Bilder som följer med sidan (img/…) lämnas. */
export async function removeImage(userId, url) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  if (!url?.includes(marker)) return;
  const path = decodeURIComponent(url.split(marker)[1]);
  if (!path.startsWith(`${userId}/`)) return;
  await (await supabase()).storage.from(BUCKET).remove([path]);
}
