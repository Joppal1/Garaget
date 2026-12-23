// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { $, $$, bootApp, click, removeListeners } from './helpers/dom.js';
import { demoGarage } from './helpers/garage.js';

const boot = async options => {
  await bootApp(options);
  return import('../src/core/index.js');
};

describe('sample data', () => {
  afterEach(removeListeners);

  it('gives a first-time visitor an empty garage with only a button to add a bike', async () => {
    const { state } = await boot({ locale: 'sv', storage: { 'garage.v1': '' } });
    expect([state.bikes, state.shoes]).toEqual([[], []]);
    expect($('.empty h2').textContent).toBe('Ett tomt garage');
    expect($$('.empty button').map(el => el.dataset.action)).toEqual(['add']);
  });

  it('gives a new account an empty garage too', async () => {
    const { state } = await boot({ cloud: { user: { id: 'u1', email: 'a@b.se' } }, storage: { 'garage.v1': '' } });
    expect([state.bikes, state.shoes]).toEqual([[], []]);
    expect($('.empty')).not.toBeNull();
  });

  it('adds one example from Settings, without a picture and in the chosen language, and never a second one', async () => {
    const { state, insertSamples } = await boot({ locale: 'sv', storage: { 'garage.v1': '' } });
    const { setLocale } = await import('../src/i18n/index.js');
    click($('#settings-button'));
    click($('[data-samples="bikes"]'));
    click($('[data-samples="shoes"]'));
    expect(state.bikes.map(b => [b.name, b.image])).toEqual([['Exempelcykel', null]]);
    expect(state.shoes.map(s => [s.name, s.image])).toEqual([['Exempelskor', null]]);
    setLocale('de');
    expect(insertSamples('bikes')).toBe(0);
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
