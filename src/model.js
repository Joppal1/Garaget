// Calculations: wear, rides, foam recovery and background colours.
import { BACKGROUNDS, CATEGORIES, standardComponents, uid } from './data.js';
import { t } from './i18n/index.js';
import { km, kmNumber } from './i18n/format.js';

const DAY = 86400000;

const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// MARK: - Wear

/** Wear 0–1+: whichever runs out first of kilometres and time. null = no lifespan set. */
export function wear(component, now = new Date()) {
  const parts = [];
  if (component.lifespanKm) parts.push(component.km / component.lifespanKm);
  if (component.lifespanDays) {
    const days = (now - new Date(component.installedAt)) / DAY;
    parts.push(days / component.lifespanDays);
  }
  return parts.length ? Math.max(...parts) : null;
}

export function wearLevel(w) {
  if (w == null) return { key: 'unknown', label: t('wear.unknown'), color: 'var(--faint)' };
  if (w < 0.6) return { key: 'fresh', label: t('wear.fresh'), color: 'var(--sage)' };
  if (w < 0.85) return { key: 'used', label: t('wear.used'), color: 'var(--lime)' };
  if (w < 1) return { key: 'soon', label: t('wear.soon'), color: 'var(--peach)' };
  return { key: 'due', label: t('wear.due'), color: 'var(--coral)' };
}

export function componentUsage(c) {
  const days = Math.floor((Date.now() - new Date(c.installedAt)) / DAY);
  const parts = [c.lifespanKm ? t('component.usage.kmOf', { used: kmNumber(c.km), lifespan: km(c.lifespanKm) }) : km(c.km)];
  parts.push(
    c.lifespanDays
      ? t('component.usage.daysOf', { days, count: c.lifespanDays })
      : t('component.usage.days', { count: days }),
  );
  return parts.join(' · ');
}

export const sortedByWear = comps => [...comps].sort((a, b) => (wear(b) ?? -1) - (wear(a) ?? -1));

export function bikeStats(bike) {
  const wears = bike.components.map(c => wear(c));
  return {
    totalKm: bike.startKm + (bike.synced?.km ?? 0) + bike.rides.reduce((s, r) => s + r.km, 0),
    rides: bike.rides.length + (bike.synced?.count ?? 0),
    due: wears.filter(w => w != null && w >= 1).length,
    soon: wears.filter(w => w != null && w >= 0.85 && w < 1).length,
  };
}

/**
 * The part that was on the bike at a given time: the component itself, or an entry in its history if
 * it has been replaced since. null = nothing was fitted yet. Adding and removing a ride both use this,
 * so a ride is always taken away from the same part that it was added to.
 */
function partAt(c, date) {
  const parts = [...(c.history ?? []).map(h => ({ part: h, from: new Date(h.date) })), { part: c, from: new Date(c.installedAt) }];
  // The first part counts from the start of its day, so a ride earlier the same day is included.
  parts[0].from = new Date(startOfDay(parts[0].from));
  return parts.findLast(p => p.from <= date)?.part ?? null;
}

/** Whether a component is used with a wheelset. Components without a wheelset are always used. */
const usedWith = (c, wheelset) => !c.wheelset || c.wheelset === wheelset;

function addKm(bike, ride, sign) {
  for (const c of bike.components) {
    if (!usedWith(c, ride.wheelset)) continue;
    const part = partAt(c, new Date(ride.date));
    // Rounded, so that adding and removing rides leaves no decimals behind.
    if (part) part.km = Math.max(0, Math.round((part.km + sign * ride.km) * 1e6) / 1e6);
  }
}

const sameActivity = (a, source, externalId) => a.source === source && a.externalId === externalId;

/**
 * Adds a ride. Kilometres only count on components that were on the bike that day, and only on the
 * wheelset that was used (the mounted one unless another is given). Returns the ride, or null if a
 * ride with the same source and external id is already there.
 */
export function logRide(bike, { id = uid(), km: distance, date, title = null, source = null, externalId = null, gearId = null, wheelset = bike.activeWheelset }) {
  if (externalId && bike.rides.some(r => sameActivity(r, source, externalId))) return null;
  const ride = { id, date: date.toISOString(), km: distance, title, source, externalId };
  if (gearId) ride.gearId = gearId;
  if (wheelset) ride.wheelset = wheelset;
  bike.rides.push(ride);
  addKm(bike, ride, 1);
  return ride;
}

/** Removes a ride and takes its kilometres off the components again. Returns the ride, or null. */
export function removeRide(bike, rideId) {
  const ride = bike.rides.find(r => r.id === rideId);
  if (!ride) return null;
  bike.rides = bike.rides.filter(r => r !== ride);
  addKm(bike, ride, -1);
  return ride;
}

/** Moves a ride to another bike or wheelset, together with its kilometres. */
export function moveRide(from, rideId, to, wheelset = to.activeWheelset) {
  const ride = removeRide(from, rideId);
  return ride && logRide(to, { ...ride, date: new Date(ride.date), wheelset });
}

export function replaceComponent(c, { brand = c.brand, model = c.model, date = new Date() } = {}) {
  c.history = [...(c.history ?? []), { date: c.installedAt, km: c.km, brand: c.brand, model: c.model }];
  c.brand = brand;
  c.model = model;
  c.installedAt = date.toISOString();
  c.km = 0;
}

// MARK: - Wheelsets
//
// A bike without wheelsets works as before: its wheel components get every ride. With wheelsets, each
// wheel component belongs to one of them (component.wheelset) and only gets the rides on that set.

const isWheelPart = c => CATEGORIES[c.category]?.place === 'wheels';
const newWheelParts = (brakes, wheelset) =>
  standardComponents(brakes).filter(isWheelPart).map(c => ({ ...c, wheelset }));

/**
 * Adds a wheelset with new wheel components and returns it. The first time, the wheels already on the
 * bike become a wheelset of their own, called `currentName`, and keep their kilometres and rides.
 */
export function addWheelset(bike, name, currentName = '') {
  if (!bike.wheelsets?.length) {
    const current = { id: uid(), name: currentName };
    bike.wheelsets = [current];
    bike.activeWheelset = current.id;
    for (const c of bike.components) if (isWheelPart(c)) c.wheelset = current.id;
    for (const r of bike.rides) r.wheelset = current.id;
  }
  const set = { id: uid(), name };
  bike.wheelsets.push(set);
  bike.components.push(...newWheelParts(bike.brakes, set.id));
  return set;
}

/** Removes a wheelset and its components. The last one cannot be removed. Its rides stay on the bike. */
export function removeWheelset(bike, wheelsetId) {
  if ((bike.wheelsets?.length ?? 0) < 2) return false;
  bike.wheelsets = bike.wheelsets.filter(w => w.id !== wheelsetId);
  bike.components = bike.components.filter(c => c.wheelset !== wheelsetId);
  if (bike.activeWheelset === wheelsetId) bike.activeWheelset = bike.wheelsets[0].id;
  return true;
}

/** Rim brake: no discs or brake fluid. Disc brake: add them if missing, on every wheelset. */
export function setBrakes(bike, brakes) {
  bike.brakes = brakes;
  if (brakes === 'rim') {
    bike.components = bike.components.filter(c => !CATEGORIES[c.category]?.discOnly);
    return;
  }
  const sets = bike.wheelsets?.length ? bike.wheelsets.map(w => w.id) : [undefined];
  for (const c of standardComponents('disc').filter(c => CATEGORIES[c.category].discOnly)) {
    for (const wheelset of isWheelPart(c) ? sets : [undefined]) {
      if (bike.components.some(x => x.category === c.category && x.wheelset === wheelset)) continue;
      bike.components.push({ ...c, id: uid(), ...(wheelset ? { wheelset } : {}) });
    }
  }
}

// MARK: - Foam recovery (same model as FoamRecovery.swift)
//
// Load per run:        L = (d/10) · (m/70) · (42/s)²
// Compression:         C(t) = Σ L·e^(−(t−t_end)/τ),  τ = T / ln 20
// Ready when C < 0.05: t_ready = τ · ln(C / 0.05)

const READY = 0.05;
export const load = (distanceKm, weightKg, sizeEU) =>
  (distanceKm / 10) * (weightKg / 70) * (42 / sizeEU) ** 2;
const tau = hours => Math.max(hours, 1) * 3600000 / Math.log(1 / READY);
export const runEnd = run => new Date(new Date(run.date).getTime() + (run.minutes ?? run.km * 6) * 60000);

export function compression(shoe, weightKg, at = new Date()) {
  const t = tau(shoe.recoveryHours);
  return shoe.runs.reduce((sum, run) => {
    const l = load(run.km, weightKg, shoe.sizeEU);
    const elapsed = at - runEnd(run);
    if (elapsed < 0) return new Date(run.date) <= at ? sum + l : sum;
    if (elapsed > t * 15) return sum;
    return sum + l * Math.exp(-elapsed / t);
  }, 0);
}

export const timeUntilReady = (c, hours) => (c > READY ? tau(hours) * Math.log(c / READY) : 0);

export function shoeStats(shoe) {
  const total = shoe.startKm + (shoe.synced?.km ?? 0) + shoe.runs.reduce((s, r) => s + r.km, 0);
  const last = shoe.runs.reduce((a, r) => (!a || r.date > a.date ? r : a), shoe.synced?.last ? { date: shoe.synced.last } : null);
  return { totalKm: total, runs: shoe.runs.length + (shoe.synced?.count ?? 0), wear: total / shoe.lifespanKm,
           kmLeft: Math.max(shoe.lifespanKm - total, 0), last };
}

// MARK: - Background colours (same as BackgroundPalette in the app)

function hsb(h, s, b) {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6), f = h * 6 - i;
  const p = b * (1 - s), q = b * (1 - f * s), t = b * (1 - (1 - f) * s);
  const [r, g, bl] = [[b, t, p], [q, b, p], [p, b, t], [p, q, b], [t, p, b], [b, p, q]][i % 6];
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(bl * 255)})`;
}
const white = w => hsb(0, 0, w);
const EGGSHELL = 'rgb(243 238 227)';

export function palette(item, dark) {
  const choice = BACKGROUNDS[item?.background ?? 'automatic'] ?? BACKGROUNDS.automatic;
  let hs = choice.hs;
  if (!hs && item?.background === 'automatic' && item.hue != null) hs = [item.hue, item.sat ?? 0];
  if (!hs) {
    return dark
      ? { base: 'rgb(22 18 18)', g1: 'rgb(120 74 56)', g2: 'rgb(64 38 43)', g3: 'rgb(240 161 145)' }
      : { base: EGGSHELL, g1: 'rgb(237 199 179)', g2: 'rgb(230 214 209)', g3: 'rgb(240 161 145)' };
  }
  const [h, s0] = hs;
  if (s0 < 0.05) {
    return dark
      ? { base: white(0.035), g1: white(0.22), g2: white(0.10), g3: white(0.55) }
      : { base: EGGSHELL, g1: white(0.80), g2: white(0.88), g3: white(0.60) };
  }
  const s = Math.min(Math.max(s0, 0.3), 0.8);
  return dark
    ? { base: hsb(h, s * 0.55, 0.085), g1: hsb(h, s * 0.9, 0.45), g2: hsb(h + 0.03, s * 0.6, 0.26), g3: hsb(h - 0.03, s * 0.5, 0.85) }
    : { base: EGGSHELL, g1: hsb(h, s * 0.28, 0.92), g2: hsb(h + 0.03, s * 0.15, 0.95), g3: hsb(h - 0.03, s * 0.5, 0.85) };
}

// MARK: - Images

/** Reads an image file, shrinks it and extracts the colour. The background is not removed on the web. */
export async function readImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const { hue, sat, transparent } = dominantColor(canvas);
  const type = transparent ? 'image/webp' : 'image/jpeg';
  return { image: canvas.toDataURL(type, 0.86), hue, sat, transparent };
}

function dominantColor(source) {
  const w = 64, h = Math.max(8, Math.round(64 * source.height / source.width));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const weights = new Array(24).fill(0), sums = Array.from({ length: 24 }, () => [0, 0, 0]);
  let clear = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 20) clear++;
    if (data[i + 3] < 204) continue;
    const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const s = max ? d / max : 0;
    if (s < 0.25 || max < 0.12 || max > 0.97) continue;
    let hue = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hue = ((hue / 6) + 1) % 1;
    let weight = s * Math.exp(-(((x / w - 0.5) / 0.18) ** 2) - (((y / h - 0.4) / 0.3) ** 2));
    if (hue > 0.05 && hue < 0.14 && s < 0.65) weight *= 0.15;
    const k = Math.floor(hue * 24) % 24;
    weights[k] += weight;
    sums[k][0] += r * weight; sums[k][1] += g * weight; sums[k][2] += b * weight;
  }
  const transparent = clear > w * h * 0.05;
  const k = weights.indexOf(Math.max(...weights));
  if (!(weights[k] > 0.001)) return { hue: 0, sat: 0, transparent };
  const [r, g, b] = sums[k].map(v => v / weights[k]);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let hue = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: ((hue / 6) + 1) % 1, sat: max ? d / max : 0, transparent };
}
