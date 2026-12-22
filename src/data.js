// The data model: the same categories, guideline values and rules as in the iOS app.

export const CATEGORIES = {
  chain:          { name: 'Kedja',            km: 3000,  days: null, place: 'frame' },
  chainrings:     { name: 'Klingor',          km: 15000, days: null, place: 'frame' },
  brakePadsFront: { name: 'Bromsbelägg fram', km: 2000,  days: null, place: 'frame' },
  brakePadsRear:  { name: 'Bromsbelägg bak',  km: 2000,  days: null, place: 'frame' },
  barTape:        { name: 'Styrlinda',        km: null,  days: 365,  place: 'frame' },
  cables:         { name: 'Vajrar & höljen',  km: 8000,  days: 365,  place: 'frame' },
  bottomBracket:  { name: 'Vevlager',         km: 10000, days: null, place: 'frame' },
  brakeFluid:     { name: 'Bromsvätska',      km: null,  days: 365,  place: 'frame', discOnly: true },
  headset:        { name: 'Styrlager',        km: 20000, days: null, place: 'frame' },
  pedals:         { name: 'Pedaler',          km: 20000, days: null, place: 'frame' },
  cleats:         { name: 'Pedalklossar',     km: 4000,  days: null, place: 'frame' },
  tireFront:      { name: 'Däck fram',        km: 5000,  days: null, place: 'wheels' },
  tireRear:       { name: 'Däck bak',         km: 3500,  days: null, place: 'wheels' },
  cassette:       { name: 'Kassett',          km: 9000,  days: null, place: 'wheels' },
  rotorFront:     { name: 'Bromsskiva fram',  km: 15000, days: null, place: 'wheels', discOnly: true },
  rotorRear:      { name: 'Bromsskiva bak',   km: 15000, days: null, place: 'wheels', discOnly: true },
  sealant:        { name: 'Tätningsvätska',   km: null,  days: 120,  place: 'wheels' },
  hubService:     { name: 'Navservice',       km: 10000, days: 365,  place: 'wheels' },
};

export const BIKE_TYPES = {
  road: 'Landsväg', gravel: 'Gravel', cyclocross: 'Cyclocross', mtb: 'MTB', tt: 'Tempo',
};

export const FOAMS = {
  eva:      { name: 'EVA',       hours: 24, km: 700 },
  superEVA: { name: 'Super-EVA', hours: 36, km: 600 },
  tpu:      { name: 'TPU',       hours: 48, km: 800 },
  peba:     { name: 'PEBA',      hours: 48, km: 450 },
  other:    { name: 'Annat',     hours: 36, km: 600 },
};

/** Background choices, same as in the app. hs = [hue, saturation], null = default/automatic. */
export const BACKGROUNDS = {
  automatic: { name: 'Automatisk (från bilden)', hs: null },
  black:     { name: 'Svart',     hs: [0, 0] },
  red:       { name: 'Röd',       hs: [0.99, 0.5] },
  blue:      { name: 'Blå',       hs: [0.62, 0.6] },
  green:     { name: 'Grön',      hs: [0.40, 0.45] },
  purple:    { name: 'Lila',      hs: [0.76, 0.45] },
  warm:      { name: 'Varm brun', hs: null },
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function standardComponents(brakes, date = new Date()) {
  return Object.entries(CATEGORIES)
    .filter(([, c]) => brakes === 'disc' || !c.discOnly)
    .map(([key, c]) => ({
      id: uid(),
      category: key,
      name: c.name,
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
    name: 'Ny cykel', brand: '', model: '', year: null, type: 'road',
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
    name: 'Ny sko', brand: '', model: '', sizeEU: 42, foam: 'eva',
    recoveryHours: foam.hours, lifespanKm: foam.km, startKm: 0,
    image: null, hue: null, sat: null, background: 'automatic',
    retired: false,
    createdAt: new Date().toISOString(),
    runs: [],
    ...fields,
  };
}

// Sample data: the same bikes and shoes as in the app. Hue and saturation are computed from the images
// in the same way as the app's ColorExtractor.
export function sampleBikes() {
  const bikes = [
    newBike({ name: 'Inflite', brand: 'Canyon', model: 'Inflite CF SL 6', type: 'cyclocross',
      image: 'img/inflite.webp', hue: 0.632, sat: 0.677 }),
    newBike({ name: 'Speed Concept', brand: 'Trek', model: 'Speed Concept 7.0', year: 2012, type: 'tt',
      image: 'img/speed-concept.webp', hue: 0.589, sat: 0.696 }),
    newBike({ name: 'RR 9.6', brand: 'Superior', model: 'RR 9.6', type: 'road',
      image: 'img/superior-rr-9-6.webp', background: 'black' }),
    newBike({ name: 'Addict', brand: 'Scott', model: 'Addict R4', year: 2008, type: 'road', brakes: 'rim',
      image: 'img/scott-addict.webp', background: 'red' }),
  ];
  // Details as in the app's sample data.
  const set = (bike, cats, brand, model) => bike.components
    .filter(c => cats.includes(c.category)).forEach(c => { c.brand = brand; c.model = model; });
  set(bikes[0], ['tireFront', 'tireRear'], 'Continental', 'Grand Prix 5000');
  set(bikes[1], ['tireFront', 'tireRear'], 'Bontrager', '');
  set(bikes[2], ['chainrings'], 'Shimano', '105');
  set(bikes[2], ['tireFront', 'tireRear'], 'Schwalbe', 'Pro One');
  bikes[3].components = bikes[3].components.filter(c => c.category !== 'sealant');
  return bikes;
}

export function sampleShoes() {
  return [
    newShoe({ name: 'Superblast 3', brand: 'Asics', model: 'Superblast 3', foam: 'peba',
      recoveryHours: 48, lifespanKm: 600, image: 'img/superblast-3.webp', background: 'green' }),
    newShoe({ name: 'Metaspeed Edge Tokyo', brand: 'Asics', model: 'Metaspeed Edge Tokyo', foam: 'peba',
      recoveryHours: 48, lifespanKm: 350, image: 'img/metaspeed-edge-tokyo.webp', background: 'blue' }),
    newShoe({ name: 'GT-4000 4', brand: 'Asics', model: 'GT-4000 4', foam: 'eva',
      recoveryHours: 24, lifespanKm: 700, image: 'img/gt-4000-4.webp', hue: 0.63, sat: 0.472 }),
  ];
}
