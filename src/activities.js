// Activities from outside (Strava): which bike, wheelset or shoe they belong to, and putting them there.
// Nothing here talks to the network. The same activity can safely be applied any number of times.
import { logRide, removeRide } from './model.js';
import { uid } from './data.js';

/**
 * @typedef {object} Activity
 * @property {string} source      For example 'Strava'.
 * @property {string} externalId  The activity's id there.
 * @property {'ride' | 'run'} kind
 * @property {string} date        Start time (ISO).
 * @property {number} km
 * @property {number | null} [minutes]
 * @property {string | null} [title]
 * @property {string | null} [gearId]  The gear chosen there, for example 'b123'.
 *
 * @typedef {{bike: object, wheelset?: string} | {shoe: object}} Target
 */

/** What a gear id is connected to, or null. A wheelset's own connection goes before the bike's. */
export function targetForGear(garage, gearId) {
  if (!gearId) return null;
  const has = item => item.stravaGearIds?.includes(gearId);
  for (const bike of garage.bikes) {
    const set = bike.wheelsets?.find(has);
    if (set) return { bike, wheelset: set.id };
  }
  const bike = garage.bikes.find(has);
  if (bike) return { bike };
  const shoe = garage.shoes.find(has);
  return shoe ? { shoe } : null;
}

/** Connects a gear id to a bike, wheelset or shoe (or to nothing), and disconnects it from everything else. */
export function connectGear(garage, gearId, target) {
  const all = [...garage.bikes, ...garage.bikes.flatMap(b => b.wheelsets ?? []), ...garage.shoes];
  for (const item of all) {
    if (item.stravaGearIds) item.stravaGearIds = item.stravaGearIds.filter(id => id !== gearId);
  }
  if (!target) return;
  const item = target.shoe ?? target.bike.wheelsets?.find(w => w.id === target.wheelset) ?? target.bike;
  item.stravaGearIds = [...(item.stravaGearIds ?? []), gearId];
}

/** Titles are stored shortened (see validate.js), so shorten them here too or they would look changed every time. */
const cleanTitle = title => (title ?? '').slice(0, 200) || null;

function findActivity(garage, { source, externalId }) {
  const match = entry => entry.externalId === externalId && entry.source === source;
  for (const bike of garage.bikes) {
    const entry = bike.rides.find(match);
    if (entry) return { entry, target: { bike, wheelset: entry.wheelset } };
  }
  for (const shoe of garage.shoes) {
    const entry = shoe.runs.find(match);
    if (entry) return { entry, target: { shoe } };
  }
  return null;
}

function take({ entry, target }) {
  if (target.bike) removeRide(target.bike, entry.id);
  else target.shoe.runs = target.shoe.runs.filter(r => r !== entry);
}

function put(target, activity, id = uid()) {
  const { date, km, minutes = null, source, externalId, gearId = null } = activity;
  const title = cleanTitle(activity.title);
  if (target.bike) {
    const { bike, wheelset = bike.activeWheelset } = target;
    logRide(bike, { id, km, date: new Date(date), title, source, externalId, gearId, wheelset });
  } else {
    target.shoe.runs.push({
      id, date: new Date(date).toISOString(), km, minutes, title, source, externalId, ...(gearId ? { gearId } : {}),
    });
  }
}

/**
 * Puts an activity in the garage, or updates it if it is already there. Pass `target` when the user has
 * picked the bike or shoe, otherwise the gear decides. An activity that the user has moved in the app
 * stays where it is, until its gear is changed at the source.
 * @returns {'added' | 'updated' | 'unchanged' | 'unassigned' | 'skipped'}
 *   'unassigned' = the gear is unknown, so the user has to pick. 'skipped' = before the sync start day,
 *   or without a distance.
 */
export function applyActivity(garage, activity, target = null) {
  const existing = findActivity(garage, activity);
  if (!existing) {
    const from = garage.settings.syncFrom;
    if (!(activity.km > 0) || (from && new Date(activity.date) < new Date(from))) return 'skipped';
    const to = target ?? matching(activity, targetForGear(garage, activity.gearId));
    if (!to) return 'unassigned';
    put(to, activity);
    return 'added';
  }

  const { entry } = existing;
  const gearChanged = (activity.gearId ?? null) !== (entry.gearId ?? null);
  const to = target ?? ((gearChanged && matching(activity, targetForGear(garage, activity.gearId))) || existing.target);
  const moved = to.bike !== existing.target.bike || to.shoe !== existing.target.shoe
    || (to.bike && (to.wheelset ?? to.bike.activeWheelset) !== entry.wheelset && to !== existing.target);
  const edited = gearChanged || entry.km !== activity.km || entry.title !== cleanTitle(activity.title)
    || new Date(entry.date).getTime() !== new Date(activity.date).getTime()
    || (existing.target.shoe && entry.minutes !== (activity.minutes ?? null));
  if (!moved && !edited) return 'unchanged';
  take(existing);
  put(to, activity, entry.id);
  return 'updated';
}

/** A ride never goes on a shoe, or a run on a bike, even if the gear says so. */
function matching(activity, target) {
  return target && Boolean(target.bike) === (activity.kind === 'ride') ? target : null;
}

/** Removes an activity that was deleted at the source. Returns whether it was there. */
export function removeActivity(garage, activity) {
  const existing = findActivity(garage, activity);
  if (existing) take(existing);
  return Boolean(existing);
}

// MARK: - Syncing a source

const entriesFrom = (garage, source) => [...garage.bikes.flatMap(b => b.rides), ...garage.shoes.flatMap(s => s.runs)]
  .filter(e => e.source === source && e.externalId);

/**
 * Sums up a source's activities before a date: they leave the lists, but keep counting in the totals and
 * on the components. Strava does not allow its activities to be kept for more than seven days.
 */
export function foldActivities(garage, source, before = new Date(8.64e15)) {
  const isOld = e => e.source === source && e.externalId && new Date(e.date) < before;
  for (const [items, key] of [[garage.bikes, 'rides'], [garage.shoes, 'runs']]) {
    for (const item of items) {
      const old = item[key].filter(isOld);
      if (!old.length) continue;
      const sum = item.synced ?? { km: 0, count: 0, last: null };
      item.synced = {
        km: Math.round((sum.km + old.reduce((total, e) => total + e.km, 0)) * 1e6) / 1e6,
        count: sum.count + old.length,
        last: old.reduce((last, e) => (!last || e.date > last ? e.date : last), sum.last),
      };
      item[key] = item[key].filter(e => !isOld(e));
    }
  }
}

const KEEP_DAYS = 7;

/**
 * Applies what a source has since settings.syncFrom: adds and updates, and then sums up what is older than a
 * week. With `complete`, activities that are missing from the list are removed, since they have been deleted.
 * Only say so for a list that was just fetched: another device may have added newer ones to the garage.
 * @returns {Activity[]} the activities whose bike or shoe the user has to pick. syncFrom never moves past
 *   them, so they come back at every sync until they are picked or ignored.
 */
export function syncActivities(garage, source, activities, { complete = false, now = new Date() } = {}) {
  const { settings } = garage;
  const ids = new Set(activities.map(a => a.externalId));
  if (complete) {
    for (const entry of entriesFrom(garage, source)) {
      if (!ids.has(entry.externalId) && entry.date >= settings.syncFrom) removeActivity(garage, entry);
    }
    if (settings.ignoredActivities) settings.ignoredActivities = settings.ignoredActivities.filter(id => ids.has(id));
  }
  const pending = activities.filter(a =>
    !settings.ignoredActivities?.includes(a.externalId) && applyActivity(garage, a) === 'unassigned');

  const horizon = new Date(Math.min(now.getTime() - KEEP_DAYS * 86400000, ...pending.map(a => new Date(a.date).getTime())));
  if (horizon > new Date(settings.syncFrom)) {
    foldActivities(garage, source, horizon);
    settings.syncFrom = horizon.toISOString();
  }
  return pending;
}

/** Connects a gear to something else, and moves its activities along if they were on the old one. */
export function changeGear(garage, gearId, target, activities) {
  const old = targetForGear(garage, gearId);
  connectGear(garage, gearId, target);
  if (!old || !target) return;
  for (const activity of activities.filter(a => a.gearId === gearId && matching(a, target))) {
    const at = findActivity(garage, activity)?.target;
    const wasThere = at && (old.shoe ? at.shoe === old.shoe : at.bike === old.bike && (!old.wheelset || at.wheelset === old.wheelset));
    if (wasThere) applyActivity(garage, activity, target);
  }
}

/**
 * Ends the connection to a source: nothing more is fetched, and only the totals are kept. The time is
 * remembered, so that connecting again does not count the same activities twice.
 */
export function forgetSource(garage, source, now = new Date()) {
  foldActivities(garage, source);
  for (const item of [...garage.bikes, ...garage.bikes.flatMap(b => b.wheelsets ?? []), ...garage.shoes]) delete item.stravaGearIds;
  delete garage.settings.syncFrom;
  garage.settings.syncEnded = now.toISOString();
  delete garage.settings.ignoredActivities;
}
