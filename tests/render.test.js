// @vitest-environment happy-dom
//
// Render snapshots: boots the whole app in a fake DOM on the built-in sample data and records the
// HTML of every screen and form. They protect refactors of the templates: if the output changes,
// the change must be intended. Time and random ids are fixed so the output is deterministic.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<link[^>]*>/g, '');

/** A small deterministic random number generator (mulberry32). */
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
const sheetHtml = () => document.querySelector('#sheet').innerHTML;
const closeSheet = () => {
  const sheet = document.querySelector('#sheet');
  if (sheet.open) sheet.close();
};

// The app registers listeners on document and window when it loads. Remember them so that each
// test starts with a clean page instead of piling up handlers from earlier boots.
const registered = [];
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
let untrack = [];
function removeListeners() {
  for (const [target, type, fn, options] of registered.splice(0)) target.removeEventListener(type, fn, options);
  for (const fn of untrack.splice(0)) fn();
}

async function boot({ wide }) {
  removeListeners();
  untrack = [trackListeners(document), trackListeners(window)];
  globalThis.confirm = () => true;
  globalThis.alert = () => {};
  vi.resetModules();
  localStorage.clear();
  document.documentElement.innerHTML = indexHtml;
  window.matchMedia = query => ({
    matches: query.includes('min-width: 1000px') ? wide : query.includes('reduced-motion'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.matchMedia = window.matchMedia;
  for (const proto of [window.HTMLDialogElement.prototype]) {
    proto.showModal = function () {
      this.setAttribute('open', '');
    };
    proto.close = function () {
      this.removeAttribute('open');
    };
  }
  await import('../src/app.js');
}

describe.each([
  ['narrow screen', false],
  ['wide screen', true],
])('render snapshots on a %s', (_name, wide) => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(42));
    await boot({ wide });
  });
  afterEach(() => {
    removeListeners();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('bike pages', () => {
    expect($('#title').outerHTML).toMatchSnapshot('title');
    expect($('.topbar').outerHTML).toMatchSnapshot('top bar');
    expect($('#tabs').outerHTML).toMatchSnapshot('tabs');
    expect($('#pager').innerHTML).toMatchSnapshot('pages');
    expect($('#background').innerHTML).toMatchSnapshot('background');
  });

  it('bike forms', () => {
    click($('#add-button'));
    expect(sheetHtml()).toMatchSnapshot('new bike');
    closeSheet();

    click($('[data-action="edit"]'));
    expect(sheetHtml()).toMatchSnapshot('edit bike');
    closeSheet();

    click($('[data-action="ride"]'));
    expect(sheetHtml()).toMatchSnapshot('log ride');
    closeSheet();

    click($('[data-action="component"]'));
    expect(sheetHtml()).toMatchSnapshot('edit component');
    closeSheet();
  });

  it('all components view', () => {
    click($('[data-action="toggle-whole"]'));
    expect($('.page .comps').outerHTML).toMatchSnapshot('comps');
    expect($('.page .actions').outerHTML).toMatchSnapshot('actions');
  });

  it('settings', () => {
    click($('#settings-button'));
    expect(sheetHtml()).toMatchSnapshot('settings');
  });

  it('shoe pages and forms', () => {
    click($('#mode-button'));
    vi.runAllTimers();
    expect($('#title').textContent).toBe('SKOR');
    expect($('#tabs').outerHTML).toMatchSnapshot('shoe tabs');
    expect($('#pager').innerHTML).toMatchSnapshot('shoe pages');

    click($('#add-button'));
    expect(sheetHtml()).toMatchSnapshot('new shoe');
    closeSheet();

    click($('[data-action="edit"]'));
    expect(sheetHtml()).toMatchSnapshot('edit shoe');
    closeSheet();

    click($('[data-action="run"]'));
    expect(sheetHtml()).toMatchSnapshot('log run');
  });

  it('empty states', () => {
    localStorage.clear();
    click($('#settings-button'));
    click($('[data-reset]'));
    expect($('#pager').innerHTML).toMatchSnapshot('empty bikes');
    click($('#mode-button'));
    vi.runAllTimers();
    expect($('#pager').innerHTML).toMatchSnapshot('empty shoes');
  });
});

describe('render safety', () => {
  beforeEach(async () => {
    await boot({ wide: false });
  });
  afterEach(removeListeners);

  it('renders hostile names as text, never as markup', async () => {
    const evil = '<img src=x onerror="window.__pwned=1">';
    const { state } = await import('../src/store.js');
    state.bikes[0].name = evil;
    state.bikes[0].brand = evil;
    state.bikes[0].rides.push({ id: 'r1', date: '2025-06-01T08:00:00.000Z', km: 5, title: evil, source: evil, externalId: null });
    state.bikes[0].components[0].brand = evil;
    state.shoes[0].name = evil;
    click($('#settings-button'));
    click($('[data-samples="bikes"]')); // triggers a render
    closeSheet();

    expect(document.querySelectorAll('img[onerror]')).toHaveLength(0);
    expect(window.__pwned).toBeUndefined();
    expect($('#tabs').textContent).toContain(evil);
  });
});
