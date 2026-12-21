// Var garaget sparas.
// - Utan konto: i webbläsarens localStorage, motsvarigheten till SwiftData i appen.
// - Inloggad: i Supabase, så att det följer med mellan mobil och dator. En kopia sparas också
//   lokalt, så att sidan öppnas direkt och klarar en stund utan nät.
import { sampleBikes, sampleShoes } from './data.js';
import * as cloud from './cloud.js';

const LOCAL_KEY = 'cykelgarage.v1';
const SKIP_LOGIN_KEY = 'cykelgarage.utanKonto';

const empty = () => ({
  version: 1,
  mode: 'bikes',
  bikes: [],
  shoes: [],
  settings: { appearance: 'system', weightKg: 70 },
  selected: { bikes: null, shoes: null },
});

/** Inloggad användare ({ id, email }) eller null. */
export const account = { user: null, syncing: false, error: null };
export const state = readLocal(LOCAL_KEY) ?? { ...empty(), bikes: sampleBikes(), shoes: sampleShoes() };

const cacheKey = () => (account.user ? `cykelgarage.user.${account.user.id}` : LOCAL_KEY);

function readLocal(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.version === 1) return normalize(saved);
  } catch { /* trasig data: börja om */ }
  return null;
}

function normalize(data) {
  return { ...empty(), ...data, settings: { ...empty().settings, ...data.settings }, selected: { ...empty().selected, ...data.selected } };
}

function replaceState(data) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, normalize(data));
}

// MARK: - Spara

let remoteTimer = 0;
let pending = false;
const listeners = new Set();
export const onSyncChange = fn => listeners.add(fn);
const notify = () => listeners.forEach(fn => fn());

export function save() {
  try {
    localStorage.setItem(cacheKey(), JSON.stringify(state));
  } catch {
    if (!account.user) alert('Kunde inte spara. Webbläsarens lagring är full, prova att använda mindre bilder.');
  }
  if (account.user) {
    pending = true;
    clearTimeout(remoteTimer);
    remoteTimer = setTimeout(pushRemote, 800);
  }
  return true;
}

async function pushRemote() {
  if (!account.user || !pending) return;
  pending = false;
  account.syncing = true; notify();
  try {
    await cloud.saveGarage(account.user.id, state);
    account.error = null;
  } catch (error) {
    pending = true;
    account.error = 'Kunde inte spara till kontot. Försöker igen.';
    clearTimeout(remoteTimer);
    remoteTimer = setTimeout(pushRemote, 5000);
  }
  account.syncing = false; notify();
}

/** Sparar direkt, t.ex. när fliken göms eller innan utloggning. */
export async function flush() {
  clearTimeout(remoteTimer);
  await pushRemote();
}

// MARK: - Konto

export const cloudEnabled = cloud.enabled;
export const skippedLogin = () => localStorage.getItem(SKIP_LOGIN_KEY) === '1';
export const skipLogin = () => localStorage.setItem(SKIP_LOGIN_KEY, '1');
export const sendLoginLink = email => cloud.sendLoginLink(email);
export const currentUser = () => cloud.currentUser();
export const verifyCode = (email, code) => cloud.verifyCode(email, code);

/**
 * Byter till användarens konto. Första gången flyttas garaget som finns i webbläsaren in,
 * med bilderna uppladdade. Därefter är det kontots garage som gäller.
 */
export async function useAccount(user) {
  account.user = { id: user.id, email: user.email };
  localStorage.removeItem(SKIP_LOGIN_KEY);
  const cached = readLocal(cacheKey());
  if (cached) replaceState(cached);

  const remote = await cloud.loadGarage(user.id);
  if (remote?.data) {
    replaceState(remote.data);
  } else {
    if (!cached) replaceState(readLocal(LOCAL_KEY) ?? { ...empty(), bikes: sampleBikes(), shoes: sampleShoes() });
    await uploadLocalImages();
    await cloud.saveGarage(user.id, state);
  }
  localStorage.setItem(cacheKey(), JSON.stringify(state));
}

/** Hämtar senaste versionen, t.ex. när man kommer tillbaka till fliken efter att ha ändrat i mobilen. */
export async function refreshFromAccount() {
  if (!account.user || pending) return false;
  const remote = await cloud.loadGarage(account.user.id);
  if (!remote?.data || JSON.stringify(remote.data) === JSON.stringify(state)) return false;
  replaceState(remote.data);
  localStorage.setItem(cacheKey(), JSON.stringify(state));
  return true;
}

export async function logOut() {
  await flush();
  await cloud.signOut();
  account.user = null;
  replaceState(readLocal(LOCAL_KEY) ?? { ...empty(), bikes: sampleBikes(), shoes: sampleShoes() });
}

// MARK: - Bilder

/** Inloggad: bilden laddas upp och sparas som en adress. Annars sparas den i webbläsaren. */
export async function storeImage(dataUrl, previous) {
  if (!account.user) return dataUrl;
  const url = await cloud.uploadImage(account.user.id, dataUrl);
  if (previous) cloud.removeImage(account.user.id, previous).catch(() => {});
  return url;
}

export function forgetImage(url) {
  if (account.user && url) cloud.removeImage(account.user.id, url).catch(() => {});
}

async function uploadLocalImages() {
  for (const item of [...state.bikes, ...state.shoes]) {
    if (item.image?.startsWith('data:')) {
      try { item.image = await cloud.uploadImage(account.user.id, item.image); } catch { /* behåll den lokala */ }
    }
  }
}

// MARK: - Exempel, export och import

export function insertSamples(kind) {
  const names = new Set(state[kind].map(x => x.name));
  const fresh = (kind === 'bikes' ? sampleBikes() : sampleShoes()).filter(x => !names.has(x.name));
  state[kind].push(...fresh);
  save();
  return fresh.length;
}

export function exportJSON() {
  return new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
}

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || data.version !== 1 || !Array.isArray(data.bikes)) throw new Error('Filen är inte en Cykelgarage-export.');
  replaceState(data);
  save();
}

export function resetAll() {
  replaceState(empty());
}
