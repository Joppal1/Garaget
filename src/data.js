// The data model: the same categories, guideline values and rules as in the iOS app.
// Display names are not stored here: they come from src/i18n (category.*, bikeType.*, foam.*, background.*).
import en from './i18n/en.js';

export const CATEGORIES = {
  chain:          { km: 3000,  days: null, place: 'frame' },
  chainrings:     { km: 15000, days: null, place: 'frame' },
  brakePadsFront: { km: 2000,  days: null, place: 'frame' },
  brakePadsRear:  { km: 2000,  days: null, place: 'frame' },
  barTape:        { km: null,  days: 365,  place: 'frame' },
  cables:         { km: 8000,  days: 365,  place: 'frame' },
  bottomBracket:  { km: 10000, days: null, place: 'frame' },
  brakeFluid:     { km: null,  days: 365,  place: 'frame', discOnly: true },
  headset:        { km: 20000, days: null, place: 'frame' },
  pedals:         { km: 20000, days: null, place: 'frame' },
  cleats:         { km: 4000,  days: null, place: 'frame' },
  tireFront:      { km: 5000,  days: null, place: 'wheels' },
  tireRear:       { km: 3500,  days: null, place: 'wheels' },
  cassette:       { km: 9000,  days: null, place: 'wheels' },
  rotorFront:     { km: 15000, days: null, place: 'wheels', discOnly: true },
  rotorRear:      { km: 15000, days: null, place: 'wheels', discOnly: true },
  sealant:        { km: null,  days: 120,  place: 'wheels' },
  hubService:     { km: 10000, days: 365,  place: 'wheels' },
};

export const BIKE_TYPES = ['road', 'gravel', 'cyclocross', 'mtb', 'tt'];

export const FOAMS = {
  eva:      { hours: 24, km: 700 },
  superEVA: { hours: 36, km: 600 },
  tpu:      { hours: 48, km: 800 },
  peba:     { hours: 48, km: 450 },
  other:    { hours: 36, km: 600 },
};

/** Background choices, same as in the app. hs = [hue, saturation], null = default/automatic. */
export const BACKGROUNDS = {
  automatic: { hs: null },
  black:     { hs: [0, 0] },
  red:       { hs: [0.99, 0.5] },
  blue:      { hs: [0.62, 0.6] },
  green:     { hs: [0.40, 0.45] },
  purple:    { hs: [0.76, 0.45] },
  warm:      { hs: null },
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function standardComponents(brakes, date = new Date()) {
  return Object.entries(CATEGORIES)
    .filter(([, c]) => brakes === 'disc' || !c.discOnly)
    .map(([key, c]) => ({
      id: uid(),
      category: key,
      name: en[`category.${key}`], // stored default (English); the UI shows the translated category name
      brand: '',
      model: '',
      installedAt: date.toISOString(),
      km: 0,
      lifespanKm: c.km,
      lifespanDays: c.days,
    }));
}

export function newBike(fields) {
  const brakes = fields.brakes ?? 'disc';
  return {
    id: uid(),
    name: en['bike.defaultName'], brand: '', model: '', year: null, type: 'road',
    image: null, hue: null, sat: null, background: 'automatic',
    startKm: 0,
    createdAt: new Date().toISOString(),
    rides: [],
    components: standardComponents(brakes),
    ...fields,
    brakes,
  };
}

export function newShoe(fields) {
  const foam = FOAMS[fields.foam ?? 'eva'];
  return {
    id: uid(),
    name: en['shoe.defaultName'], brand: '', model: '', sizeEU: 42, foam: 'eva',
    recoveryHours: foam.hours, lifespanKm: foam.km, startKm: 0,
    image: null, hue: null, sat: null, background: 'automatic',
    retired: false,
    createdAt: new Date().toISOString(),
    runs: [],
    ...fields,
  };
}

// Sample data for a first-time visitor: one bike and one pair of shoes, without pictures.
export const sampleBikes = (name = en['sample.bike']) => [newBike({ name, type: 'road' })];
export const sampleShoes = (name = en['sample.shoe']) => [newShoe({ name })];
