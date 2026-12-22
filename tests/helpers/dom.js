// Shared setup for tests that boot the whole app in a fake DOM (happy-dom).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';

const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<link[^>]*>/g, '');

/** A small deterministic random number generator (mulberry32), so generated ids are stable. */
export function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const click = el => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
export const $ = sel => document.querySelector(sel);
export const $$ = sel => [...document.querySelectorAll(sel)];
export const sheetHtml = () => $('#sheet').innerHTML;
export const closeSheet = () => {
  if ($('#sheet').open) $('#sheet').close();
};
/** Lets pending promises and zero-delay timers run. */
export const tick = () => new Promise(resolve => setTimeout(resolve, 0));

// The app registers listeners on document and window when it loads. Remember them so that each
// test starts with a clean page instead of piling up handlers from earlier boots.
const registered = [];
let untrack = [];
function trackListeners(target) {
  const original = target.addEventListener.bind(target);
  target.addEventListener = (type, fn, options) => {
    registered.push([target, type, fn, options]);
    return original(type, fn, options);
  };
  return () => {
    target.addEventListener = original;
  };
}
export function removeListeners() {
  for (const [target, type, fn, options] of registered.splice(0)) target.removeEventListener(type, fn, options);
  for (const fn of untrack.splice(0)) fn();
}

/**
 * Boots the app. `wide` selects the two-column layout. `cloud` replaces the Supabase module with a
 * fake: pass an object of overrides (it enables the account UI). Without it the app runs local-only.
 * `locale` is the browser language the app detects. It defaults to Swedish because the snapshots were
 * recorded in Swedish; tests of other languages pass their own. `storage` pre-fills localStorage.
 */
export async function bootApp({ wide = false, cloud = null, locale = 'sv', storage = {} } = {}) {
  removeListeners();
  untrack = [trackListeners(document), trackListeners(window)];
  globalThis.confirm = () => true;
  globalThis.alert = () => {};
  vi.resetModules();
  vi.doUnmock('../../src/cloud.js');
  if (cloud) {
    vi.doMock('../../src/cloud.js', () => ({
      enabled: true,
      currentUser: async () => null,
      sendLoginLink: async () => {},
      verifyCode: async () => ({ id: 'u1', email: 'me@example.com' }),
      signOut: async () => {},
      loadGarage: async () => null,
      saveGarage: async () => {},
      uploadImage: async () => 'https://example.supabase.co/storage/v1/object/public/images/u1/x.webp',
      removeImage: async () => {},
      ...cloud,
    }));
  }
  localStorage.clear();
  for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
  document.documentElement.innerHTML = indexHtml;
  window.matchMedia = query => ({
    matches: query.includes('min-width: 1000px') ? wide : query.includes('reduced-motion'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.matchMedia = window.matchMedia;
  window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  Object.defineProperty(window.navigator, 'languages', { value: [locale], configurable: true });
  await import('../../src/app.js');
}
