// Validation of garage data that comes from outside the app: an imported file, the user's account
// or localStorage. Everything is rebuilt field by field, so that unknown fields disappear and every
// value has the right type before it reaches the page.
import { uid, CATEGORIES, BIKE_TYPES, FOAMS, BACKGROUNDS } from '../data.js';
import { SUPABASE_URL } from '../api/config.js';
import en from '../i18n/en.js';
import { availableLocales } from '../i18n/index.js';

const MAX_TEXT = 200, MAX_ITEMS = 5000;
const ID_RE = /^[\w-]{1,64}$/;
const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const STORAGE_PREFIX = SUPABASE_URL ? `${SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/public/images/` : null;

const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const list = v => (Array.isArray(v) ? v.slice(0, MAX_ITEMS).map(obj) : []);
const text = (v, fallback = '') => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : fallback);
const textOrNull = v => (typeof v === 'string' && v ? v.slice(0, MAX_TEXT) : null);
const finite = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const positive = (v, fallback) => (finite(v, 0) > 0 ? v : fallback);
const finiteOrNull = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// `allowed` is a list of keys or an object whose keys are the allowed values.
const oneOf = (v, allowed, fallback) =>
  typeof v === 'string' && (Array.isArray(allowed) ? allowed.includes(v) : Object.hasOwn(allowed, v)) ? v : fallback;
const id = v => (typeof v === 'string' && ID_RE.test(v) ? v : uid());
const iso = v => { const d = new Date(typeof v === 'string' ? v : NaN); return isNaN(d) ? new Date().toISOString() : d.toISOString(); };
const image = v => {
  if (typeof v !== 'string') return null;
  // Earlier versions came with pictures in img/. They are gone, so those bikes and shoes show an icon instead.
  if (DATA_IMAGE_RE.test(v)) return v;
  return STORAGE_PREFIX && v.startsWith(STORAGE_PREFIX) && /^[\w./%-]+$/.test(v.slice(STORAGE_PREFIX.length)) ? v : null;
};

// Strava's ids of gear: b123 is a bike and g123 is a pair of shoes.
const GEAR_RE = /^[bg]\d{1,30}$/;
const gearId = v => (typeof v === 'string' && GEAR_RE.test(v) ? v : null);
const gearIds = v => (Array.isArray(v) ? [...new Set(v.slice(0, 50).filter(gearId))] : []);
// Fields that most items lack are only stored when they have a value.
const optional = fields => Object.fromEntries(
  Object.entries(fields).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length)));

// What synced activities older than a week add up to (see foldActivities in src/activities.js).
const cleanSynced = v => {
  const s = obj(v);
  return finite(s.count) > 0 ? { km: Math.max(0, finite(s.km)), count: s.count, last: s.last ? iso(s.last) : null } : null;
};
const activityIds = v => (Array.isArray(v) ? v.slice(0, MAX_ITEMS).filter(x => typeof x === 'string' && /^\d{1,30}$/.test(x)) : []);

const cleanHistory = h => list(h).map(x => ({ date: iso(x.date), km: finite(x.km), brand: text(x.brand), model: text(x.model) }));
const cleanComponent = (c, wheelsets) => ({
  id: id(c.id),
  category: oneOf(c.category, CATEGORIES, 'chain'),
  name: text(c.name, en['component.defaultName']),
  brand: text(c.brand), model: text(c.model),
  installedAt: iso(c.installedAt),
  km: finite(c.km),
  lifespanKm: finiteOrNull(c.lifespanKm), lifespanDays: finiteOrNull(c.lifespanDays),
  ...(c.history ? { history: cleanHistory(c.history) } : {}),
  ...optional({ wheelset: wheelsets.some(w => w.id === c.wheelset) ? c.wheelset : null }),
});
const cleanRide = r => ({
  id: id(r.id), date: iso(r.date), km: finite(r.km),
  title: textOrNull(r.title), source: textOrNull(r.source), externalId: textOrNull(r.externalId),
  // The wheelset may have been removed since, so the id is kept even if the bike no longer has it.
  ...optional({ gearId: gearId(r.gearId), wheelset: typeof r.wheelset === 'string' && ID_RE.test(r.wheelset) ? r.wheelset : null }),
});
const cleanRun = r => ({
  id: id(r.id), date: iso(r.date), km: finite(r.km), minutes: finiteOrNull(r.minutes),
  title: textOrNull(r.title), source: textOrNull(r.source), externalId: textOrNull(r.externalId),
  ...optional({ gearId: gearId(r.gearId) }),
});
const cleanWheelset = w => ({ id: id(w.id), name: text(w.name), ...optional({ stravaGearIds: gearIds(w.stravaGearIds) }) });
const cleanBike = b => {
  const wheelsets = list(b.wheelsets).map(cleanWheelset);
  return {
    id: id(b.id),
    name: text(b.name, en['bike.defaultName']), brand: text(b.brand), model: text(b.model),
    year: finiteOrNull(b.year),
    type: oneOf(b.type, BIKE_TYPES, 'road'),
    brakes: b.brakes === 'rim' ? 'rim' : 'disc',
    image: image(b.image), hue: finiteOrNull(b.hue), sat: finiteOrNull(b.sat),
    background: oneOf(b.background, BACKGROUNDS, 'automatic'),
    startKm: finite(b.startKm),
    createdAt: iso(b.createdAt),
    rides: list(b.rides).map(cleanRide),
    components: list(b.components).map(c => cleanComponent(c, wheelsets)),
    ...optional({
      wheelsets,
      activeWheelset: (wheelsets.find(w => w.id === b.activeWheelset) ?? wheelsets[0])?.id,
      stravaGearIds: gearIds(b.stravaGearIds),
      synced: cleanSynced(b.synced),
    }),
  };
};
const cleanShoe = s => {
  const foam = oneOf(s.foam, FOAMS, 'eva');
  return {
    id: id(s.id),
    name: text(s.name, en['shoe.defaultName']), brand: text(s.brand), model: text(s.model),
    sizeEU: positive(s.sizeEU, 42), foam,
    recoveryHours: positive(s.recoveryHours, FOAMS[foam].hours),
    lifespanKm: positive(s.lifespanKm, FOAMS[foam].km),
    startKm: finite(s.startKm),
    image: image(s.image), hue: finiteOrNull(s.hue), sat: finiteOrNull(s.sat),
    background: oneOf(s.background, BACKGROUNDS, 'automatic'),
    retired: s.retired === true, flipped: s.flipped === true,
    createdAt: iso(s.createdAt),
    runs: list(s.runs).map(cleanRun),
    ...optional({ stravaGearIds: gearIds(s.stravaGearIds), synced: cleanSynced(s.synced) }),
  };
};

export function normalize(data) {
  const d = obj(data), settings = obj(d.settings), selected = obj(d.selected);
  const weight = finite(settings.weightKg, 70);
  return {
    version: 1,
    mode: d.mode === 'shoes' ? 'shoes' : 'bikes',
    bikes: list(d.bikes).map(cleanBike),
    shoes: list(d.shoes).map(cleanShoe),
    settings: {
      appearance: ['system', 'light', 'dark'].includes(settings.appearance) ? settings.appearance : 'system',
      weightKg: weight >= 30 && weight <= 200 ? weight : 70,
      // 'system' follows the browser. A language this version does not have also falls back to 'system'.
      language: settings.language !== 'system' && availableLocales().includes(settings.language) ? settings.language : 'system',
      // Activities before this day are not imported, since they are already part of the start km.
      ...optional({
        syncFrom: typeof settings.syncFrom === 'string' && !isNaN(new Date(settings.syncFrom)) ? iso(settings.syncFrom) : null,
        syncEnded: typeof settings.syncEnded === 'string' && !isNaN(new Date(settings.syncEnded)) ? iso(settings.syncEnded) : null,
        ignoredActivities: activityIds(settings.ignoredActivities),
        newsSeen: typeof settings.newsSeen === 'string' && ID_RE.test(settings.newsSeen) ? settings.newsSeen : null,
      }),
    },
    selected: {
      bikes: typeof selected.bikes === 'string' && ID_RE.test(selected.bikes) ? selected.bikes : null,
      shoes: typeof selected.shoes === 'string' && ID_RE.test(selected.shoes) ? selected.shoes : null,
    },
  };
}
