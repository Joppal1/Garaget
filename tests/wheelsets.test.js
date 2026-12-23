import { beforeEach, describe, expect, it } from 'vitest';
import { newBike } from '../src/data.js';
import { addWheelset, logRide, moveRide, removeRide, removeWheelset, replaceComponent, setBrakes } from '../src/model.js';
import { normalize } from '../src/core/validate.js';

const at = (day, hour = 12) => new Date(2025, 5, day, hour);
const part = (bike, category, wheelset) => bike.components.find(c => c.category === category && c.wheelset === wheelset);
const bikeFrom = day => {
  const bike = newBike({ name: 'Inflite' });
  for (const c of bike.components) c.installedAt = at(day).toISOString();
  return bike;
};
let bike;
beforeEach(() => { bike = bikeFrom(1); });

describe('removing and moving rides', () => {
  it('takes exactly the same kilometres off again', () => {
    const before = JSON.stringify(bike);
    const a = logRide(bike, { km: 0.1, date: at(5) });
    const b = logRide(bike, { km: 0.2, date: at(6) });
    removeRide(bike, a.id);
    removeRide(bike, b.id);
    expect(JSON.stringify(bike)).toBe(before);
    expect(removeRide(bike, 'nope')).toBeNull();
  });

  it('takes km off the old part when the part was replaced after the ride, even on the same day', () => {
    const chain = part(bike, 'chain');
    const ride = logRide(bike, { km: 50, date: at(5, 8) });
    replaceComponent(chain, { date: at(5, 17) });
    logRide(bike, { km: 10, date: at(5, 19) });
    removeRide(bike, ride.id);
    expect(chain.km).toBe(10);
    expect(chain.history[0].km).toBe(0);
  });

  it('puts a ride that arrives late on the part that was fitted then', () => {
    const chain = part(bike, 'chain');
    replaceComponent(chain, { date: at(10) });
    logRide(bike, { km: 70, date: at(5) });
    expect(chain.km).toBe(0);
    expect(chain.history[0].km).toBe(70);
  });

  it('moves a ride with its km and details to another bike', () => {
    const other = bikeFrom(1);
    const ride = logRide(bike, { km: 40, date: at(5), title: 'Loop', source: 'Strava', externalId: '9', gearId: 'b1' });
    moveRide(bike, ride.id, other);
    expect(bike.rides).toHaveLength(0);
    expect(part(bike, 'chain').km).toBe(0);
    expect(other.rides).toEqual([ride]);
    expect(part(other, 'chain').km).toBe(40);
  });

  it('refuses the same external ride twice, but not two manual rides', () => {
    const ride = { km: 40, date: at(5), source: 'Strava', externalId: '9' };
    expect(logRide(bike, ride)).not.toBeNull();
    expect(logRide(bike, ride)).toBeNull();
    logRide(bike, { km: 5, date: at(5) });
    logRide(bike, { km: 5, date: at(5) });
    expect(part(bike, 'chain').km).toBe(50);
  });
});

describe('wheelsets', () => {
  let lapierre, vision;
  beforeEach(() => {
    logRide(bike, { km: 100, date: at(2) });
    vision = addWheelset(bike, 'Vision', 'Lapierre');
    lapierre = bike.wheelsets[0];
    for (const c of bike.components) c.installedAt = at(1).toISOString();
  });

  it('lets the current wheels keep their km and starts the new ones from zero', () => {
    expect(bike.wheelsets.map(w => w.name)).toEqual(['Lapierre', 'Vision']);
    expect(bike.activeWheelset).toBe(lapierre.id);
    expect(part(bike, 'tireRear', lapierre.id).km).toBe(100);
    expect(part(bike, 'tireRear', vision.id).km).toBe(0);
    expect(new Set(bike.components.map(c => c.id)).size).toBe(bike.components.length);
  });

  it('counts a ride on the frame and only on the wheels used', () => {
    logRide(bike, { km: 30, date: at(5) });
    logRide(bike, { km: 7, date: at(6), wheelset: vision.id });
    expect(part(bike, 'chain').km).toBe(137);
    expect(part(bike, 'cassette', lapierre.id).km).toBe(130);
    expect(part(bike, 'cassette', vision.id).km).toBe(7);
  });

  it('can remove a ride from before there were wheelsets, and move a ride between wheels', () => {
    moveRide(bike, bike.rides[0].id, bike, vision.id);
    expect(part(bike, 'chain').km).toBe(100);
    expect(part(bike, 'tireRear', lapierre.id).km).toBe(0);
    expect(part(bike, 'tireRear', vision.id).km).toBe(100);
    removeRide(bike, bike.rides[0].id);
    expect(bike.components.every(c => c.km === 0)).toBe(true);
  });

  it('removes a wheelset but keeps its rides, and never removes the last one', () => {
    removeWheelset(bike, lapierre.id);
    expect(bike.activeWheelset).toBe(vision.id);
    expect(bike.rides).toHaveLength(1);
    expect(bike.components.some(c => c.wheelset === lapierre.id)).toBe(false);
    expect(removeWheelset(bike, vision.id)).toBe(false);
  });

  it('adds discs to every wheelset when changing to disc brakes', () => {
    const count = bike.components.length;
    setBrakes(bike, 'rim');
    expect(bike.components.some(c => c.category === 'rotorRear')).toBe(false);
    setBrakes(bike, 'disc');
    expect(bike.components).toHaveLength(count);
    expect(part(bike, 'rotorRear', vision.id)).toBeTruthy();
    expect(part(bike, 'brakeFluid')).toBeTruthy();
  });

  it('survives saving, and repairs broken references', () => {
    const load = b => normalize({ version: 1, bikes: [JSON.parse(JSON.stringify(b))] }).bikes[0];
    expect(load(bike)).toEqual(bike);
    const broken = load({ ...bike, activeWheelset: 'gone', components: [{ ...bike.components[0], wheelset: 'gone' }] });
    expect(broken.activeWheelset).toBe(lapierre.id);
    expect(broken.components[0]).not.toHaveProperty('wheelset');
  });
});
