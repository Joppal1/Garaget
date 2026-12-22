import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../src/i18n/index.js';
import { daysAgo, duration, kmNumber } from '../src/i18n/format.js';
import {
  bikeStats,
  compression,
  componentUsage,
  load,
  logRide,
  palette,
  replaceComponent,
  runEnd,
  shoeStats,
  sortedByWear,
  timeUntilReady,
  wear,
  wearLevel,
} from '../src/model.js';

// The assertions below are written for Swedish text and number formats.
beforeAll(() => setLocale('sv'));

const HOUR = 3600000;
const DAY = 24 * HOUR;
// The number formatters use a locale with non-breaking spaces. Compare with plain spaces.
const plain = s => s.replace(/\s/g, ' ');

const component = (over = {}) => ({
  id: 'c', category: 'chain', name: 'Chain', brand: '', model: '',
  installedAt: new Date(2025, 5, 1, 12).toISOString(), km: 0, lifespanKm: 1000, lifespanDays: null, ...over,
});

describe('wear', () => {
  const now = new Date(2025, 5, 11, 12);

  it('is km used divided by the km lifespan', () => {
    expect(wear(component({ km: 500 }), now)).toBe(0.5);
  });

  it('is days installed divided by the day lifespan', () => {
    const c = component({ lifespanKm: null, lifespanDays: 20, installedAt: new Date(2025, 5, 1, 12).toISOString() });
    expect(wear(c, now)).toBeCloseTo(0.5, 5);
  });

  it('uses whichever of km and time runs out first', () => {
    const c = component({ km: 100, lifespanKm: 1000, lifespanDays: 20 });
    expect(wear(c, now)).toBeCloseTo(0.5, 5); // time: 10 of 20 days beats 0.1 of km
  });

  it('is null when no lifespan is set', () => {
    expect(wear(component({ lifespanKm: null, lifespanDays: null }), now)).toBeNull();
  });

  it('goes past 1 when overdue', () => {
    expect(wear(component({ km: 2500 }), now)).toBe(2.5);
  });
});

describe('wearLevel', () => {
  it.each([
    [null, 'unknown'],
    [0, 'fresh'],
    [0.59, 'fresh'],
    [0.6, 'used'],
    [0.84, 'used'],
    [0.85, 'soon'],
    [0.99, 'soon'],
    [1, 'due'],
    [3, 'due'],
  ])('maps %s to %s', (value, key) => {
    expect(wearLevel(value).key).toBe(key);
  });
});

describe('sortedByWear', () => {
  it('puts the most worn first and components without a lifespan last', () => {
    const list = [
      component({ id: 'low', km: 100 }),
      component({ id: 'none', lifespanKm: null }),
      component({ id: 'high', km: 900 }),
    ];
    expect(sortedByWear(list).map(c => c.id)).toEqual(['high', 'low', 'none']);
  });

  it('does not change the original array', () => {
    const list = [component({ id: 'a', km: 1 }), component({ id: 'b', km: 2 })];
    sortedByWear(list);
    expect(list.map(c => c.id)).toEqual(['a', 'b']);
  });
});

describe('bikeStats', () => {
  it('adds start km and rides, and counts due and soon components', () => {
    const bike = {
      startKm: 1000,
      rides: [{ km: 40 }, { km: 60 }],
      components: [
        component({ km: 1000 }), // 1.0 -> due
        component({ km: 900 }), // 0.9 -> soon
        component({ km: 100 }), // fine
        component({ lifespanKm: null }), // no lifespan, ignored
      ],
    };
    expect(bikeStats(bike)).toEqual({ totalKm: 1100, rides: 2, due: 1, soon: 1 });
  });
});

describe('logRide', () => {
  it('records the ride and adds km only to components fitted by that day', () => {
    const early = component({ id: 'early', installedAt: new Date(2025, 5, 9, 10).toISOString() });
    const sameDay = component({ id: 'same', installedAt: new Date(2025, 5, 10, 23, 30).toISOString() });
    const later = component({ id: 'later', installedAt: new Date(2025, 5, 11, 8).toISOString() });
    const bike = { rides: [], components: [early, sameDay, later] };

    logRide(bike, { km: 42, date: new Date(2025, 5, 10, 12), title: 'Morning' });

    expect(bike.rides).toHaveLength(1);
    expect(bike.rides[0]).toMatchObject({ km: 42, title: 'Morning', source: null, externalId: null });
    expect(typeof bike.rides[0].id).toBe('string');
    expect(early.km).toBe(42);
    expect(sameDay.km).toBe(42);
    expect(later.km).toBe(0);
  });
});

describe('replaceComponent', () => {
  it('archives the old part, resets km and keeps brand and model unless changed', () => {
    const c = component({ km: 800, brand: 'Shimano', model: 'CN-1' });
    const date = new Date(2025, 8, 1, 12);

    replaceComponent(c, { date });

    expect(c.history).toEqual([
      { date: new Date(2025, 5, 1, 12).toISOString(), km: 800, brand: 'Shimano', model: 'CN-1' },
    ]);
    expect(c.km).toBe(0);
    expect(c.installedAt).toBe(date.toISOString());
    expect([c.brand, c.model]).toEqual(['Shimano', 'CN-1']);

    replaceComponent(c, { brand: 'KMC', model: 'X11', date });
    expect(c.history).toHaveLength(2);
    expect([c.brand, c.model]).toEqual(['KMC', 'X11']);
  });
});

describe('componentUsage', () => {
  afterEach(() => vi.useRealTimers());

  it('describes km and days, with the lifespan when there is one', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 5, 11, 12));
    const text = plain(componentUsage(component({ km: 250, lifespanDays: 365 })));
    expect(text).toBe('250 av 1 000 km · 10 av 365 dagar');
  });
});

describe('foam recovery model', () => {
  const shoe = (runs, over = {}) => ({ sizeEU: 42, recoveryHours: 48, runs, ...over });
  const tau = 48 * HOUR / Math.log(20);
  const start = new Date(2025, 5, 10, 8);
  const run = { date: start.toISOString(), km: 10, minutes: 60 };
  const end = new Date(start.getTime() + HOUR);

  it('load is 1 for a 10 km run by a 70 kg runner in size 42', () => {
    expect(load(10, 70, 42)).toBe(1);
  });

  it('load grows with distance and weight and shrinks with shoe size', () => {
    expect(load(20, 70, 42)).toBe(2);
    expect(load(10, 84, 42)).toBeCloseTo(1.2, 10);
    expect(load(10, 70, 44)).toBeLessThan(1);
  });

  it('load scales with the square of the size ratio', () => {
    expect(load(10, 70, 21)).toBe(4);
    expect(load(10, 70, 84)).toBe(0.25);
  });

  it('runEnd adds the run time, or 6 minutes per km when the time is unknown', () => {
    expect(runEnd(run).getTime()).toBe(end.getTime());
    expect(runEnd({ date: start.toISOString(), km: 5, minutes: null }).getTime()).toBe(start.getTime() + 30 * 60000);
  });

  it('full load right after the run, decaying exponentially', () => {
    expect(compression(shoe([run]), 70, end)).toBeCloseTo(1, 10);
    const later = new Date(end.getTime() + tau);
    expect(compression(shoe([run]), 70, later)).toBeCloseTo(Math.exp(-1), 6);
  });

  it('counts a run that is in progress at full load, and ignores one that has not started', () => {
    expect(compression(shoe([run]), 70, new Date(start.getTime() + 30 * 60000))).toBeCloseTo(1, 10);
    expect(compression(shoe([run]), 70, new Date(start.getTime() - HOUR))).toBe(0);
  });

  it('drops runs older than 15 time constants', () => {
    expect(compression(shoe([run]), 70, new Date(end.getTime() + tau * 16))).toBe(0);
  });

  it('adds up several runs', () => {
    expect(compression(shoe([run, run]), 70, end)).toBeCloseTo(2, 10);
  });

  it('is ready exactly after the recovery time following a 10 km run', () => {
    const c = compression(shoe([run]), 70, end);
    expect(timeUntilReady(c, 48)).toBeCloseTo(48 * HOUR, -2);
  });

  it('is ready immediately when compression is at or below the threshold', () => {
    expect(timeUntilReady(0.05, 48)).toBe(0);
    expect(timeUntilReady(0, 48)).toBe(0);
  });

  it('never divides by a recovery time below one hour', () => {
    expect(Number.isFinite(timeUntilReady(1, 0))).toBe(true);
  });
});

describe('shoeStats', () => {
  it('totals km, wear and km left, and finds the latest run', () => {
    const shoe = {
      startKm: 100,
      lifespanKm: 600,
      runs: [
        { date: '2025-06-01T08:00:00.000Z', km: 10 },
        { date: '2025-06-09T08:00:00.000Z', km: 20 },
        { date: '2025-06-05T08:00:00.000Z', km: 30 },
      ],
    };
    const s = shoeStats(shoe);
    expect(s.totalKm).toBe(160);
    expect(s.runs).toBe(3);
    expect(s.wear).toBeCloseTo(160 / 600, 10);
    expect(s.kmLeft).toBe(440);
    expect(s.last.date).toBe('2025-06-09T08:00:00.000Z');
  });

  it('never reports negative km left', () => {
    expect(shoeStats({ startKm: 900, lifespanKm: 600, runs: [] }).kmLeft).toBe(0);
  });
});

describe('formatting', () => {
  afterEach(() => vi.useRealTimers());

  it('rounds kilometres', () => {
    expect(plain(kmNumber(1234.6))).toBe('1 235');
  });

  it.each([
    [30 * 60000, '30 min'],
    [2 * HOUR, '2 h'],
    [90 * 60000, '1 h 30 min'],
    [59 * 1000, '1 min'], // rounds up
  ])('formats %s ms as %s', (ms, text) => {
    expect(duration(ms)).toBe(text);
  });

  it('describes a duration under a minute', () => {
    expect(duration(0)).toMatch(/\S/);
    expect(duration(0)).not.toBe('0 min');
  });

  it('describes how long ago a date was', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 5, 10, 15));
    const at = (day, hour) => new Date(2025, 5, day, hour).toISOString();
    expect(daysAgo(null)).toBe('–');
    expect(daysAgo(at(10, 1))).toBe('Idag');
    expect(daysAgo(at(9, 23))).toBe('Igår');
    expect(daysAgo(at(7, 9))).toBe('3 d sedan');
    expect(DAY).toBeGreaterThan(0);
  });
});

describe('palette', () => {
  it('returns four colours in both modes', () => {
    for (const dark of [true, false]) {
      const p = palette({ background: 'blue' }, dark);
      expect(Object.keys(p)).toEqual(['base', 'g1', 'g2', 'g3']);
      for (const value of Object.values(p)) expect(value).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
    }
  });

  it('uses the eggshell base in light mode and a darkened base in dark mode', () => {
    expect(palette({ background: 'red' }, false).base).toBe('rgb(243 238 227)');
    expect(palette({ background: 'red' }, true).base).not.toBe('rgb(243 238 227)');
  });

  it('gives black a neutral grey palette', () => {
    expect(palette({ background: 'black' }, true).base).toBe('rgb(9 9 9)');
  });

  it('derives the colour from the image hue when the background is automatic', () => {
    const blue = palette({ background: 'automatic', hue: 0.6, sat: 0.7 }, true);
    const other = palette({ background: 'automatic', hue: 0.1, sat: 0.7 }, true);
    expect(blue.g1).not.toBe(other.g1);
  });

  it('falls back to the default look for no item or an unknown background', () => {
    const fallback = palette(null, false);
    expect(palette({ background: 'does-not-exist' }, false)).toEqual(fallback);
    expect(palette({ background: 'automatic' }, false)).toEqual(fallback);
  });
});
