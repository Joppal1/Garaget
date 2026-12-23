// @vitest-environment happy-dom
//
// Syncing: a week of activities is kept, older ones are summed up. Then the whole flow in the app.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeGear, connectGear, forgetSource, syncActivities } from '../src/activities.js';
import { newBike, newShoe } from '../src/data.js';
import { bikeStats, shoeStats } from '../src/model.js';
import { $, bootApp, click, removeListeners } from './helpers/dom.js';

const day = n => new Date(Date.UTC(2026, 11, n, 8)).toISOString();
const ride = (id, n, over = {}) => ({
  source: 'Strava', externalId: String(id), kind: 'ride', date: day(n), km: 10, minutes: 30, title: `Ride ${id}`, gearId: 'b1', ...over,
});
const chain = bike => bike.components.find(c => c.category === 'chain').km;

describe('syncActivities', () => {
  let garage, bike, other, shoe;
  const sync = (list, now = 23) => syncActivities(garage, 'Strava', list, { complete: true, now: new Date(day(now)) });
  beforeEach(() => {
    bike = newBike({ name: 'A' });
    other = newBike({ name: 'B' });
    shoe = newShoe({ name: 'S' });
    for (const c of [...bike.components, ...other.components]) c.installedAt = day(1);
    garage = { bikes: [bike, other], shoes: [shoe], settings: { syncFrom: day(2) } };
    connectGear(garage, 'b1', { bike });
    connectGear(garage, 'g1', { shoe });
  });

  it('sums up what is older than a week and never counts it again', () => {
    sync([ride(1, 5), ride(2, 20), ride(3, 6, { kind: 'run', gearId: 'g1' })]);
    expect(bike.rides.map(r => r.externalId)).toEqual(['2']);
    expect(bike.synced).toEqual({ km: 10, count: 1, last: day(5) });
    expect([bikeStats(bike).totalKm, bikeStats(bike).rides, chain(bike)]).toEqual([20, 2, 20]);
    expect(shoeStats(shoe)).toMatchObject({ totalKm: 10, runs: 1, last: { date: day(6) } });
    expect(garage.settings.syncFrom).toBe(day(16));

    sync([ride(1, 5), ride(2, 20)]);
    expect(chain(bike)).toBe(20);
  });

  it('gives the same total whether the garage is opened daily or once', () => {
    const all = Array.from({ length: 20 }, (_, i) => ride(i + 1, i + 3));
    for (let n = 3; n <= 23; n++) {
      sync(all.filter(a => a.date >= garage.settings.syncFrom && a.date <= day(n)), n);
    }
    expect([bikeStats(bike).totalKm, bikeStats(bike).rides, chain(bike)]).toEqual([200, 20, 200]);
  });

  it('keeps asking about an old activity without gear, without losing the ones after it', () => {
    const list = [ride(1, 4), ride(2, 6, { gearId: null }), ride(3, 8)];
    expect(sync(list).map(a => a.externalId)).toEqual(['2']);
    expect(garage.settings.syncFrom).toBe(day(6));
    connectGear(garage, 'b2', { bike: other });
    expect(sync([ride(2, 6, { gearId: 'b2' }), ride(3, 8)])).toEqual([]);
    expect([chain(bike), chain(other)]).toEqual([20, 10]);
  });

  it('removes what was deleted on Strava, but only with a complete list, and never manual rides', () => {
    sync([ride(1, 20), ride(2, 21)]);
    bike.rides.push({ id: 'm', date: day(21), km: 5, title: null, source: null, externalId: null });
    syncActivities(garage, 'Strava', [ride(1, 20)], { now: new Date(day(23)) });
    expect(bike.rides).toHaveLength(3);
    sync([ride(1, 20)]);
    expect(bike.rides.map(r => r.externalId)).toEqual(['1', null]);
    expect(chain(bike)).toBe(10);
  });

  it('moves this week\'s rides when the gear is linked to something else, except those moved by hand', () => {
    const list = [ride(1, 20), ride(2, 21)];
    sync(list);
    syncActivities(garage, 'Strava', list, { now: new Date(day(23)) });
    changeGear(garage, 'b1', { bike: other }, list);
    expect([chain(bike), chain(other)]).toEqual([0, 20]);
    expect(sync(list)).toEqual([]);
    expect(chain(other)).toBe(20);
  });

  it('keeps the totals but no activities or links when disconnected', () => {
    sync([ride(1, 20)]);
    forgetSource(garage, 'Strava', new Date(day(23)));
    expect(bike.rides).toEqual([]);
    expect(bikeStats(bike).totalKm).toBe(10);
    expect(bike).not.toHaveProperty('stravaGearIds');
    expect(garage.settings).toEqual({ syncEnded: day(23) });
  });
});

describe('the app', () => {
  let answer, calls;
  const recent = daysAgo => new Date(Date.now() - daysAgo * 86400000).toISOString();
  const boot = async (user = { id: 'u1', email: 'a@b.se' }) => {
    await bootApp({
      cloud: {
        user,
        strava: async (action, params) => {
          calls.push([action, params]);
          return action === 'sync' ? structuredClone(answer) : {};
        },
      },
    });
    return import('../src/core/index.js');
  };
  const choose = (name, value) => {
    const el = $(`#sheet [name="${name}"]`);
    el.value = value;
    el.dispatchEvent(new window.Event('change', { bubbles: true }));
  };

  beforeEach(() => {
    vi.stubEnv('VITE_STRAVA_CLIENT_ID', '311508');
    sessionStorage.clear();
    history.replaceState(null, '', '/');
    calls = [];
    answer = {
      gear: [{ id: 'b1', name: 'Canyon <b>' }],
      activities: [
        ride(11, 1, { date: recent(1), title: '<img src=x onerror=alert(1)>' }),
        ride(12, 1, { date: recent(2), gearId: null, title: 'No bike' }),
      ],
    };
  });
  afterEach(() => {
    removeListeners();
    vi.unstubAllEnvs();
    history.replaceState(null, '', '/');
  });

  it('connects, links gear, picks a bike for the rest, and disconnects', async () => {
    let core = await boot();
    const url = new URL(core.stravaSignInUrl(new Date(recent(3))));
    expect(url.searchParams.get('client_id')).toBe('311508');
    history.replaceState(null, '', `/?state=${url.searchParams.get('state')}&code=abc&scope=read,activity:read_all,profile:read_all`);

    core = await boot();
    await vi.waitFor(() => expect($('#sheet').open).toBe(true));
    expect(location.search).toBe('');
    expect(calls.map(c => c[0])).toEqual(['connect', 'sync']);
    expect($('#notice').textContent).toContain('2 pass');
    expect(document.querySelectorAll('img[onerror]')).toHaveLength(0);

    const { state } = core;
    const [first, second] = state.bikes;
    choose('gear-b1', first.id);
    expect(first.rides.map(r => r.externalId)).toEqual(['11']);
    expect($('#notice').textContent).toContain('1 pass');
    choose('activity-12', second.id);
    expect(second.rides.map(r => r.externalId)).toEqual(['12']);
    expect($('#notice').hidden).toBe(true);

    await core.syncStrava({ force: true });
    expect([first.rides.length, second.rides.length]).toEqual([1, 1]);

    click($('#sheet [data-disconnect]'));
    await vi.waitFor(() => expect($('#sheet [data-connect]')).not.toBeNull());
    expect(calls.at(-1)[0]).toBe('disconnect');
    expect(state.settings).not.toHaveProperty('syncFrom');
    expect(chain(first)).toBe(0); // the sample parts were fitted today, after the ride
    expect(bikeStats(first).totalKm).toBe(10);
  });

  it('lists older activities from Strava without counting or saving them', async () => {
    answer.activities.push(ride(9, 1, { date: recent(60), title: 'Old ride' }), ride(8, 1, { date: recent(90), gearId: 'b7', title: 'Other gear' }));
    const core = await boot();
    const [bike] = core.state.bikes;
    core.state.settings.syncFrom = recent(3);
    bike.stravaGearIds = ['b1'];
    expect($('.rides').textContent).toContain('Inga turer');
    await core.syncStrava({ force: true });
    click($('#mode-button')); click($('#mode-button')); // draws the pages again

    expect($('.rides').textContent).toContain('Old ride');
    expect($('.rides').textContent).not.toContain('Other gear');
    expect($('.rides .row-link').href).toBe('https://www.strava.com/activities/9');
    expect(bikeStats(bike)).toMatchObject({ totalKm: 10, rides: 1 });
    expect(JSON.stringify(core.state)).not.toContain('Old ride');

    // The next sync only asks for recent ones, and keeps showing the older ones.
    answer.activities = answer.activities.slice(0, 2);
    await core.syncStrava({ force: true });
    expect(new Date(calls[0][1].from) < new Date(recent(360))).toBe(true);
    expect(calls[1][1].from).toBe(core.state.settings.syncFrom);
    expect(core.olderActivities(bike).map(a => a.externalId)).toEqual(['9']);
  });

  it('says when the last ride was if there is nothing to list', async () => {
    const core = await boot();
    core.state.bikes[0].synced = { km: 10, count: 1, last: '2026-03-02T08:00:00.000Z' };
    click($('#mode-button')); click($('#mode-button'));
    expect($('.rides').textContent).toMatch(/Senaste turen var 2 mars 2026/);
  });

  it('can leave an activity out', async () => {
    const core = await boot();
    core.state.settings.syncFrom = recent(3);
    await core.syncStrava({ force: true });
    core.chooseActivity('12', null);
    await core.syncStrava({ force: true });
    expect(core.stravaState().pending.map(a => a.externalId)).toEqual(['11']);
  });

  it('ignores an answer from Strava that was not asked for in this tab', async () => {
    history.replaceState(null, '', '/?state=forged&code=evil');
    await boot();
    expect(calls).toEqual([]);
  });

  it('tells the user when the sign-in was cancelled', async () => {
    const core = await boot();
    const check = new URL(core.stravaSignInUrl(new Date())).searchParams.get('state');
    history.replaceState(null, '', `/?state=${check}&error=access_denied`);
    await boot();
    await vi.waitFor(() => expect($('.strava-error')?.textContent).toContain('avbröts'));
  });
});
