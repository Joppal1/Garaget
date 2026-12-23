import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleBikes, sampleShoes } from '../src/data.js';

// Hostile input here mirrors what a malicious import file or a tampered account row could contain.

const SUPABASE = 'https://example.supabase.co';
const ID = /^[\w-]{1,64}$/;

let normalize;
const garage = (data = {}) => normalize({ version: 1, bikes: [], shoes: [], ...data });
const bikeOf = bike => garage({ bikes: [bike] }).bikes[0];
const shoeOf = shoe => garage({ shoes: [shoe] }).shoes[0];

describe('normalize', () => {
  beforeEach(async () => {
    // The Supabase URL decides which storage URLs are accepted, so set it before loading the module.
    vi.stubEnv('VITE_SUPABASE_URL', SUPABASE);
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.resetModules();
    ({ normalize } = await import('../src/core/validate.js'));
  });
  afterEach(() => vi.unstubAllEnvs());

  describe('unknown fields and structure', () => {
    it('drops unknown fields at every level', () => {
      const state = garage({
        extra: 'x',
        settings: { appearance: 'dark', weightKg: 80, evil: 1 },
        bikes: [{ id: 'b', name: 'A', hacked: true, rides: [{ id: 'r', km: 1, date: '2025-01-01T00:00:00.000Z', x: 1 }] }],
      });
      expect(state).not.toHaveProperty('extra');
      expect(state.settings).toEqual({ appearance: 'dark', weightKg: 80, language: 'system' });
      expect(state.bikes[0]).not.toHaveProperty('hacked');
      expect(state.bikes[0].rides[0]).not.toHaveProperty('x');
    });

    it('treats non-object items and wrong containers as empty', () => {
      const state = garage({ bikes: ['x', 5, null, { id: 'ok' }], shoes: 'nope', settings: 'nope', selected: [] });
      expect(state.bikes).toHaveLength(4);
      expect(state.shoes).toEqual([]);
      expect(state.settings).toEqual({ appearance: 'system', weightKg: 70, language: 'system' });
    });

    it('returns a valid empty garage for input that is not an object', () => {
      for (const input of [null, undefined, 'text', 5, []]) {
        expect(normalize(input)).toMatchObject({ version: 1, mode: 'bikes', bikes: [], shoes: [] });
      }
    });

    it('caps very long lists', () => {
      const state = garage({ bikes: Array.from({ length: 6000 }, (_, i) => ({ id: `b${i}` })) });
      expect(state.bikes).toHaveLength(5000);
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
      const bike = bikeOf({ id: unsafe, components: [{ id: unsafe }], rides: [{ id: unsafe }] });
      expect(bike.id).toMatch(ID);
      expect(bike.components[0].id).toMatch(ID);
      expect(bike.rides[0].id).toMatch(ID);
    });

    it('keeps safe ids unchanged', () => {
      expect(bikeOf({ id: 'abc_123-XYZ' }).id).toBe('abc_123-XYZ');
    });

    it('drops an unsafe selected id', () => {
      const state = garage({ selected: { bikes: '"><script>', shoes: 'ok-id' } });
      expect(state.selected).toEqual({ bikes: null, shoes: 'ok-id' });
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
      expect(bikeOf({ image: url }).image).toBe(url);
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
      expect(bikeOf({ image: url }).image).toBeNull();
      expect(shoeOf({ image: url }).image).toBeNull();
    });

    it('rejects every storage URL when no Supabase project is configured', async () => {
      vi.stubEnv('VITE_SUPABASE_URL', '');
      vi.resetModules();
      ({ normalize } = await import('../src/core/validate.js'));
      expect(bikeOf({ image: `${SUPABASE}/storage/v1/object/public/images/x.png` }).image).toBeNull();
      expect(bikeOf({ image: 'img/inflite.webp' }).image).toBe('img/inflite.webp');
    });
  });

  describe('numbers', () => {
    it('only accepts real finite numbers', () => {
      const bike = bikeOf({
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
      const shoe = shoeOf({ id: 's', foam: 'peba', sizeEU: 0, recoveryHours: -5, lifespanKm: 0 });
      expect(shoe.sizeEU).toBe(42);
      expect(shoe.recoveryHours).toBe(48);
      expect(shoe.lifespanKm).toBe(450);
    });

    it('resets an unrealistic body weight', () => {
      for (const weightKg of [0, 5, 500, '70', null]) {
        expect(garage({ settings: { weightKg } }).settings.weightKg).toBe(70);
      }
      expect(garage({ settings: { weightKg: 82.5 } }).settings.weightKg).toBe(82.5);
    });
  });

  describe('enumerations', () => {
    it('falls back to defaults for unknown values', () => {
      const bike = bikeOf({
        type: 'zzz', brakes: 'hydraulic', background: '<b>', components: [{ id: 'c', category: 'nope' }],
      });
      expect(bike).toMatchObject({ type: 'road', brakes: 'disc', background: 'automatic' });
      expect(bike.components[0].category).toBe('chain');
      expect(shoeOf({ foam: 'lava', background: 'x' })).toMatchObject({ foam: 'eva', background: 'automatic' });
    });

    it('does not accept inherited object keys as values', () => {
      expect(bikeOf({ type: 'constructor', background: '__proto__' })).toMatchObject({
        type: 'road',
        background: 'automatic',
      });
    });

    it('keeps a known language and falls back to "system" for anything else', () => {
      expect(garage({ settings: { language: 'fr' } }).settings.language).toBe('fr');
      expect(garage({ settings: { language: 'system' } }).settings.language).toBe('system');
      for (const language of ['klingon', '', 5, null, '__proto__', 'constructor']) {
        expect(garage({ settings: { language } }).settings.language).toBe('system');
      }
    });

    it('limits mode and appearance', () => {
      const state = garage({ mode: 'evil', settings: { appearance: 'neon' } });
      expect(state.mode).toBe('bikes');
      expect(state.settings.appearance).toBe('system');
    });
  });

  describe('text and dates', () => {
    it('truncates long text and replaces non-strings', () => {
      const bike = bikeOf({ name: 'x'.repeat(500), brand: 123, model: { a: 1 } });
      expect(bike.name).toHaveLength(200);
      expect(bike.brand).toBe('');
      expect(bike.model).toBe('');
    });

    it('keeps markup as plain text for the renderer to escape', () => {
      expect(bikeOf({ name: '<img src=x onerror=alert(1)>' }).name).toBe('<img src=x onerror=alert(1)>');
    });

    it('always ends up with valid ISO dates, even for garbage', () => {
      const bike = bikeOf({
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
      expect(shoeOf({ retired: 'true', flipped: 1 })).toMatchObject({ retired: false, flipped: false });
      expect(shoeOf({ retired: true, flipped: true })).toMatchObject({ retired: true, flipped: true });
    });

    it('keeps valid runs', () => {
      const shoe = shoeOf({ runs: [{ id: 'r1', date: '2025-06-10T08:00:00.000Z', km: 12.5, minutes: 70, title: 'Long' }] });
      expect(shoe.runs[0]).toEqual({
        id: 'r1', date: '2025-06-10T08:00:00.000Z', km: 12.5, minutes: 70, title: 'Long', source: null, externalId: null,
      });
    });
  });

  describe('round trips', () => {
    it('is idempotent: cleaning clean data changes nothing', () => {
      const once = garage({
        bikes: [{ id: '"><x>', name: 'Hostile', image: 'javascript:1', components: [{ category: 'nope', km: 'x' }] }],
        shoes: [{ sizeEU: 0, runs: [{ date: 'bad' }] }],
      });
      expect(normalize(JSON.parse(JSON.stringify(once)))).toEqual(once);
    });

    it('keeps the sample garage the app ships with', () => {
      const bikes = sampleBikes();
      const shoes = sampleShoes();
      const state = garage({ bikes, shoes });
      expect(state.bikes.map(b => [b.id, b.name, b.image, b.components.length])).toEqual(
        bikes.map(b => [b.id, b.name, b.image, b.components.length]),
      );
      expect(state.shoes.map(s => [s.id, s.name, s.image])).toEqual(shoes.map(s => [s.id, s.name, s.image]));
    });
  });
});
