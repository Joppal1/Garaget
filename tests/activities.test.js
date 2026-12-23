import { beforeEach, describe, expect, it } from 'vitest';
import { applyActivity, connectGear, removeActivity, targetForGear } from '../src/activities.js';
import { newBike, newShoe } from '../src/data.js';
import { addWheelset, moveRide } from '../src/model.js';
import { normalize } from '../src/core/validate.js';

let garage, inflite, addict, shoe, vision;
const ride = (over = {}) => ({
  source: 'Strava', externalId: '1', kind: 'ride', date: '2025-06-10T08:00:00.000Z', km: 40, title: 'Loop', gearId: 'b1', ...over,
});
const run = (over = {}) => ride({ externalId: '2', kind: 'run', km: 10, minutes: 50, title: 'Run', gearId: 'g1', ...over });
const chain = bike => bike.components.find(c => c.category === 'chain');

beforeEach(() => {
  inflite = newBike({ name: 'Inflite' });
  addict = newBike({ name: 'Addict' });
  vision = addWheelset(inflite, 'Vision', 'Lapierre');
  shoe = newShoe({ name: 'Superblast' });
  for (const c of [...inflite.components, ...addict.components]) c.installedAt = '2025-01-01T00:00:00.000Z';
  garage = { bikes: [inflite, addict], shoes: [shoe], settings: {} };
  connectGear(garage, 'b1', { bike: inflite, wheelset: vision.id });
  connectGear(garage, 'b2', { bike: addict });
  connectGear(garage, 'g1', { shoe });
});

describe('gear connections', () => {
  it('finds the wheelset, bike or shoe', () => {
    expect(targetForGear(garage, 'b1')).toEqual({ bike: inflite, wheelset: vision.id });
    expect(targetForGear(garage, 'b2')).toEqual({ bike: addict });
    expect(targetForGear(garage, 'g1')).toEqual({ shoe });
    expect(targetForGear(garage, 'b9')).toBeNull();
    expect(targetForGear(garage, null)).toBeNull();
  });

  it('connects a gear id to one thing at a time', () => {
    connectGear(garage, 'b1', { bike: addict });
    expect(targetForGear(garage, 'b1')).toEqual({ bike: addict });
    expect(vision.stravaGearIds).toEqual([]);
    connectGear(garage, 'b1', null);
    expect(targetForGear(garage, 'b1')).toBeNull();
  });
});

describe('applyActivity', () => {
  it('puts rides and runs on the right equipment', () => {
    expect(applyActivity(garage, ride())).toBe('added');
    expect(applyActivity(garage, run())).toBe('added');
    expect(inflite.rides[0]).toMatchObject({ km: 40, wheelset: vision.id, externalId: '1', gearId: 'b1' });
    expect(shoe.runs[0]).toMatchObject({ km: 10, minutes: 50, externalId: '2', gearId: 'g1' });
  });

  it('changes nothing the second time, also after saving and with a very long title', () => {
    const long = ride({ title: 'x'.repeat(300) });
    applyActivity(garage, long);
    applyActivity(garage, run());
    const saved = normalize({ version: 1, ...JSON.parse(JSON.stringify(garage)) });
    const before = JSON.stringify(saved);
    expect(applyActivity(saved, long)).toBe('unchanged');
    expect(applyActivity(saved, run())).toBe('unchanged');
    expect(JSON.stringify(saved)).toBe(before);
  });

  it('moves the ride and its km when the gear is changed at the source', () => {
    applyActivity(garage, ride());
    expect(applyActivity(garage, ride({ gearId: 'b2' }))).toBe('updated');
    expect(inflite.rides).toHaveLength(0);
    expect(chain(inflite).km).toBe(0);
    expect(chain(addict).km).toBe(40);
  });

  it('follows a changed distance', () => {
    applyActivity(garage, ride());
    expect(applyActivity(garage, ride({ km: 55 }))).toBe('updated');
    expect(chain(inflite).km).toBe(55);
  });

  it('leaves a ride that the user moved in the app, even when its title changes', () => {
    applyActivity(garage, ride());
    moveRide(inflite, inflite.rides[0].id, addict);
    expect(applyActivity(garage, ride())).toBe('unchanged');
    expect(applyActivity(garage, ride({ title: 'New' }))).toBe('updated');
    expect(addict.rides[0].title).toBe('New');
    expect(inflite.rides).toHaveLength(0);
  });

  it('asks for a choice when the gear is unknown or of the wrong kind, and accepts the choice', () => {
    expect(applyActivity(garage, ride({ gearId: null }))).toBe('unassigned');
    expect(applyActivity(garage, ride({ gearId: 'g1' }))).toBe('unassigned');
    expect(applyActivity(garage, ride({ gearId: null }), { bike: addict })).toBe('added');
    expect(applyActivity(garage, ride({ gearId: null }))).toBe('unchanged');
  });

  it('skips activities before the start day and without a distance', () => {
    garage.settings.syncFrom = '2025-06-10T00:00:00.000Z';
    expect(applyActivity(garage, ride({ date: '2025-06-09T08:00:00.000Z' }))).toBe('skipped');
    expect(applyActivity(garage, ride({ km: 0 }))).toBe('skipped');
    expect(applyActivity(garage, ride())).toBe('added');
  });

  it('removes an activity that was deleted at the source', () => {
    applyActivity(garage, ride());
    expect(removeActivity(garage, ride())).toBe(true);
    expect(chain(inflite).km).toBe(0);
    expect(removeActivity(garage, ride())).toBe(false);
  });
});

describe('saved sync fields', () => {
  it('keeps valid gear ids and drops everything else', () => {
    const clean = normalize({
      version: 1,
      bikes: [{ id: 'b', stravaGearIds: ['b1', 'b1', '"><x>', 5] }],
      shoes: [{ id: 's', stravaGearIds: 'g1' }],
      settings: { syncFrom: 'garbage' },
    });
    expect(clean.bikes[0].stravaGearIds).toEqual(['b1']);
    expect(clean.shoes[0]).not.toHaveProperty('stravaGearIds');
    expect(clean.settings).not.toHaveProperty('syncFrom');
  });
});
