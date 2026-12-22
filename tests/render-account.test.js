// @vitest-environment happy-dom
//
// Render snapshots for the account parts of the UI (sign-in view, account button and menu, account
// section in settings). The Supabase client is replaced by a fake, so nothing touches the network.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<link[^>]*>/g, '');

function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const click = el => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
const $ = sel => document.querySelector(sel);
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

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
function removeListeners() {
  for (const [target, type, fn, options] of registered.splice(0)) target.removeEventListener(type, fn, options);
  for (const fn of untrack.splice(0)) fn();
}

const EVIL_EMAIL = '"><img src=x onerror=alert(1)>@example.com';

async function boot({ user }) {
  removeListeners();
  untrack = [trackListeners(document), trackListeners(window)];
  vi.resetModules();
  vi.doMock('../src/cloud.js', () => ({
    enabled: true,
    currentUser: async () => user,
    sendLoginLink: async () => {},
    verifyCode: async () => user ?? { id: 'u1', email: 'me@example.com' },
    signOut: async () => {},
    loadGarage: async () => null,
    saveGarage: async () => {},
    uploadImage: async () => 'https://example.supabase.co/storage/v1/object/public/images/u1/x.webp',
    removeImage: async () => {},
  }));
  localStorage.clear();
  document.documentElement.innerHTML = indexHtml;
  document.body.querySelectorAll('#login').forEach(el => el.remove());
  window.matchMedia = query => ({
    matches: query.includes('reduced-motion'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.matchMedia = window.matchMedia;
  globalThis.confirm = () => true;
  globalThis.alert = () => {};
  window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  await import('../src/app.js');
}

describe('account UI', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(3));
  });
  afterEach(() => {
    removeListeners();
    vi.doUnmock('../src/cloud.js');
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('signed out: login pill, login view and the code step', async () => {
    await boot({ user: null });
    expect($('#account').outerHTML).toMatchSnapshot('account button');
    expect($('#login').outerHTML).toMatchSnapshot('login view');

    const form = $('#login form');
    form.elements.email.value = 'me+<b>x</b>@example.com';
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    await tick();
    expect($('#login form').innerHTML).toMatchSnapshot('code step');
    expect($('#login img[onerror]')).toBeNull();
  });

  it('signed in: avatar, menu and the account section in settings', async () => {
    await boot({ user: { id: 'u1', email: EVIL_EMAIL } });
    expect($('#account').outerHTML).toMatchSnapshot('avatar and menu');
    expect(document.querySelectorAll('img[onerror]')).toHaveLength(0);

    click($('[data-menu-settings]'));
    expect($('#sheet').innerHTML).toMatchSnapshot('settings signed in');
    expect(document.querySelectorAll('img[onerror]')).toHaveLength(0);
  });
});
