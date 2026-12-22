// @vitest-environment happy-dom
//
// The language setting: detection from the browser, choosing a language in Settings, and keeping it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCatalog } from '../src/i18n/index.js';
import { $, bootApp, click, closeSheet, removeListeners, seededRandom, tick } from './helpers/dom.js';

const choose = (select, value) => {
  select.value = value;
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
};
const saved = () => JSON.parse(localStorage.getItem('garage.v1'));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
  vi.spyOn(Math, 'random').mockImplementation(seededRandom(9));
});
afterEach(() => {
  removeListeners();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('language from the browser', () => {
  it.each([
    ['fr', 'fr'],
    ['de', 'de'],
    ['es', 'es'],
    ['sv', 'sv'],
    ['en', 'en'],
    ['zh', 'en'], // not available: English
  ])('a %s browser shows %s', async (browser, shown) => {
    await bootApp({ locale: browser });
    expect(document.documentElement.lang).toBe(shown);
    expect($('#settings-button').getAttribute('aria-label')).toBe(getCatalog(shown)['nav.settings']);
    expect($('#title').textContent).toBe(getCatalog(shown)['app.title.bikes']);
  });
});

describe('choosing a language in Settings', () => {
  it('lists "automatic" and every language by its own name, with the current choice selected', async () => {
    await bootApp({ locale: 'fr' });
    click($('#settings-button'));
    const select = $('select[name="language"]');
    expect([...select.options].map(o => [o.value, o.textContent])).toEqual([
      ['system', 'Automatique (langue du navigateur)'],
      ['en', 'English'],
      ['sv', 'Svenska'],
      ['fr', 'Français'],
      ['es', 'Español'],
      ['de', 'Deutsch'],
    ]);
    expect(select.querySelector('option[selected]').value).toBe('system');
  });

  it('switches the whole app, and the open Settings sheet, at once', async () => {
    await bootApp({ locale: 'en' });
    click($('#settings-button'));
    expect($('#sheet h2').textContent).toBe('Settings');

    choose($('select[name="language"]'), 'de');

    expect($('#sheet').open).toBe(true);
    expect($('#sheet h2').textContent).toBe('Einstellungen');
    expect($('select[name="language"] option[selected]').value).toBe('de');
    expect(document.documentElement.lang).toBe('de');
    expect($('#settings-button').getAttribute('aria-label')).toBe('Einstellungen');
    expect($('.page .header .eyebrow').textContent).toBe('Canyon · Cyclocross');
    expect($('[data-action="ride"]').textContent).toContain('Km erfassen');
  });

  it('keeps the choice, even when the browser language differs', async () => {
    await bootApp({ locale: 'en' });
    click($('#settings-button'));
    choose($('select[name="language"]'), 'es');
    expect(saved().settings.language).toBe('es');
    closeSheet();
    expect($('#title').textContent).toBe('GARAJE');
  });

  it('goes back to the browser language with "automatic"', async () => {
    await bootApp({ locale: 'fr' });
    click($('#settings-button'));
    choose($('select[name="language"]'), 'sv');
    expect(document.documentElement.lang).toBe('sv');
    choose($('select[name="language"]'), 'system');
    expect(document.documentElement.lang).toBe('fr');
    expect(saved().settings.language).toBe('system');
  });

  it('does not lose a weight that was typed but not saved yet', async () => {
    await bootApp({ locale: 'en' });
    click($('#settings-button'));
    $('#sheet form').elements.weight.value = '82';
    choose($('select[name="language"]'), 'fr');
    expect($('#sheet form').elements.weight.value).toBe('82');
    expect(saved().settings.weightKg).toBe(82);
  });

  it('uses the saved language on the next start, even in a browser with another language', async () => {
    await bootApp({ locale: 'en' });
    click($('#settings-button'));
    choose($('select[name="language"]'), 'de');
    const kept = localStorage.getItem('garage.v1');

    await bootApp({ locale: 'en', storage: { 'garage.v1': kept } });
    expect(document.documentElement.lang).toBe('de');
    expect($('#settings-button').getAttribute('aria-label')).toBe('Einstellungen');
  });

  it('translates what is stored: a Swedish component name shows in the chosen language', async () => {
    await bootApp({ locale: 'sv' });
    expect($('.page .row-title').textContent).toBe('Kedja');
    click($('#settings-button'));
    choose($('select[name="language"]'), 'fr');
    closeSheet();
    expect($('.page .row-title').textContent).toBe('Chaîne');
  });
});

describe('number and date formats follow the language', () => {
  const submit = form => form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  const refresh = () => {
    // Any action that renders the pages again.
    click($('#settings-button'));
    click($('[data-samples="bikes"]'));
    closeSheet();
  };

  async function bootWithData(locale) {
    await bootApp({ locale });
    const { state } = await import('../src/core/index.js');
    state.bikes[0].rides.push({ id: 'r1', date: new Date(2025, 5, 8, 8).toISOString(), km: 1234.5, title: null, source: null, externalId: null });
    state.shoes[0].sizeEU = 43.5;
    refresh();
    return state;
  }

  it.each([
    ['en', '1,234.5 km', '8 Jun 2025', 'EU 43.5'],
    ['de', '1.234,5 km', '8. Juni 2025', 'EU 43,5'],
    ['fr', '1 234,5 km', '8 juin 2025', 'EU 43,5'],
    ['es', '1234,5 km', '8 jun 2025', 'EU 43,5'], // Spanish does not group four digits
    ['sv', '1 234,5 km', '8 juni 2025', 'EU 43,5'],
  ])('%s shows distances, dates and sizes in its own format', async (locale, distance, date, size) => {
    await bootWithData(locale);
    const plain = text => text.replace(/[\u00a0\u202f]/g, ' ');
    const ride = plain($('.page .rides').textContent);
    expect(ride).toContain(distance);
    expect(ride).toContain(date);
    click($('#mode-button'));
    vi.runAllTimers();
    expect($('.page .subtitle').textContent).toContain(size);
  });

  it.each([
    ['en', '43.5'],
    ['de', '43,5'],
  ])('%s edits decimals with its own separator', async (locale, shown) => {
    await bootWithData(locale);
    click($('#mode-button'));
    vi.runAllTimers();
    click($('[data-action="edit"]'));
    expect($('#sheet form').elements.size.value).toBe(shown);
  });

  it('saving a form without changes keeps decimal values, in a language with a decimal comma', async () => {
    const state = await bootWithData('de');
    click($('#mode-button'));
    vi.runAllTimers();
    click($('[data-action="edit"]'));
    submit($('#sheet form'));
    await tick();
    expect(state.shoes[0].sizeEU).toBe(43.5);
  });

  it.each([
    ['en', '44,5'],
    ['en', '44.5'],
    ['de', '44,5'],
    ['de', '44.5'],
  ])('%s accepts "%s" as 44.5', async (locale, typed) => {
    const state = await bootWithData(locale);
    click($('#mode-button'));
    vi.runAllTimers();
    click($('[data-action="edit"]'));
    $('#sheet form').elements.size.value = typed;
    submit($('#sheet form'));
    await tick();
    expect(state.shoes[0].sizeEU).toBe(44.5);
  });

  it('keeps a body weight with decimals in both formats', async () => {
    for (const [locale, shown] of [['en', '82.5'], ['de', '82,5']]) {
      await bootApp({ locale });
      const { state } = await import('../src/core/index.js');
      state.settings.weightKg = 82.5;
      click($('#settings-button'));
      expect($('#sheet form').elements.weight.value).toBe(shown);
      submit($('#sheet form'));
      await tick();
      expect(state.settings.weightKg).toBe(82.5);
    }
  });

  it('fills the foam suggestions with whole numbers in the shoe form', async () => {
    await bootApp({ locale: 'fr' });
    click($('#mode-button'));
    vi.runAllTimers();
    click($('[data-action="edit"]'));
    const form = $('#sheet form');
    form.elements.foam.value = 'tpu';
    form.elements.foam.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(form.elements.hours.value).toBe('48');
    expect(form.elements.lifespan.value).toBe('800');
  });
});
