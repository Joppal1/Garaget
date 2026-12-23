// Saving, and the account: where the garage is kept and how it follows the user.
// - Without an account: in the browser's localStorage, the counterpart of SwiftData in the app.
// - Signed in: in the backend (Supabase), so it follows along between phone and computer. A copy is
//   also saved locally, so the page opens instantly and works for a while offline.
import { backend as realBackend } from '../api/index.js';
import { t } from '../i18n/index.js';
import {
  cacheKeyFor, forgetSkippedLogin, readGarage, removeKey, skipLogin, skippedLogin, writeGarage,
} from './storage.js';
import { localGarage, replaceState, state } from './state.js';

let backend = realBackend;

/** Replaces the backend, for tests. Call it before anything else uses the account. */
export function setBackend(next) {
  backend = next;
}

/** Signed-in user ({ id, email }) or null, and the sync status shown next to it. */
export const account = { user: null, syncing: false, error: null };

/** Whether accounts are available at all (the Supabase settings are filled in). */
export const cloudEnabled = () => backend.enabled;

export { skipLogin, skippedLogin };
export const sendLoginLink = email => backend.sendLoginLink(email);
export const currentUser = () => backend.currentUser();
export const verifyCode = (email, code) => backend.verifyCode(email, code);

/** Calls the Strava server function. See Backend in src/api/index.js. */
export const callStrava = (action, params) => backend.strava(action, params);

const cacheKey = () => cacheKeyFor(account.user);

// MARK: - Saving

const SAVE_DELAY = 800;
const RETRY_DELAY = 5000;

let remoteTimer = 0;
let pending = false;
const listeners = new Set();
export const onSyncChange = fn => listeners.add(fn);
const notify = () => listeners.forEach(fn => fn());

/** Saves the garage in the browser now, and to the account a moment later (several changes go together). */
export function save() {
  if (!writeGarage(cacheKey(), state) && !account.user) alert(t('error.storageFull'));
  if (account.user) {
    pending = true;
    clearTimeout(remoteTimer);
    remoteTimer = setTimeout(pushRemote, SAVE_DELAY);
  }
  return true;
}

async function pushRemote() {
  if (!account.user || !pending) return;
  pending = false;
  account.syncing = true; notify();
  try {
    await backend.saveGarage(account.user.id, state);
    account.error = null;
  } catch {
    pending = true;
    account.error = t('account.saveFailed');
    clearTimeout(remoteTimer);
    remoteTimer = setTimeout(pushRemote, RETRY_DELAY);
  }
  account.syncing = false; notify();
}

/** Saves to the account immediately, e.g. when the tab is hidden or before sign-out. */
export async function flush() {
  clearTimeout(remoteTimer);
  await pushRemote();
}

// MARK: - Account

/**
 * Switches to the user's account. The first time, the garage in the browser is moved in,
 * with the images uploaded. After that the account's garage is what counts.
 */
export async function useAccount(user) {
  account.user = { id: user.id, email: user.email };
  forgetSkippedLogin();
  const cached = readGarage(cacheKey());
  if (cached) replaceState(cached);

  const remote = await backend.loadGarage(user.id);
  if (remote?.data) {
    replaceState(remote.data);
  } else {
    if (!cached) replaceState(localGarage());
    await uploadLocalImages();
    await backend.saveGarage(user.id, state);
  }
  writeGarage(cacheKey(), state);
}

/** Fetches the latest version, e.g. when returning to the tab after changing something on the phone. */
export async function refreshFromAccount() {
  if (!account.user || pending) return false;
  const remote = await backend.loadGarage(account.user.id);
  if (!remote?.data || JSON.stringify(remote.data) === JSON.stringify(state)) return false;
  replaceState(remote.data);
  writeGarage(cacheKey(), state);
  return true;
}

export async function logOut() {
  await flush();
  await backend.signOut();
  // Remove the local copy of the account's garage, so it doesn't stay on a shared computer.
  // If something isn't saved to the account yet it is kept, otherwise the changes would be lost.
  if (!pending) removeKey(cacheKey());
  account.user = null;
  replaceState(localGarage());
}

// MARK: - Images

/** Signed in: the image is uploaded and stored as a URL. Otherwise it is stored in the browser. */
export async function storeImage(dataUrl, previous) {
  if (!account.user) return dataUrl;
  const url = await backend.uploadImage(account.user.id, dataUrl);
  if (previous) backend.removeImage(account.user.id, previous).catch(() => {});
  return url;
}

export function forgetImage(url) {
  if (account.user && url) backend.removeImage(account.user.id, url).catch(() => {});
}

async function uploadLocalImages() {
  for (const item of [...state.bikes, ...state.shoes]) {
    if (item.image?.startsWith('data:')) {
      try { item.image = await backend.uploadImage(account.user.id, item.image); } catch { /* keep the local one */ }
    }
  }
}
