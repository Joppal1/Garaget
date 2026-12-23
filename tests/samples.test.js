// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { $, $$, bootApp, removeListeners } from './helpers/dom.js';
import { demoGarage } from './helpers/garage.js';

const boot = async options => {
  await bootApp(options);
  return import('../src/core/index.js');
};

describe('sample data', () => {
  afterEach(removeListeners);

  it('gives a first-time visitor one bike and one pair of shoes without pictures, in their language', async () => {
    for (const [locale, bike, shoe] of [['sv', 'Exempelcykel', 'Exempelskor'], ['en', 'Example bike', 'Example shoes']]) {
      const { state } = await boot({ locale, storage: { 'garage.v1': '' } });
      expect(state.bikes.map(b => [b.name, b.image])).toEqual([[bike, null]]);
      expect(state.shoes.map(s => [s.name, s.image])).toEqual([[shoe, null]]);
      expect($$('.tab').map(el => el.textContent)).toEqual([bike]);
      expect($('.hero-empty')).not.toBeNull();
    }
  });

  it('does not add a second one, also after changing language', async () => {
    const { state, insertSamples } = await boot({ locale: 'sv', storage: { 'garage.v1': '' } });
    const { setLocale } = await import('../src/i18n/index.js');
    setLocale('de');
    expect(insertSamples('bikes')).toBe(0);
    state.shoes = [];
    expect(insertSamples('shoes')).toBe(1);
  });

  it('leaves a saved garage alone', async () => {
    const saved = demoGarage();
    const { state } = await boot({ storage: { 'garage.v1': JSON.stringify(saved) } });
    for (const kind of ['bikes', 'shoes']) {
      expect(state[kind].map(x => [x.id, x.name, x.image])).toEqual(saved[kind].map(x => [x.id, x.name, x.image]));
    }
  });

  it('keeps everything except the picture for a bike that used one of the earlier sample pictures', async () => {
    const saved = demoGarage();
    Object.assign(saved.bikes[0], { image: 'img/inflite.webp', startKm: 8258, synced: { km: 60.5, count: 1, last: null } });
    const { state } = await boot({ storage: { 'garage.v1': JSON.stringify(saved) } });
    expect(state.bikes[0]).toMatchObject({ name: 'Inflite', image: null, startKm: 8258, synced: { km: 60.5, count: 1 } });
    expect(state.bikes[0].components).toEqual(saved.bikes[0].components);
  });
});
