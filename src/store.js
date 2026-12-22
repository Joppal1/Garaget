// Where the garage is stored.
// - Without an account: in the browser's localStorage, the counterpart of SwiftData in the app.
// - Signed in: in Supabase, so it follows along between phone and computer. A copy is also saved
//   locally, so the page opens instantly and works for a while offline.
import { sampleBikes, sampleShoes, uid, CATEGORIES, BIKE_TYPES, FOAMS, BACKGROUNDS } from './data.js';
import { SUPABASE_URL } from './config.js';
import * as cloud from './cloud.js';

const LOCAL_KEY = 'garage.v1';
const SKIP_LOGIN_KEY = 'garage.skippedLogin';
const USER_KEY_PREFIX = 'garage.user.';

const empty = () => ({
  version: 1,
  mode: 'bikes',
  bikes: [],
  shoes: [],
  settings: { appearance: 'system', weightKg: 70 },
  selected: { bikes: null, shoes: null },
});

/** Signed-in user ({ id, email }) or null. */
export const account = { user: null, syncing: false, error: null };
const cacheKey = () => (account.user ? `${USER_KEY_PREFIX}${account.user.id}` : LOCAL_KEY);

function readLocal(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.version === 1) return normalize(saved);
  } catch { /* broken data: start over */ }
  return null;
}

// MARK: - Validation
// Everything that comes from outside (imported file, the account, localStorage) is rebuilt field by field, so that
// unknown fields disappear and every value has the right type before it reaches the page.

const MAX_TEXT = 200, MAX_ITEMS = 5000;
const ID_RE = /^[\w-]{1,64}$/;
const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const BUNDLED_IMAGE_RE = /^img\/[\w.-]+\.(?:webp|png|jpe?g|svg)$/;
const STORAGE_PREFIX = SUPABASE_URL ? `${SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/public/images/` : null;

const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const list = v => (Array.isArray(v) ? v.slice(0, MAX_ITEMS).map(obj) : []);
const text = (v, fallback = '') => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : fallback);
const textOrNull = v => (typeof v === 'string' && v ? v.slice(0, MAX_TEXT) : null);
const finite = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const positive = (v, fallback) => (finite(v, 0) > 0 ? v : fallback);
const finiteOrNull = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const oneOf = (v, allowed, fallback) => (typeof v === 'string' && Object.hasOwn(allowed, v) ? v : fallback);
const id = v => (typeof v === 'string' && ID_RE.test(v) ? v : uid());
const iso = v => { const d = new Date(typeof v === 'string' ? v : NaN); return isNaN(d) ? new Date().toISOString() : d.toISOString(); };
const image = v => {
  if (typeof v !== 'string') return null;
  if (BUNDLED_IMAGE_RE.test(v) || DATA_IMAGE_RE.test(v)) return v;
  return STORAGE_PREFIX && v.startsWith(STORAGE_PREFIX) && /^[\w./%-]+$/.test(v.slice(STORAGE_PREFIX.length)) ? v : null;
};

const cleanHistory = h => list(h).map(x => ({ date: iso(x.date), km: finite(x.km), brand: text(x.brand), model: text(x.model) }));
const cleanComponent = c => ({
  id: id(c.id),
  category: oneOf(c.category, CATEGORIES, 'chain'),
  name: text(c.name, 'Komponent'),
  brand: text(c.brand), model: text(c.model),
  installedAt: iso(c.installedAt),
  km: finite(c.km),
  lifespanKm: finiteOrNull(c.lifespanKm), lifespanDays: finiteOrNull(c.lifespanDays),
  ...(c.history ? { history: cleanHistory(c.history) } : {}),
});
const cleanRide = r => ({
  id: id(r.id), date: iso(r.date), km: finite(r.km),
  title: textOrNull(r.title), source: textOrNull(r.source), externalId: textOrNull(r.externalId),
});
const cleanRun = r => ({
  id: id(r.id), date: iso(r.date), km: finite(r.km), minutes: finiteOrNull(r.minutes),
  title: textOrNull(r.title), source: textOrNull(r.source),
});
const cleanBike = b => ({
  id: id(b.id),
  name: text(b.name, 'Ny cykel'), brand: text(b.brand), model: text(b.model),
  year: finiteOrNull(b.year),
  type: oneOf(b.type, BIKE_TYPES, 'road'),
  brakes: b.brakes === 'rim' ? 'rim' : 'disc',
  image: image(b.image), hue: finiteOrNull(b.hue), sat: finiteOrNull(b.sat),
  background: oneOf(b.background, BACKGROUNDS, 'automatic'),
  startKm: finite(b.startKm),
  createdAt: iso(b.createdAt),
  rides: list(b.rides).map(cleanRide),
  components: list(b.components).map(cleanComponent),
});
const cleanShoe = s => {
  const foam = oneOf(s.foam, FOAMS, 'eva');
  return {
    id: id(s.id),
    name: text(s.name, 'Ny sko'), brand: text(s.brand), model: text(s.model),
    sizeEU: positive(s.sizeEU, 42), foam,
    recoveryHours: positive(s.recoveryHours, FOAMS[foam].hours),
    lifespanKm: positive(s.lifespanKm, FOAMS[foam].km),
    startKm: finite(s.startKm),
    image: image(s.image), hue: finiteOrNull(s.hue), sat: finiteOrNull(s.sat),
    background: oneOf(s.background, BACKGROUNDS, 'automatic'),
    retired: s.retired === true, flipped: s.flipped === true,
    createdAt: iso(s.createdAt),
    runs: list(s.runs).map(cleanRun),
  };
};

function normalize(data) {
  const d = obj(data), settings = obj(d.settings), selected = obj(d.selected);
  const weight = finite(settings.weightKg, 70);
  return {
    version: 1,
    mode: d.mode === 'shoes' ? 'shoes' : 'bikes',
    bikes: list(d.bikes).map(cleanBike),
    shoes: list(d.shoes).map(cleanShoe),
    settings: {
      appearance: ['system', 'light', 'dark'].includes(settings.appearance) ? settings.appearance : 'system',
      weightKg: weight >= 30 && weight <= 200 ? weight : 70,
    },
    selected: {
      bikes: typeof selected.bikes === 'string' && ID_RE.test(selected.bikes) ? selected.bikes : null,
      shoes: typeof selected.shoes === 'string' && ID_RE.test(selected.shoes) ? selected.shoes : null,
    },
  };
}

// MARK: - Storage key migration

// Earlier versions used Swedish key names. Copy each old entry to its new key, and only remove the
// old one after the new one reads back identically, so a failed write never loses saved data.
const LEGACY_KEYS = { 'cykelgarage.v1': LOCAL_KEY, 'cykelgarage.utanKonto': SKIP_LOGIN_KEY };
const LEGACY_USER_KEY_PREFIX = 'cykelgarage.user.';

function migrateKey(oldKey, newKey) {
  const value = localStorage.getItem(oldKey);
  if (value === null) return;
  if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, value);
  if (localStorage.getItem(newKey) === value) localStorage.removeItem(oldKey);
}

function migrateStorageKeys() {
  try {
    const userKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(LEGACY_USER_KEY_PREFIX)) userKeys.push(key);
    }
    for (const key of userKeys) migrateKey(key, USER_KEY_PREFIX + key.slice(LEGACY_USER_KEY_PREFIX.length));
    for (const [oldKey, newKey] of Object.entries(LEGACY_KEYS)) migrateKey(oldKey, newKey);
  } catch {
    /* storage unavailable or full: keep using whatever is there */
  }
}

// Must come after the validation above, since readLocal uses it when the module loads.
migrateStorageKeys();
export const state = readLocal(LOCAL_KEY) ?? { ...empty(), bikes: sampleBikes(), shoes: sampleShoes() };

function replaceState(data) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, normalize(data));
}

// MARK: - Saving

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
  } catch {
    pending = true;
    account.error = 'Kunde inte spara till kontot. Försöker igen.';
    clearTimeout(remoteTimer);
    remoteTimer = setTimeout(pushRemote, 5000);
  }
  account.syncing = false; notify();
}

/** Saves immediately, e.g. when the tab is hidden or before sign-out. */
export async function flush() {
  clearTimeout(remoteTimer);
  await pushRemote();
}

// MARK: - Account

export const cloudEnabled = cloud.enabled;
export const skippedLogin = () => localStorage.getItem(SKIP_LOGIN_KEY) === '1';
export const skipLogin = () => localStorage.setItem(SKIP_LOGIN_KEY, '1');
export const sendLoginLink = email => cloud.sendLoginLink(email);
export const currentUser = () => cloud.currentUser();
export const verifyCode = (email, code) => cloud.verifyCode(email, code);

/**
 * Switches to the user's account. The first time, the garage in the browser is moved in,
 * with the images uploaded. After that the account's garage is what counts.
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

/** Fetches the latest version, e.g. when returning to the tab after changing something on the phone. */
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
  // Remove the local copy of the account's garage, so it doesn't stay on a shared computer.
  // If something isn't saved to the account yet it is kept, otherwise the changes would be lost.
  if (!pending) localStorage.removeItem(cacheKey());
  account.user = null;
  replaceState(readLocal(LOCAL_KEY) ?? { ...empty(), bikes: sampleBikes(), shoes: sampleShoes() });
}

// MARK: - Images

/** Signed in: the image is uploaded and stored as a URL. Otherwise it is stored in the browser. */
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
      try { item.image = await cloud.uploadImage(account.user.id, item.image); } catch { /* keep the local one */ }
    }
  }
}

// MARK: - Samples, export and import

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
