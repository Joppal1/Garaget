// Where the garage is stored.
// - Without an account: in the browser's localStorage, the counterpart of SwiftData in the app.
// - Signed in: in Supabase, so it follows along between phone and computer. A copy is also saved
//   locally, so the page opens instantly and works for a while offline.
import { sampleBikes, sampleShoes } from './data.js';
import { normalize } from './core/validate.js';
import { t } from './i18n/index.js';
import * as cloud from './cloud.js';

const LOCAL_KEY = 'garage.v1';
const SKIP_LOGIN_KEY = 'garage.skippedLogin';
const USER_KEY_PREFIX = 'garage.user.';

const empty = () => ({
  version: 1,
  mode: 'bikes',
  bikes: [],
  shoes: [],
  settings: { appearance: 'system', weightKg: 70, language: 'system' },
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
    if (!account.user) alert(t('error.storageFull'));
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
    account.error = t('account.saveFailed');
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

/** Replaces the garage with the contents of an export file. Throws an Error whose message is shown to the user. */
export function importJSON(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(t('error.invalidExport'));
  }
  if (!data || data.version !== 1 || !Array.isArray(data.bikes)) throw new Error(t('error.invalidExport'));
  replaceState(data);
  save();
}

export function resetAll() {
  replaceState(empty());
}
