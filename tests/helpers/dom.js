// Shared setup for tests that boot the whole app in a fake DOM (happy-dom).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { createFakeBackend } from './fakeBackend.js';
import { demoGarage } from './garage.js';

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
 * fake (tests/helpers/fakeBackend.js): pass an object of overrides, even an empty one, to enable the
 * account UI. Without it the app runs local-only.
 * `locale` is the browser language the app detects. It defaults to Swedish because the snapshots were
 * recorded in Swedish; tests of other languages pass their own. `storage` pre-fills localStorage,
 * by default with the garage in tests/helpers/garage.js.
 */
export async function bootApp({ wide = false, cloud = null, locale = 'sv', storage = {} } = {}) {
  removeListeners();
  untrack = [trackListeners(document), trackListeners(window)];
  globalThis.confirm = () => true;
  globalThis.alert = () => {};
  vi.resetModules();
  vi.doUnmock('../../src/api/index.js');
  if (cloud) vi.doMock('../../src/api/index.js', () => ({ backend: createFakeBackend(cloud) }));
  localStorage.clear();
  if (!('garage.v1' in storage)) localStorage.setItem('garage.v1', JSON.stringify(demoGarage()));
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
  await import('../../src/main.js');
}
