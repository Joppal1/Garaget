// Var garaget sparas.
// - Utan konto: i webbläsarens localStorage, motsvarigheten till SwiftData i appen.
// - Inloggad: i Supabase, så att det följer med mellan mobil och dator. En kopia sparas också
//   lokalt, så att sidan öppnas direkt och klarar en stund utan nät.
import { sampleBikes, sampleShoes, uid, CATEGORIES, BIKE_TYPES, FOAMS, BACKGROUNDS } from './data.js';
import { SUPABASE_URL } from './config.js';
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
const cacheKey = () => (account.user ? `cykelgarage.user.${account.user.id}` : LOCAL_KEY);

function readLocal(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.version === 1) return normalize(saved);
  } catch { /* trasig data: börja om */ }
  return null;
}

// MARK: - Validering
// Allt som kommer utifrån (importerad fil, kontot, localStorage) byggs om fält för fält, så att
// okända fält försvinner och varje värde har rätt typ innan det når sidan.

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

// Måste ligga efter valideringen ovan, eftersom readLocal använder den när modulen laddas.
export const state = readLocal(LOCAL_KEY) ?? { ...empty(), bikes: sampleBikes(), shoes: sampleShoes() };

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
  } catch {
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
  // Ta bort den lokala kopian av kontots garage, så att den inte ligger kvar på en delad dator.
  // Är något ännu inte sparat till kontot behålls den, annars försvinner ändringarna.
  if (!pending) localStorage.removeItem(cacheKey());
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
