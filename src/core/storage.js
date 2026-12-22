// The browser's localStorage: where the garage and a few flags are kept.
//   garage.v1               the garage when not signed in
//   garage.user.<id>        a copy of a signed-in user's garage, so the page opens instantly and works offline
//   garage.skippedLogin     "1" when the user chose to continue without an account
import { normalize } from './validate.js';

export const LOCAL_KEY = 'garage.v1';
export const SKIP_LOGIN_KEY = 'garage.skippedLogin';
export const USER_KEY_PREFIX = 'garage.user.';

/** The key a garage is cached under: the signed-in user's, or the local one. */
export const cacheKeyFor = user => (user ? `${USER_KEY_PREFIX}${user.id}` : LOCAL_KEY);

/** The garage saved under a key, cleaned by the validator, or null if there is none or it is broken. */
export function readGarage(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.version === 1) return normalize(saved);
  } catch {
    /* broken data: start over */
  }
  return null;
}

/** Saves a garage under a key. Returns false if the browser refused, for example when storage is full. */
export function writeGarage(key, garage) {
  try {
    localStorage.setItem(key, JSON.stringify(garage));
    return true;
  } catch {
    return false;
  }
}

export const removeKey = key => localStorage.removeItem(key);

export const skippedLogin = () => localStorage.getItem(SKIP_LOGIN_KEY) === '1';
export const skipLogin = () => localStorage.setItem(SKIP_LOGIN_KEY, '1');
export const forgetSkippedLogin = () => localStorage.removeItem(SKIP_LOGIN_KEY);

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

export function migrateStorageKeys() {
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
