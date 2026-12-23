// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { availableLocales, getCatalog } from '../src/i18n/index.js';
import { NEWS } from '../src/news.js';
import { $, $$, bootApp, click, removeListeners } from './helpers/dom.js';
import { demoGarage } from './helpers/garage.js';

const seenGarage = id => JSON.stringify({ ...demoGarage(), settings: { newsSeen: id } });
const saved = () => JSON.parse(localStorage.getItem('garage.v1'));

describe('the list of news', () => {
  it('has unique ids, the newest first, and both texts in every language', () => {
    expect(new Set(NEWS.map(n => n.id)).size).toBe(NEWS.length);
    expect(NEWS.map(n => n.date)).toEqual(NEWS.map(n => n.date).sort().reverse());
    for (const locale of availableLocales()) {
      for (const { id } of NEWS) for (const part of ['title', 'text']) {
        expect(getCatalog(locale)[`news.${id}.${part}`], `${locale} ${id} ${part}`).toBeTruthy();
      }
    }
  });
});

describe('the bell', () => {
  afterEach(removeListeners);

  it('shows a dot until the news has been opened, and remembers it', async () => {
    await bootApp({ wide: true, storage: { 'garage.v1': seenGarage() } });
    expect($('#news-button .news-dot')).not.toBeNull();
    click($('#news-button'));
    expect($$('.news li')).toHaveLength(NEWS.length);
    expect($$('.news .badge')).toHaveLength(NEWS.length);
    expect($('.news-dot')).toBeNull();
    expect(saved().settings.newsSeen).toBe(NEWS[0].id);

    await bootApp({ wide: true, storage: { 'garage.v1': JSON.stringify(saved()) } });
    expect($('.news-dot')).toBeNull();
    click($('#news-button')); // the history is still there
    expect($$('.news li')).toHaveLength(NEWS.length);
    expect($$('.news .badge')).toHaveLength(0);
  });

  it('only marks what was added since last time', async () => {
    await bootApp({ wide: true, storage: { 'garage.v1': seenGarage(NEWS[2].id) } });
    click($('#news-button'));
    expect($$('.news .badge')).toHaveLength(2);
  });

  it('is in Settings on a small screen', async () => {
    await bootApp({ wide: false, storage: { 'garage.v1': seenGarage() } });
    expect($('#settings-button').getAttribute('aria-label')).toBe('Inställningar, det finns nyheter');
    click($('#settings-button'));
    click($('#sheet [data-news]'));
    expect($('#sheet h2').textContent).toBe('Nyheter');
    expect($('#settings-button').getAttribute('aria-label')).toBe('Inställningar');
  });

  it('has no dot for a first-time visitor', async () => {
    await bootApp({ wide: true, storage: { 'garage.v1': '' } });
    expect($('.news-dot')).toBeNull();
  });
});
