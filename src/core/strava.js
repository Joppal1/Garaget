// The Strava connection: signing in to Strava, and fetching activities into the garage.
// The garage is connected when settings.syncFrom is set. Tokens are only on the server.
import { applyActivity, changeGear, forgetSource, syncActivities } from '../activities.js';
import { STRAVA_CLIENT_ID } from '../api/config.js';
import { account, callStrava, save } from './account.js';
import { state } from './state.js';

const SOURCE = 'Strava';
const SCOPE = 'read,activity:read_all,profile:read_all';
const REDIRECT_KEY = 'garage.stravaRedirect';
const MIN_INTERVAL = 10 * 60000;

/** What was fetched last. Only in memory: `gear` and `pending` are Strava's data and are never saved. */
const strava = { owner: null, gear: [], activities: [], pending: [], busy: false, error: null };
let fetchedAt = 0;

/** The above for the signed-in user. Nothing is left over from someone who was signed in before. */
export function stravaState() {
  const owner = account.user?.id ?? null;
  if (strava.owner !== owner) {
    clear();
    strava.owner = owner;
  }
  return strava;
}

export const stravaAvailable = () => Boolean(STRAVA_CLIENT_ID);
export const stravaConnected = () => Boolean(account.user && state.settings.syncFrom);

function clear() {
  Object.assign(strava, { gear: [], activities: [], pending: [], error: null });
  fetchedAt = 0;
}

// MARK: - Connecting

/** The address of Strava's sign-in page. `from` = the first day to fetch activities from. */
export function stravaSignInUrl(from) {
  const check = crypto.randomUUID();
  sessionStorage.setItem(REDIRECT_KEY, JSON.stringify({ check, from: from.toISOString() }));
  const params = new URLSearchParams({
    client_id: STRAVA_CLIENT_ID, response_type: 'code', redirect_uri: location.origin + location.pathname,
    scope: SCOPE, state: check, approval_prompt: 'auto',
  });
  return `https://www.strava.com/oauth/authorize?${params}`;
}

/**
 * Call first thing at start. When the user arrives from Strava this takes the answer out of the address
 * and returns it. The check value proves that the sign-in was started here, in this tab.
 */
export function takeStravaRedirect() {
  const params = new URLSearchParams(location.search);
  let started;
  try { started = JSON.parse(sessionStorage.getItem(REDIRECT_KEY)); } catch { started = null; }
  if (!started || params.get('state') !== started.check) return null;
  sessionStorage.removeItem(REDIRECT_KEY);
  history.replaceState(null, '', location.pathname);
  return { code: params.get('code'), scope: params.get('scope'), from: started.from };
}

/** Finishes the sign-in. Returns whether the garage is connected. Otherwise strava.error says why. */
export async function finishStravaSignIn({ code, scope, from }) {
  stravaState();
  if (!code) { strava.error = 'cancelled'; return false; }
  const user = account.user;
  try {
    await callStrava('connect', { code, scope });
  } catch (error) {
    strava.error = error.code ?? 'unavailable';
    return false;
  }
  if (account.user !== user) return false;
  // Connecting again continues where the last sync stopped, so nothing is counted twice.
  const ended = state.settings.syncEnded;
  state.settings.syncFrom ??= ended > from ? ended : from;
  save();
  await syncStrava({ force: true });
  return true;
}

export async function disconnectStrava() {
  strava.busy = true;
  try {
    await callStrava('disconnect');
    forgetSource(state, SOURCE);
    save();
    clear();
  } catch (error) {
    strava.error = error.code ?? 'unavailable';
  }
  strava.busy = false;
}

// MARK: - Syncing

/** Fetches and applies activities. Without `force`, at most every ten minutes. Returns whether it did. */
export async function syncStrava({ force = false } = {}) {
  if (!stravaAvailable() || !stravaConnected() || stravaState().busy) return false;
  if (!force && Date.now() - fetchedAt < MIN_INTERVAL) return false;
  const user = account.user, from = state.settings.syncFrom;
  strava.busy = true;
  try {
    const { activities, gear } = await callStrava('sync', { from });
    // Signed out, or the garage was replaced meanwhile: the answer no longer fits.
    if (account.user !== user || state.settings.syncFrom !== from) return false;
    fetchedAt = Date.now();
    Object.assign(strava, { gear, activities, error: null });
    applyFetched({ complete: true });
    return true;
  } catch (error) {
    if (account.user !== user) return false;
    strava.error = error.code ?? 'unavailable';
    if (error.code === 'not_connected') {
      // The user has removed the app on Strava.
      forgetSource(state, SOURCE);
      save();
      clear();
      strava.error = 'not_connected';
    }
    return false;
  } finally {
    strava.busy = false;
  }
}

function applyFetched(options) {
  const before = JSON.stringify(state);
  strava.pending = syncActivities(state, SOURCE, strava.activities, options);
  // What has been summed up must not be applied again from memory.
  strava.activities = strava.activities.filter(a => a.date >= state.settings.syncFrom);
  if (JSON.stringify(state) !== before) save();
}

/** Says which bike, wheelset or shoe a Strava gear is. null = nothing. */
export function chooseGear(gearId, target) {
  changeGear(state, gearId, target, strava.activities);
  applyFetched();
  save();
}

/** Says what a waiting activity was done on. null = leave it out of the garage. */
export function chooseActivity(externalId, target) {
  const activity = strava.pending.find(a => a.externalId === externalId);
  if (!activity) return;
  if (target) applyActivity(state, activity, target);
  else state.settings.ignoredActivities = [...(state.settings.ignoredActivities ?? []), externalId];
  applyFetched();
  save();
}
