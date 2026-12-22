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
const BUNDLED_IMAGE_RE = /^img\/[\w.-]+\.(?:webp|png|jpe?g|svg)$/;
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
  if (BUNDLED_IMAGE_RE.test(v) || DATA_IMAGE_RE.test(v)) return v;
  return STORAGE_PREFIX && v.startsWith(STORAGE_PREFIX) && /^[\w./%-]+$/.test(v.slice(STORAGE_PREFIX.length)) ? v : null;
};

const cleanHistory = h => list(h).map(x => ({ date: iso(x.date), km: finite(x.km), brand: text(x.brand), model: text(x.model) }));
const cleanComponent = c => ({
  id: id(c.id),
  category: oneOf(c.category, CATEGORIES, 'chain'),
  name: text(c.name, en['component.defaultName']),
  brand: text(c.brand), model: text(c.model),
  installedAt: iso(c.installedAt),
  km: finite(c.km),
  lifespanKm: finiteOrNull(c.lifespanKm), lifespanDays: finiteOrNull(c.lifespanDays),
  ...(c.history ? { history: cleanHistory(c.history) } : {}),
});
const cleanRide = r => ({
  id: id(r.id), date: iso(r.date), km: finite(r.km),
  title: textOrNull(r.title), source: textOrNull(r.source), externalId: textOrNull(r.externalId),
});
const cleanRun = r => ({
  id: id(r.id), date: iso(r.date), km: finite(r.km), minutes: finiteOrNull(r.minutes),
  title: textOrNull(r.title), source: textOrNull(r.source),
});
const cleanBike = b => ({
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
  components: list(b.components).map(cleanComponent),
});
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
    },
    selected: {
      bikes: typeof selected.bikes === 'string' && ID_RE.test(selected.bikes) ? selected.bikes : null,
      shoes: typeof selected.shoes === 'string' && ID_RE.test(selected.shoes) ? selected.shoes : null,
    },
  };
}
