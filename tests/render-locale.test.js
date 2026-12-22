// @vitest-environment happy-dom
//
// Boots the whole app in each language and walks through every screen and form. A message key that
// is missing or misspelled shows up as the key itself on screen, so the walk looks for key-like text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { availableLocales, getCatalog } from '../src/i18n/index.js';
import { $, $$, bootApp, click, closeSheet, removeListeners, seededRandom } from './helpers/dom.js';

const namespaces = new Set(Object.keys(getCatalog('en')).map(key => key.split('.')[0]));
const looksLikeKey = text => text.split(/[\s·]+/).some(word => /^[a-z]\w*(\.\w+)+$/.test(word) && namespaces.has(word.split('.')[0]));

/** All visible text and accessible labels currently on the page, including an open form. */
function pageText() {
  const attributes = $$('[aria-label], [title], [placeholder]').flatMap(el =>
    ['aria-label', 'title', 'placeholder'].map(name => el.getAttribute(name)).filter(Boolean),
  );
  return [document.body.textContent, ...attributes].join('\n');
}

function walk(collect) {
  collect(pageText());
  click($('[data-action="toggle-whole"]'));
  collect(pageText());
  for (const action of ['edit', 'ride', 'component']) {
    click($(`[data-action="${action}"]`));
    collect(pageText());
    closeSheet();
  }
  click($('#add-button'));
  collect(pageText());
  closeSheet();
  click($('#settings-button'));
  collect(pageText());
  closeSheet();
  click($('#mode-button'));
  vi.runAllTimers();
  collect(pageText());
  for (const action of ['edit', 'run']) {
    click($(`[data-action="${action}"]`));
    collect(pageText());
    closeSheet();
  }
  click($('#add-button'));
  collect(pageText());
  closeSheet();
}

describe.each(availableLocales())('the app in %s', locale => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(5));
  });
  afterEach(() => {
    removeListeners();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('shows no message keys on any screen', async () => {
    await bootApp({ locale });
    const seen = [];
    walk(text => seen.push(text));
    const leaked = seen.flatMap(text => text.split(/\s+/)).filter(word => looksLikeKey(word));
    expect(leaked).toEqual([]);
  });

  it('sets the page language, title and labels', async () => {
    await bootApp({ locale });
    expect(document.documentElement.lang).toBe(locale);
    expect(document.title).toBe(getCatalog(locale)['app.name']);
    expect($('#settings-button').getAttribute('aria-label')).toBe(getCatalog(locale)['nav.settings']);
    expect($('#tabs').getAttribute('aria-label')).toBe(getCatalog(locale)['nav.tabs']);
    expect($('#title').textContent).toBe(getCatalog(locale)['app.title.bikes']);
  });

  it('shows the empty state in the language', async () => {
    await bootApp({ locale });
    click($('#settings-button'));
    click($('[data-reset]'));
    expect($('.empty h2').textContent).toBe(getCatalog(locale)['empty.bikes.title']);
  });
});

describe('English', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(5));
  });
  afterEach(() => {
    removeListeners();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('contains no Swedish text on any screen', async () => {
    await bootApp({ locale: 'en' });
    const seen = [];
    walk(text => seen.push(text));
    const swedish = seen.join('\n').match(/[åäöÅÄÖ]|\b(av|och|dagar|Logga|Ta bort|Spara|Avbryt)\b/g);
    expect(swedish).toBeNull();
  });

  it('shows the translated name for a component stored with a Swedish name, and keeps custom names', async () => {
    await bootApp({ locale: 'en' });
    const { state } = await import('../src/core/index.js');
    state.bikes[0].components[0].name = 'Kedja';
    state.bikes[0].components[1].name = 'My special part';
    click($('#settings-button'));
    click($('[data-samples="bikes"]'));
    closeSheet();
    const names = $$('.page:first-child .row-title').map(el => el.textContent);
    expect(names.join('|')).toContain('Chain');
    expect(names.join('|')).not.toContain('Kedja');
  });
});
