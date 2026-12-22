import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorage, loadStore } from './helpers/storage.js';

// The sanitizer is not exported yet, so it is tested through importJSON() and the state it fills.
// Hostile input here mirrors what a malicious import file or a tampered account row could contain.

const SUPABASE = 'https://example.supabase.co';
const ID = /^[\w-]{1,64}$/;

async function freshStore() {
  vi.stubEnv('VITE_SUPABASE_URL', SUPABASE);
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  return loadStore(createStorage());
}

const importOf = (store, data) => store.importJSON(JSON.stringify({ version: 1, bikes: [], shoes: [], ...data }));
const bikeOf = (store, bike) => {
  importOf(store, { bikes: [bike] });
  return store.state.bikes[0];
};
const shoeOf = (store, shoe) => {
  importOf(store, { shoes: [shoe] });
  return store.state.shoes[0];
};

describe('importJSON validation', () => {
  let store;
  beforeEach(async () => {
    delete globalThis.localStorage;
    store = await freshStore();
  });
  afterEach(() => vi.unstubAllEnvs());

  describe('rejecting files', () => {
    it.each([
      ['not JSON', 'definitely not json'],
      ['null', 'null'],
      ['a different version', JSON.stringify({ version: 2, bikes: [] })],
      ['bikes that are not a list', JSON.stringify({ version: 1, bikes: {} })],
    ])('throws for %s and keeps the current garage', (_name, text) => {
      const before = JSON.stringify(store.state);
      expect(() => store.importJSON(text)).toThrow();
      expect(JSON.stringify(store.state)).toBe(before);
    });
  });

  describe('unknown fields and structure', () => {
    it('drops unknown fields at every level', () => {
      importOf(store, {
        extra: 'x',
        settings: { appearance: 'dark', weightKg: 80, evil: 1 },
        bikes: [{ id: 'b', name: 'A', hacked: true, rides: [{ id: 'r', km: 1, date: '2025-01-01T00:00:00.000Z', x: 1 }] }],
      });
      expect(store.state).not.toHaveProperty('extra');
      expect(store.state.settings).toEqual({ appearance: 'dark', weightKg: 80 });
      expect(store.state.bikes[0]).not.toHaveProperty('hacked');
      expect(store.state.bikes[0].rides[0]).not.toHaveProperty('x');
    });

    it('treats non-object items and wrong containers as empty', () => {
      importOf(store, { bikes: ['x', 5, null, { id: 'ok' }], shoes: 'nope', settings: 'nope', selected: [] });
      expect(store.state.bikes).toHaveLength(4);
      expect(store.state.shoes).toEqual([]);
      expect(store.state.settings).toEqual({ appearance: 'system', weightKg: 70 });
    });

    it('caps very long lists', () => {
      importOf(store, { bikes: Array.from({ length: 6000 }, (_, i) => ({ id: `b${i}` })) });
      expect(store.state.bikes).toHaveLength(5000);
    });
  });

  describe('ids', () => {
    it.each([
      '"><img src=x onerror=alert(1)>',
      'a b',
      "x' onmouseover='alert(1)",
      '',
      'a'.repeat(65),
      42,
      null,
    ])('replaces the unsafe id %j with a safe one', unsafe => {
      const bike = bikeOf(store, { id: unsafe, components: [{ id: unsafe }], rides: [{ id: unsafe }] });
      expect(bike.id).toMatch(ID);
      expect(bike.components[0].id).toMatch(ID);
      expect(bike.rides[0].id).toMatch(ID);
    });

    it('keeps safe ids unchanged', () => {
      expect(bikeOf(store, { id: 'abc_123-XYZ' }).id).toBe('abc_123-XYZ');
    });

    it('drops an unsafe selected id', () => {
      importOf(store, { selected: { bikes: '"><script>', shoes: 'ok-id' } });
      expect(store.state.selected).toEqual({ bikes: null, shoes: 'ok-id' });
    });
  });

  describe('image URLs', () => {
    it.each([
      ['img/inflite.webp'],
      ['img/some-photo.png'],
      ['data:image/png;base64,iVBORw0KGgo='],
      ['data:image/webp;base64,UklGRg=='],
      [`${SUPABASE}/storage/v1/object/public/images/user-1/abc.webp`],
    ])('keeps %s', url => {
      expect(bikeOf(store, { image: url }).image).toBe(url);
    });

    it.each([
      ['javascript:alert(1)'],
      ['https://evil.example/pixel.png'],
      ['http://localhost/x.png'],
      ['//evil.example/x.png'],
      ['img/../../secret.png'],
      ['img/x.html'],
      ['data:text/html;base64,PHNjcmlwdD4='],
      ['data:image/svg+xml;base64,PHN2Zz4='],
      ['data:image/png;base64,AAAA" onerror="alert(1)'],
      [`${SUPABASE}/storage/v1/object/public/other-bucket/x.png`],
      [`${SUPABASE}.evil.example/storage/v1/object/public/images/x.png`],
      [`${SUPABASE}/storage/v1/object/public/images/x.png" onerror="alert(1)`],
      [`${SUPABASE}/storage/v1/object/public/images/x.png?token=1`],
      [42],
      [{ toString: 'x' }],
    ])('removes %j', url => {
      expect(bikeOf(store, { image: url }).image).toBeNull();
      expect(shoeOf(store, { image: url }).image).toBeNull();
    });
  });

  describe('numbers', () => {
    it('only accepts real finite numbers', () => {
      const bike = bikeOf(store, {
        startKm: '100',
        year: 'abc',
        hue: null,
        sat: '0.5',
        rides: [{ id: 'r', km: '5' }],
        components: [{ id: 'c', km: 'NaN', lifespanKm: '1000', lifespanDays: 365 }],
      });
      expect(bike.startKm).toBe(0);
      expect(bike.year).toBeNull();
      expect(bike.hue).toBeNull();
      expect(bike.sat).toBeNull();
      expect(bike.rides[0].km).toBe(0);
      expect(bike.components[0]).toMatchObject({ km: 0, lifespanKm: null, lifespanDays: 365 });
    });

    it('falls back to safe values for shoe sizes and lifespans that would divide by zero', () => {
      const shoe = shoeOf(store, { id: 's', foam: 'peba', sizeEU: 0, recoveryHours: -5, lifespanKm: 0 });
      expect(shoe.sizeEU).toBe(42);
      expect(shoe.recoveryHours).toBe(48);
      expect(shoe.lifespanKm).toBe(450);
    });

    it('resets an unrealistic body weight', () => {
      for (const weightKg of [0, 5, 500, '70', null]) {
        importOf(store, { settings: { weightKg } });
        expect(store.state.settings.weightKg).toBe(70);
      }
      importOf(store, { settings: { weightKg: 82.5 } });
      expect(store.state.settings.weightKg).toBe(82.5);
    });
  });

  describe('enumerations', () => {
    it('falls back to defaults for unknown values', () => {
      const bike = bikeOf(store, {
        type: 'zzz', brakes: 'hydraulic', background: '<b>', components: [{ id: 'c', category: 'nope' }],
      });
      expect(bike).toMatchObject({ type: 'road', brakes: 'disc', background: 'automatic' });
      expect(bike.components[0].category).toBe('chain');
      expect(shoeOf(store, { foam: 'lava', background: 'x' })).toMatchObject({ foam: 'eva', background: 'automatic' });
    });

    it('does not accept inherited object keys as values', () => {
      expect(bikeOf(store, { type: 'constructor', background: '__proto__' })).toMatchObject({
        type: 'road',
        background: 'automatic',
      });
    });

    it('limits mode and appearance', () => {
      importOf(store, { mode: 'evil', settings: { appearance: 'neon' } });
      expect(store.state.mode).toBe('bikes');
      expect(store.state.settings.appearance).toBe('system');
    });
  });

  describe('text and dates', () => {
    it('truncates long text and replaces non-strings', () => {
      const bike = bikeOf(store, { name: 'x'.repeat(500), brand: 123, model: { a: 1 } });
      expect(bike.name).toHaveLength(200);
      expect(bike.brand).toBe('');
      expect(bike.model).toBe('');
    });

    it('keeps markup as plain text for the renderer to escape', () => {
      expect(bikeOf(store, { name: '<img src=x onerror=alert(1)>' }).name).toBe('<img src=x onerror=alert(1)>');
    });

    it('always ends up with valid ISO dates, even for garbage', () => {
      const bike = bikeOf(store, {
        createdAt: 'yesterday',
        rides: [{ id: 'r', date: 12345 }, { id: 's', date: '2025-06-10T08:00:00Z' }],
        components: [{ id: 'c', installedAt: {} }],
      });
      for (const iso of [bike.createdAt, bike.rides[0].date, bike.rides[1].date, bike.components[0].installedAt]) {
        expect(new Date(iso).toISOString()).toBe(iso);
      }
      expect(bike.rides[1].date).toBe('2025-06-10T08:00:00.000Z');
    });
  });

  describe('shoes', () => {
    it('only treats the boolean true as retired or flipped', () => {
      expect(shoeOf(store, { retired: 'true', flipped: 1 })).toMatchObject({ retired: false, flipped: false });
      expect(shoeOf(store, { retired: true, flipped: true })).toMatchObject({ retired: true, flipped: true });
    });

    it('keeps valid runs', () => {
      const shoe = shoeOf(store, { runs: [{ id: 'r1', date: '2025-06-10T08:00:00.000Z', km: 12.5, minutes: 70, title: 'Long' }] });
      expect(shoe.runs[0]).toEqual({
        id: 'r1', date: '2025-06-10T08:00:00.000Z', km: 12.5, minutes: 70, title: 'Long', source: null,
      });
    });
  });

  describe('round trips', () => {
    it('is idempotent: cleaning clean data changes nothing', () => {
      importOf(store, {
        bikes: [{ id: '"><x>', name: 'Hostile', image: 'javascript:1', components: [{ category: 'nope', km: 'x' }] }],
        shoes: [{ sizeEU: 0, runs: [{ date: 'bad' }] }],
      });
      const once = JSON.parse(JSON.stringify(store.state));
      store.importJSON(JSON.stringify(once));
      expect(store.state).toEqual(once);
    });

    it('accepts the sample garage the app ships with, unchanged', () => {
      const sample = JSON.parse(JSON.stringify(store.state));
      store.importJSON(JSON.stringify(sample));
      expect(store.state.bikes.map(b => [b.id, b.name, b.image])).toEqual(sample.bikes.map(b => [b.id, b.name, b.image]));
      expect(store.state.shoes.map(s => [s.id, s.name, s.image])).toEqual(sample.shoes.map(s => [s.id, s.name, s.image]));
      expect(store.state.bikes[0].components).toHaveLength(sample.bikes[0].components.length);
    });
  });
});
