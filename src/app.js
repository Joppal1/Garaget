// Garage on the web: the same views as the iOS app, built with plain HTML and JavaScript.
import {
  state, save, insertSamples, exportJSON, importJSON, resetAll,
  account, cloudEnabled, skippedLogin, skipLogin, sendLoginLink, verifyCode, currentUser, useAccount, logOut,
  refreshFromAccount, flush, storeImage, forgetImage, onSyncChange,
} from './store.js';
import { CATEGORIES, BIKE_TYPES, FOAMS, BACKGROUNDS, newBike, newShoe, standardComponents, uid } from './data.js';
import {
  km, kmNumber, km1, duration, dateText, weekdayTime, daysAgo,
  wear, wearLevel, componentUsage, sortedByWear, bikeStats, logRide, replaceComponent,
  compression, timeUntilReady, load, shoeStats, palette, readImage,
} from './model.js';
import { html, raw, attrs } from './ui/html.js';
import { th } from './ui/translate.js';
import { t, labels, getLocale, setLocale, resolveLocale, languageNames, builtInName } from './i18n/index.js';

// MARK: - Helpers

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const join = (parts, sep = ' · ') => parts.filter(p => p !== null && p !== undefined && p !== '').join(sep);
const pad = n => String(n).padStart(2, '0');
const toDateInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDateTimeInput = d => `${toDateInput(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parseNumber = v => { const n = parseFloat(String(v).replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : null; };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** Wide two-column layout, same breakpoint as in style.css. */
const wide = matchMedia('(min-width: 1000px)');

// Icons are trusted markup written in this file, so they are marked as raw.
const svg = body =>
  raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`);
const ICON = {
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  bike: svg('<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16 9 9h7l2.5 7M12 16 9 9M16 9l-1.5-3H13"/>'),
  shoe: svg('<path d="M3 16.5V10c0-1 .8-1.6 1.7-1.3l3 1c1.3.4 2.5-.3 3-1.5l.6-1.4 2 1.2c.5.3.8.8 1 1.3l.4 1.2c.3.8 1 1.4 1.8 1.6l2.4.6c1.2.3 2.1 1.4 2.1 2.6v1.2H3z"/><path d="M3 18.5h18"/>'),
  gauge: svg('<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="m12 13 3.5-4"/><circle cx="12" cy="13" r="1"/>'),
  alert: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>'),
  hourglass: svg('<path d="M6.5 3h11M6.5 21h11M7.5 3c0 4.5 4.5 5.5 4.5 9s-4.5 4.5-4.5 9M16.5 3c0 4.5-4.5 5.5-4.5 9s4.5 4.5 4.5 9"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  run: svg('<circle cx="14.5" cy="4.5" r="1.8"/><path d="m8 21 3-6 3 2v4M6 11l3-3h4l2 3 3 1M10.5 8 9 14l-4 1"/>'),
  hash: svg('<path d="M5 9h15M4 15h15M10 3 8 21M16 3l-2 18"/>'),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
  wrench: svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5l-6 6a1.4 1.4 0 0 0 2 2l6-6a4 4 0 0 0 5-5.4l-2.4 2.4-2.1-.5-.5-2.1z"/>'),
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  person: svg('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.7-5.5 7-5.5s6.2 1.9 7 5.5"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  image: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-5 4 4 3-3 4 4"/>'),
};

// MARK: - Appearance

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => state.settings.appearance === 'dark' || (state.settings.appearance === 'system' && darkQuery.matches);
function applyTheme() {
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = isDark() ? '#161212' : '#f3eee3';
}
darkQuery.addEventListener('change', () => { applyTheme(); renderBackground(); });

// MARK: - Mode and selection

const ui = { whole: new Set(), progress: 0 };

const items = () => state.mode === 'bikes'
  ? state.bikes
  : [...state.shoes.filter(s => !s.retired), ...state.shoes.filter(s => s.retired)];
const selectedIndex = () => Math.max(0, items().findIndex(x => x.id === state.selected[state.mode]));
const find = id => state.bikes.find(b => b.id === id) ?? state.shoes.find(s => s.id === id);

// MARK: - Rendering

/** Uses the language from the settings: a chosen language, or the browser's when set to 'system'. */
function applyLanguage() {
  setLocale(resolveLocale(state.settings.language));
}

/** Text that lives in index.html rather than in a template: the page language and a few labels. */
function applyStaticText() {
  applyLanguage();
  document.documentElement.lang = getLocale();
  document.title = t('app.name');
  $('#settings-button').setAttribute('aria-label', t('nav.settings'));
  $('#tabs').setAttribute('aria-label', t('nav.tabs'));
}

/** The name shown for a component. A name that is not one of the built-in names is a custom name and is kept. */
const componentName = c => builtInName(`category.${c.category}`, c.name);

function render() {
  const list = items();
  const bikes = state.mode === 'bikes';
  applyStaticText();
  $('#title').textContent = t(bikes ? 'app.title.bikes' : 'app.title.shoes');
  $('#mode-button').innerHTML = bikes ? ICON.shoe : ICON.bike;
  $('#mode-button').setAttribute('aria-label', t(bikes ? 'nav.showShoes' : 'nav.showBikes'));
  $('#add-button').innerHTML = ICON.plus;
  $('#add-button').setAttribute('aria-label', t(bikes ? 'nav.newBike' : 'nav.newShoe'));
  $('#settings-button').innerHTML = ICON.gear;
  renderAccount();

  if (!list.some(x => x.id === state.selected[state.mode])) state.selected[state.mode] = list[0]?.id ?? null;

  // Tabs
  $('#tabs').innerHTML = list.length
    ? html`<span class="tab-indicator"></span>${list.map((x, i) =>
        html`<button class="tab" role="tab" data-action="tab" data-index="${i}">${x.name}</button>`)}`
    : '';

  // Pages (each page keeps its own scroll position)
  const pager = $('#pager');
  const scrolls = Object.fromEntries($$('.page', pager).map(p => [p.dataset.id, $('.page-inner', p).scrollTop]));
  pager.innerHTML = list.length
    ? html`${list.map(x => html`<section class="page" data-id="${x.id}"><div class="page-inner"><div class="page-content">${
        bikes ? bikePage(x) : shoePage(x)}</div></div></section>`)}`
    : html`<section class="page"><div class="page-inner">${emptyState()}</div></section>`;
  $$('.page', pager).forEach(p => { const top = scrolls[p.dataset.id]; if (top) $('.page-inner', p).scrollTop = top; });

  pager.scrollLeft = selectedIndex() * pager.clientWidth;
  ui.progress = selectedIndex();
  $$('.hero img', pager).forEach(img => img.complete ? layoutHero(img) : img.addEventListener('load', () => layoutHero(img), { once: true }));
  renderBackground();
  update();
}

function emptyState() {
  const bikes = state.mode === 'bikes';
  const kind = bikes ? 'bikes' : 'shoes';
  return html`<div class="empty">
    <div class="breathing">${bikes ? ICON.bike : ICON.shoe}</div>
    <p class="eyebrow">${t(`empty.${kind}.eyebrow`)}</p>
    <h2>${t(`empty.${kind}.title`)}</h2>
    <p>${t(`empty.${kind}.text`)}</p>
    <button class="pill primary" style="flex:none;padding:14px 28px" data-action="add">${t(`empty.${kind}.add`)}</button>
    <button class="link-button" data-action="samples">${t(`empty.${kind}.samples`)}</button>
  </div>`;
}

function stat(icon, label, value, color = 'var(--sand)') {
  return html`<div class="stat"><div class="stat-icon" style="color:${color}">${ICON[icon]}</div>
    <div style="min-width:0"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div></div>`;
}

function wearBar(w) {
  const level = wearLevel(w);
  const pct = w == null ? 0 : Math.min(Math.max(w, 0), 1) * 100;
  return html`<div class="wear-bar"><div style="width:${pct}%;background:${level.color};opacity:${w == null ? 0 : 1}"></div></div>`;
}

function componentRow(bike, c) {
  const w = wear(c);
  const level = wearLevel(w);
  const sub = join([c.brand, c.model], ' ');
  return html`<button class="list-row" data-action="component" data-bike="${bike.id}" data-id="${c.id}">
    <div class="row-head"><span class="row-title">${componentName(c)}${sub ? html` <span style="color:var(--faint)">${sub}</span>` : ''}</span>
      <span class="level" style="color:${level.color}">${level.label}</span></div>
    ${wearBar(w)}
    <span class="row-sub">${componentUsage(c)}</span>
  </button>`;
}

// MARK: Bike page

function bikePage(bike) {
  const s = bikeStats(bike);
  const whole = ui.whole.has(bike.id);
  const hero = bike.image
    ? html`<div class="hero ${whole ? 'whole' : 'partial'}" style="height:${whole ? 220 : 320}px">
         <img src="${bike.image}" alt="${join([bike.brand, bike.model], ' ')}" draggable="false"></div>`
    : html`<div class="hero-empty">${ICON.bike}</div>`;

  const comps = whole
    ? [['frame', t('bike.group.frame')], ['wheels', t('bike.group.wheels')]].map(([place, title]) => {
        const list = sortedByWear(bike.components.filter(c => (CATEGORIES[c.category]?.place ?? 'frame') === place));
        return list.length ? html`<div class="card"><p class="eyebrow">${title}</p><div class="list">${list.map(c => componentRow(bike, c))}</div></div>` : '';
      })
    : html`<div class="card"><p class="eyebrow">${t('bike.mostWorn')}</p><div class="list">${
        sortedByWear(bike.components).slice(0, wide.matches ? 6 : 4).map(c => componentRow(bike, c))}</div></div>`;

  const rides = [...bike.rides].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  // Two columns on wide screens: image and components on the left, name and figures on the right.
  // On mobile everything is one column in the same order as in the app (see .page-content in the CSS).
  return html`<div class="col-main">
      ${hero}
      <div class="comps">${comps}</div>
    </div>
    <div class="col-side">
      <div class="header">
        <p class="eyebrow">${join([bike.brand, t(`bikeType.${bike.type}`)])}</p>
        <h2 class="name">${bike.name}</h2>
        <p class="subtitle">${join([bike.model, bike.year])}</p>
      </div>
      <div class="stats">
        ${stat('gauge', t('stat.kmTotal'), kmNumber(s.totalKm))}
        ${stat('bike', t('stat.rides'), s.rides)}
        ${stat('alert', t('stat.due'), s.due, s.due ? 'var(--coral)' : 'var(--sand)')}
        ${stat('hourglass', t('stat.soon'), s.soon, s.soon ? 'var(--peach)' : 'var(--sand)')}
      </div>
      <div class="actions">
        <button class="pill wide" data-action="toggle-whole" data-id="${bike.id}">${whole
          ? html`${ICON.back}${t(wide.matches ? 'bike.mostWorn' : 'bike.back')}`
          : html`${ICON.wrench}${t(wide.matches ? 'bike.allComponents' : 'bike.components')}`}</button>
        <button class="pill" data-action="ride" data-id="${bike.id}">${ICON.plus}${t('bike.logKm')}</button>
        <button class="pill" data-action="edit" data-id="${bike.id}">${ICON.list}${t('common.details')}</button>
      </div>
      ${rides.length ? html`<div class="card rides"><p class="eyebrow">${t('bike.recentRides')}</p><div class="list">${rides.map(r => html`
        <div class="list-row" style="cursor:default"><div class="row-head">
          <span><span class="row-title">${r.title ?? dateText(r.date)}</span><br>
          <span class="row-sub">${join([r.title ? dateText(r.date) : null, r.source])}</span></span>
          <span style="font-family:var(--serif);font-size:18px">${km1(r.km)}</span></div></div>`)}</div></div>` : ''}
    </div>`;
}

/** The image: in the start view the front of the bike is visible, coming in from the right. "Components" shows the whole bike.
 *  On wide screens the whole bike is always shown, large, in the left column. */
function layoutHero(img) {
  const hero = img.parentElement;
  if (!hero || !img.naturalWidth) return;
  const W = hero.clientWidth;
  const ratio = img.naturalHeight / img.naturalWidth;
  const inset = wide.matches ? 0 : 24;
  const imgW = W - inset * 2;
  img.style.opacity = 1;
  const wholeH = imgW * ratio;
  img.style.width = `${imgW}px`;
  if (hero.classList.contains('whole') || wide.matches) {
    img.style.transform = 'translateY(10px) scale(1)';
    img.style.right = `${inset}px`;
    hero.style.setProperty('--fade-start', '0px');
    hero.style.setProperty('--fade-end', '0px');
    hero.style.height = `${wholeH + 30}px`;
  } else {
    const visibleFromX = 0.45, trailingInset = 12, maxHeight = 560;
    const scale = (W - trailingInset) / (imgW * (1 - visibleFromX));
    img.style.right = `${trailingInset}px`;
    img.style.transform = `scale(${scale})`;
    // Soft edge where the image meets the left edge, 70 points wide on screen.
    const edge = imgW * visibleFromX;
    hero.style.setProperty('--fade-start', `${edge}px`);
    hero.style.setProperty('--fade-end', `${edge + 70 / scale}px`);
    hero.style.height = `${Math.min(wholeH * scale, maxHeight)}px`;
  }
}

// MARK: Shoe page

function recoveryHTML(shoe, now = new Date()) {
  const c = compression(shoe, state.settings.weightKg, now);
  const left = timeUntilReady(c, shoe.recoveryHours);
  const recovered = Math.max(0, 1 - Math.min(c, 1));
  const ready = left <= 0;
  const color = ready ? 'var(--sage)' : recovered >= 0.6 ? 'var(--lime)' : recovered >= 0.3 ? 'var(--peach)' : 'var(--coral)';
  const circumference = 2 * Math.PI * 28;
  return html`<div class="recovery">
      <div class="ring"><svg viewBox="0 0 64 64" aria-hidden="true">
        <circle class="track" cx="32" cy="32" r="28"/>
        <circle class="value" cx="32" cy="32" r="28" stroke="${color}" stroke-dasharray="${circumference}" stroke-dashoffset="${circumference * (1 - recovered)}"/>
      </svg><span>${Math.round(recovered * 100)}</span></div>
      <div><p class="eyebrow">${t('shoe.recovery')}</p>
        <div class="recovery-title">${ready ? t('shoe.ready') : t('shoe.readyIn', { duration: duration(left) })}</div>
        ${ready ? '' : html`<div class="row-sub" style="font-size:13px">${t('shoe.approximately', { time: weekdayTime(new Date(now.getTime() + left)) })}</div>`}
      </div>
    </div>
    <p class="small" style="margin-top:14px">${t('shoe.compression', {
      percent: Math.round(Math.min(c, 1.5) * 100),
      weight: Math.round(state.settings.weightKg),
      hours: Math.round(shoe.recoveryHours),
    })}</p>`;
}

function shoePage(shoe) {
  const s = shoeStats(shoe);
  const level = wearLevel(s.wear);
  const runs = [...shoe.runs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  return html`<div class="col-main">
      ${shoe.image
        ? html`<div class="shoe-hero"><div class="shadow"></div><img src="${shoe.image}" alt="${join([shoe.brand, shoe.model], ' ')}" class="${shoe.flipped ? 'flipped' : ''}" draggable="false"></div>`
        : html`<div class="hero-empty">${ICON.shoe}</div>`}
      <div class="card recovery-card" data-recovery="${shoe.id}" style="padding:20px">${recoveryHTML(shoe)}</div>
    </div>
    <div class="col-side">
      <div class="header">
        <p class="eyebrow">${join([shoe.brand, FOAMS[shoe.foam] && t(`foam.${shoe.foam}`)])}</p>
        <h2 class="name">${shoe.name}</h2>
        <p class="subtitle">${join([shoe.model, t('shoe.size', { size: String(shoe.sizeEU).replace('.', ',') })])}</p>
      </div>
      <div class="stats">
        ${stat('run', t('stat.kmTotal'), kmNumber(s.totalKm))}
        ${stat('hash', t('stat.runs'), s.runs)}
        ${stat('hourglass', t('stat.kmLeft'), kmNumber(s.kmLeft), level.color)}
        ${stat('clock', t('stat.lastRun'), daysAgo(s.last?.date))}
      </div>
      <div class="card wear-card" style="display:flex;flex-direction:column;gap:10px">
        <div class="row-head"><p class="eyebrow">${t('shoe.wear')}</p><span class="level" style="color:${level.color}">${level.label}</span></div>
        ${wearBar(s.wear)}
        <span class="row-sub">${t('shoe.wearOf', { used: kmNumber(s.totalKm), lifespan: km(shoe.lifespanKm) })}</span>
      </div>
      <div class="actions">
        <button class="pill" data-action="run" data-id="${shoe.id}">${ICON.plus}${t('shoe.logRun')}</button>
        <button class="pill" data-action="edit" data-id="${shoe.id}">${ICON.list}${t('common.details')}</button>
      </div>
      ${runs.length ? html`<div class="card rides"><p class="eyebrow">${t('shoe.recentRuns')}</p><div class="list">${runs.map(r => html`
        <div class="list-row" style="cursor:default"><div class="row-head">
          <span><span class="row-title">${r.title ?? dateText(r.date)}</span><br>
          <span class="row-sub">${join([r.title ? dateText(r.date) : null, r.minutes ? duration(r.minutes * 60000) : null, r.source])}</span></span>
          <span style="font-family:var(--serif);font-size:18px">${km1(r.km)}</span></div></div>`)}</div></div>` : ''}
    </div>`;
}

// MARK: - Background and swiping

function renderBackground() {
  const dark = isDark();
  const list = items();
  const palettes = list.length ? list.map(x => palette(x, dark)) : [palette(null, dark)];
  $('#background').innerHTML = html`${palettes.map(p => html`<div class="bg-layer" style="background-color:${p.base}">
      <div class="glow g1" style="background:${p.g1}"></div>
      <div class="glow g2" style="background:${p.g2}"></div>
      <div class="glow g3" style="background:${p.g3}"></div></div>`)}`;
  document.body.style.background = palettes[0].base;
  update();
}

/** Runs every frame during a swipe: the pages stay still and fade, the background follows the finger. */
function update() {
  const pager = $('#pager');
  const width = pager.clientWidth || 1;
  const progress = pager.scrollLeft / width;
  ui.progress = progress;

  $$('.page', pager).forEach((page, i) => {
    const p = i - progress;
    const inner = page.firstElementChild;
    inner.style.opacity = 1 - Math.min(Math.abs(p) * 1.4, 1);
    inner.style.transform = Math.abs(p) < 0.999 ? `translateX(${-p * width}px)` : '';
  });

  const layers = $$('.bg-layer');
  const f = Math.min(Math.max(progress, 0), layers.length - 1);
  const lower = Math.floor(f), upper = Math.min(lower + 1, layers.length - 1), t = f - lower;
  layers.forEach((layer, i) => {
    const opacity = i === lower ? 1 : i === upper ? t : 0;
    layer.style.opacity = opacity;
    layer.style.visibility = opacity > 0.001 ? 'visible' : 'hidden';
    layer.style.zIndex = i === upper ? 1 : 0;
  });

  // The tabs follow along
  const index = Math.round(progress);
  const tabs = $$('.tab');
  tabs.forEach((tab, i) => tab.setAttribute('aria-selected', i === index ? 'true' : 'false'));
  const active = tabs[index], indicator = $('.tab-indicator');
  if (active && indicator) {
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.height = `${active.offsetHeight}px`;
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
  }
}

let scrollFrame = 0, settleTimer = 0;
$('#pager').addEventListener('scroll', () => {
  cancelAnimationFrame(scrollFrame);
  scrollFrame = requestAnimationFrame(update);
  clearTimeout(settleTimer);
  settleTimer = setTimeout(settle, 120);
}, { passive: true });

function settle() {
  const list = items();
  const index = Math.round(ui.progress);
  const item = list[index];
  if (item && state.selected[state.mode] !== item.id) {
    state.selected[state.mode] = item.id;
    save();
    $$('.tab')[index]?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
  }
}

function goTo(index) {
  const pager = $('#pager');
  pager.scrollTo({ left: index * pager.clientWidth, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
}

addEventListener('resize', () => {
  const pager = $('#pager');
  pager.scrollLeft = selectedIndex() * pager.clientWidth;
  $$('.hero img').forEach(layoutHero);
  update();
});

// The countdown for the shoes updates every minute.
setInterval(() => {
  $$('[data-recovery]').forEach(el => { const shoe = find(el.dataset.recovery); if (shoe) el.innerHTML = recoveryHTML(shoe); });
}, 60000);

// MARK: - Sheets (forms)

const sheet = $('#sheet');

function openSheet({ title, body, saveLabel = t('common.save'), onSave, onMount, cancelLabel = t('common.cancel'), hideSave = false }) {
  sheet.innerHTML = html`<form class="sheet-inner" novalidate tabindex="-1">
    <header class="sheet-head">
      <h2>${title}</h2>
      <button type="button" class="icon-button" data-close aria-label="${t('common.close')}">${ICON.close}</button>
    </header>
    <div class="sheet-body">${body}</div>
    <footer class="sheet-foot">
      ${cancelLabel ? html`<button type="button" class="btn ghost" data-close>${cancelLabel}</button>` : ''}
      ${hideSave ? '' : html`<button type="submit" class="btn primary">${saveLabel}</button>`}
    </footer></form>`;
  const form = $('form', sheet);
  $$('[data-close]', sheet).forEach(b => b.addEventListener('click', () => sheet.close()));
  // The image picker shows the chosen image immediately.
  $$('.file-picker input[type=file]', sheet).forEach(input => input.addEventListener('change', () => {
    const file = input.files[0];
    const picker = input.closest('.file-picker');
    $('.file-name', picker).textContent = file ? file.name : t('picture.none');
    if (file) $('.file-thumb', picker).outerHTML = html`<img class="file-thumb" src="${URL.createObjectURL(file)}" alt="">`;
  }));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!onSave) return sheet.close();
    const submit = $('button[type=submit]', form);
    if (submit) submit.disabled = true;
    const ok = await onSave(form);
    if (submit) submit.disabled = false;
    if (ok !== false) { save(); sheet.close(); render(); }
  });
  onMount?.(form);
  if (!sheet.open) sheet.showModal(); // already open when the sheet is rebuilt, for example after changing language
  // With a mouse the cursor goes in the first field. On mobile the keyboard doesn't open by itself.
  const first = $('.sheet-body input:not([type=file]):not([type=checkbox]), .sheet-body select', sheet);
  if (first && matchMedia('(pointer: fine)').matches) first.focus(); else form.focus();
}
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

/** A field with a label above it. wide = full width, unit = unit on the right inside the box. */
const field = (label, input, { wide = false, unit = '' } = {}) =>
  html`<label class="input${wide ? ' wide' : ''}"><span class="input-label">${label}</span>
    <span class="input-box">${input}${unit ? html`<span class="unit">${unit}</span>` : ''}</span></label>`;
const textInput = (name, value, placeholder = '') => html`<input name="${name}" value="${value}" placeholder="${placeholder}" autocomplete="off">`;
const numberInput = (name, value, placeholder = '0', cls = '') => html`<input name="${name}" value="${value}" placeholder="${placeholder}" inputmode="decimal" autocomplete="off" class="${cls}">`;
const select = (name, options, value) => html`<select name="${name}">${Object.entries(options).map(([k, v]) =>
  html`<option value="${k}"${attrs({ selected: k === value })}>${v}</option>`)}</select>`;
const toggle = (label, name, checked) =>
  html`<label class="toggle wide"><input type="checkbox" role="switch" name="${name}"${attrs({ checked })}><span class="switch" aria-hidden="true"></span><span>${label}</span></label>`;
/** A button. `attributes` is an object of extra attributes, for example { 'data-delete': true }. */
const button = (label, attributes = {}, kind = '') => html`<button type="button" class="btn ${kind}"${attrs(attributes)}>${label}</button>`;
const filePicker = current => html`<div class="input wide"><span class="input-label">${t('field.picture')}</span>
    <div class="file-picker">
      ${current ? html`<img class="file-thumb" src="${current}" alt="">` : html`<span class="file-thumb no-image">${ICON.image}</span>`}
      <label class="btn">${t('picture.choose')}<input type="file" name="image" accept="image/*" class="visually-hidden"></label>
      <span class="file-name">${t(current ? 'picture.current' : 'picture.none')}</span>
    </div></div>`;
/** A section of the form. layout: 'form-grid' (fields in two columns), 'form-actions' (buttons) or 'form-list'. */
const group = (title, rows, footer = '', layout = 'form-grid') =>
  html`<section class="form-section">${title ? html`<h3 class="section-title">${title}</h3>` : ''}
    <div class="${layout}">${rows}</div>${footer ? html`<p class="hint">${footer}</p>` : ''}</section>`;
const bgOptions = () => labels('background', Object.keys(BACKGROUNDS));

async function applyImage(form, target) {
  const file = form.elements.image?.files?.[0];
  if (!file) return true;
  try {
    const result = await readImage(file);
    // Signed in: the image is uploaded to the account. Otherwise it is stored in the browser.
    const image = await storeImage(result.image, target.image);
    Object.assign(target, { image, hue: result.hue, sat: result.sat });
    if (!result.transparent) alert(t('picture.hasBackground'));
    return true;
  } catch {
    alert(t(account.user ? 'picture.uploadFailed' : 'picture.readFailed'));
    return false;
  }
}

// Log km
function rideSheet(bike) {
  openSheet({
    title: t('sheet.ride.title'),
    body: group('', [
      field(t('field.distance'), numberInput('km', '', '0', 'big'), { wide: true, unit: 'km' }),
      field(t('field.date'), html`<input type="date" name="date" value="${toDateInput(new Date())}" max="${toDateInput(new Date())}">`),
      field(t('field.name'), textInput('title', '', t('common.optional'))),
    ], t('sheet.ride.hint')),
    onSave(form) {
      const distance = parseNumber(form.elements.km.value);
      if (!distance || distance <= 0) { form.elements.km.focus(); return false; }
      const [y, m, d] = form.elements.date.value.split('-').map(Number);
      const today = toDateInput(new Date()) === form.elements.date.value;
      logRide(bike, { km: distance, date: today ? new Date() : new Date(y, m - 1, d, 12), title: form.elements.title.value.trim() || null });
    },
  });
}

// New or edit bike
function bikeSheet(bike) {
  const isNew = !bike;
  const b = bike ?? { name: '', brand: '', model: '', year: '', type: 'road', brakes: 'disc', background: 'automatic', startKm: 0 };
  openSheet({
    title: isNew ? t('nav.newBike') : b.name,
    body: [group(t('sheet.bike.group'), [
      field(t('field.name'), textInput('name', b.name, t('sheet.bike.namePlaceholder'))),
      field(t('field.brand'), textInput('brand', b.brand)),
      field(t('field.model'), textInput('model', b.model)),
      field(t('field.year'), numberInput('year', b.year, '')),
      field(t('field.type'), select('type', labels('bikeType', BIKE_TYPES), b.type)),
      field(t('field.brakes'), select('brakes', labels('brakes', ['disc', 'rim']), b.brakes)),
      field(t('field.startKm'), numberInput('startKm', b.startKm), { unit: 'km' }),
    ]), group(t('field.picture'), [
      filePicker(b.image),
      field(t('field.background'), select('background', bgOptions(), b.background), { wide: true }),
    ], t('picture.hint')),
      isNew ? '' : group('', [button(t('sheet.bike.delete'), { 'data-delete': true }, 'danger')], '', 'form-actions')],
    onMount(form) {
      $('[data-delete]', form)?.addEventListener('click', () => {
        if (!confirm(t('sheet.bike.confirmDelete', { name: b.name }))) return;
        forgetImage(b.image);
        state.bikes = state.bikes.filter(x => x.id !== b.id);
        save(); sheet.close(); render();
      });
    },
    async onSave(form) {
      const e = form.elements;
      const target = isNew ? newBike({ brakes: e.brakes.value }) : bike;
      if (!(await applyImage(form, target))) return false;
      target.name = e.name.value.trim() || (e.model.value.trim() || t('bike.defaultName'));
      target.brand = e.brand.value.trim();
      target.model = e.model.value.trim();
      target.year = parseNumber(e.year.value);
      target.type = e.type.value;
      target.startKm = parseNumber(e.startKm.value) ?? 0;
      target.background = e.background.value;
      if (!isNew && e.brakes.value !== target.brakes) adaptBrakes(target, e.brakes.value);
      if (isNew) { state.bikes.push(target); state.selected.bikes = target.id; }
    },
  });
}

/** Rim brake: no discs or brake fluid. Disc brake: add them if missing. */
function adaptBrakes(bike, brakes) {
  bike.brakes = brakes;
  if (brakes === 'rim') {
    bike.components = bike.components.filter(c => !CATEGORIES[c.category]?.discOnly);
  } else {
    const have = new Set(bike.components.map(c => c.category));
    bike.components.push(...standardComponents('disc').filter(c => CATEGORIES[c.category].discOnly && !have.has(c.category)));
  }
}

// Component
function componentSheet(bike, c) {
  openSheet({
    title: componentName(c),
    body: [group(t('sheet.component.group'), [
      field(t('field.brand'), textInput('brand', c.brand)),
      field(t('field.model'), textInput('model', c.model)),
      field(t('field.installed'), html`<input type="date" name="installed" value="${toDateInput(new Date(c.installedAt))}">`),
      field(t('field.sinceReplacement'), numberInput('km', Math.round(c.km)), { unit: 'km' }),
    ]), group(t('sheet.component.lifespan'), [
      field(t('field.distance'), numberInput('lifespanKm', c.lifespanKm, '–'), { unit: 'km' }),
      field(t('field.time'), numberInput('lifespanDays', c.lifespanDays, '–'), { unit: t('unit.days') }),
    ], t('sheet.component.lifespanHint')),
      group('', [
        button(t('sheet.component.replaceToday'), { 'data-replace': true }),
        button(t('sheet.component.delete'), { 'data-delete': true }, 'danger'),
      ], (c.history ?? []).length ? t('sheet.component.history', { count: c.history.length, date: dateText(c.installedAt) }) : '', 'form-actions')],
    onMount(form) {
      $('[data-replace]', form).addEventListener('click', () => {
        replaceComponent(c, { brand: form.elements.brand.value.trim(), model: form.elements.model.value.trim() });
        save(); sheet.close(); render();
      });
      $('[data-delete]', form).addEventListener('click', () => {
        if (!confirm(t('sheet.component.confirmDelete', { name: componentName(c) }))) return;
        bike.components = bike.components.filter(x => x.id !== c.id);
        save(); sheet.close(); render();
      });
    },
    onSave(form) {
      const e = form.elements;
      c.brand = e.brand.value.trim();
      c.model = e.model.value.trim();
      const [y, m, d] = e.installed.value.split('-').map(Number);
      if (y) c.installedAt = new Date(y, m - 1, d).toISOString();
      c.km = parseNumber(e.km.value) ?? c.km;
      c.lifespanKm = parseNumber(e.lifespanKm.value);
      c.lifespanDays = parseNumber(e.lifespanDays.value);
    },
  });
}

// Log run
function runSheet(shoe) {
  const now = new Date();
  openSheet({
    title: t('sheet.run.title'),
    body: group('', [
      field(t('field.distance'), numberInput('km', '', '0', 'big'), { wide: true, unit: 'km' }),
      field(t('field.time'), numberInput('minutes', '', t('common.optional')), { unit: 'min' }),
      field(t('field.endedAt'), html`<input type="datetime-local" name="end" value="${toDateTimeInput(now)}" max="${toDateTimeInput(now)}">`),
    ], html`<span data-preview>${t('sheet.run.previewDefault')}</span>`),
    onMount(form) {
      const preview = () => {
        const distance = parseNumber(form.elements.km.value);
        const end = new Date(form.elements.end.value);
        const out = $('[data-preview]', form);
        if (!distance || isNaN(end)) { out.textContent = t('sheet.run.previewDefault'); return; }
        const weight = state.settings.weightKg;
        const c = compression(shoe, weight, end) + load(distance, weight, shoe.sizeEU);
        const ready = new Date(end.getTime() + timeUntilReady(c, shoe.recoveryHours));
        out.textContent = ready > new Date()
          ? t('sheet.run.previewReady', { shoe: shoe.name, time: weekdayTime(ready) })
          : t('sheet.run.previewRecovered', { shoe: shoe.name });
      };
      form.addEventListener('input', preview);
    },
    onSave(form) {
      const e = form.elements;
      const distance = parseNumber(e.km.value);
      if (!distance || distance <= 0) { e.km.focus(); return false; }
      const minutes = parseNumber(e.minutes.value);
      const end = isNaN(new Date(e.end.value)) ? new Date() : new Date(e.end.value);
      const start = new Date(end.getTime() - (minutes ?? distance * 6) * 60000);
      shoe.runs.push({ id: uid(), date: start.toISOString(), km: distance, minutes, title: null, source: null });
    },
  });
}

// New or edit shoe
function shoeSheet(shoe) {
  const isNew = !shoe;
  const s = shoe ?? newShoe({});
  const runs = [...s.runs].sort((a, b) => b.date.localeCompare(a.date));
  openSheet({
    title: isNew ? t('nav.newShoe') : s.name,
    body: [group(t('sheet.shoe.group'), [
      field(t('field.name'), textInput('name', isNew ? '' : s.name, t('sheet.shoe.namePlaceholder'))),
      field(t('field.brand'), textInput('brand', s.brand)),
      field(t('field.model'), textInput('model', s.model)),
      field(t('field.size'), numberInput('size', String(s.sizeEU).replace('.', ','), '42')),
    ]), group(t('sheet.shoe.foamGroup'), [
      field(t('field.foam'), select('foam', labels('foam', Object.keys(FOAMS)), s.foam)),
      field(t('field.recoveryTime'), numberInput('hours', s.recoveryHours), { unit: 'h' }),
      field(t('field.lifespan'), numberInput('lifespan', s.lifespanKm), { unit: 'km' }),
      field(t('field.startKm'), numberInput('startKm', s.startKm), { unit: 'km' }),
    ], t('sheet.shoe.foamHint')),
      group(t('field.picture'), [
        filePicker(s.image),
        field(t('field.background'), select('background', bgOptions(), s.background), { wide: true }),
        toggle(t('sheet.shoe.flipped'), 'flipped', s.flipped),
        isNew ? '' : toggle(t('sheet.shoe.retired'), 'retired', s.retired),
      ]),
      runs.length ? group(t('sheet.shoe.runs'), runs.map(r => html`<div class="list-item"><span>${dateText(r.date)} · ${km1(r.km)}</span>
          ${button(t('common.remove'), { 'data-delete-run': r.id }, 'small danger')}</div>`), '', 'form-list') : '',
      isNew ? '' : group('', [button(t('sheet.shoe.delete'), { 'data-delete': true }, 'danger')], '', 'form-actions')],
    onMount(form) {
      form.elements.foam.addEventListener('change', () => {
        const foam = FOAMS[form.elements.foam.value];
        form.elements.hours.value = foam.hours;
        form.elements.lifespan.value = foam.km;
      });
      $$('[data-delete-run]', form).forEach(btn => btn.addEventListener('click', () => {
        s.runs = s.runs.filter(r => r.id !== btn.dataset.deleteRun);
        btn.closest('.list-item').remove();
        save(); render();
      }));
      $('[data-delete]', form)?.addEventListener('click', () => {
        if (!confirm(t('sheet.shoe.confirmDelete', { name: s.name }))) return;
        forgetImage(s.image);
        state.shoes = state.shoes.filter(x => x.id !== s.id);
        save(); sheet.close(); render();
      });
    },
    async onSave(form) {
      const e = form.elements;
      if (!(await applyImage(form, s))) return false;
      s.name = e.name.value.trim() || e.model.value.trim() || t('shoe.defaultName');
      s.brand = e.brand.value.trim();
      s.model = e.model.value.trim();
      s.sizeEU = parseNumber(e.size.value) ?? 42;
      s.foam = e.foam.value;
      s.recoveryHours = parseNumber(e.hours.value) ?? FOAMS[s.foam].hours;
      s.lifespanKm = parseNumber(e.lifespan.value) ?? FOAMS[s.foam].km;
      s.startKm = parseNumber(e.startKm.value) ?? 0;
      s.background = e.background.value;
      s.flipped = e.flipped.checked;
      if (e.retired) s.retired = e.retired.checked;
      if (isNew) { state.shoes.push(s); state.selected.shoes = s.id; }
    },
  });
}

// Settings
function settingsSheet() {
  const a = state.settings.appearance;
  openSheet({
    title: t('nav.settings'),
    cancelLabel: '',
    saveLabel: t('common.done'),
    body: [
      group('', [field(t('settings.language'), select('language', { system: t('settings.language.system'), ...languageNames() }, state.settings.language), { wide: true })],
        t('settings.language.hint')),
      group(t('settings.appearance'), [html`<div class="chips wide" role="group" aria-label="${t('settings.appearance')}">
        ${['system', 'light', 'dark'].map(k =>
          html`<button type="button" class="chip" data-appearance="${k}" aria-pressed="${String(k === a)}">${t(`settings.appearance.${k}`)}</button>`)}</div>`],
      t('settings.appearance.hint')),
      group(t('settings.running'), [field(t('field.weight'), numberInput('weight', state.settings.weightKg), { unit: 'kg' })],
        t('settings.running.hint')),
      group(t('settings.data'), [
        button(t('empty.bikes.samples'), { 'data-samples': 'bikes' }),
        button(t('empty.shoes.samples'), { 'data-samples': 'shoes' }),
        button(t('settings.export'), { 'data-export': true }),
        html`<label class="btn">${t('settings.import')}<input id="import-file" type="file" accept="application/json" class="visually-hidden"></label>`,
        button(t('settings.reset'), { 'data-reset': true }, 'danger'),
      ], t(account.user ? 'settings.data.hintAccount' : 'settings.data.hintLocal'), 'form-actions'),
      accountGroup(),
      group(t('settings.sync'), [html`<div class="readonly wide"><span>${t('settings.sync.services')}</span><span class="badge">${t('settings.sync.soon')}</span></div>`],
        t('settings.sync.hint')),
    ],
    onMount(form) {
      $('[data-login]', form)?.addEventListener('click', () => { sheet.close(); showLogin(); });
      $('[data-logout]', form)?.addEventListener('click', async () => {
        await logOut();
        sheet.close(); applyTheme(); render(); showLogin();
      });
      $('select[name="language"]', form).addEventListener('change', e => {
        applyWeight(form); // keep a weight that was typed but not saved yet
        state.settings.language = e.target.value;
        save(); render(); settingsSheet(); // rebuilds this sheet in the new language
      });
      $$('[data-appearance]', form).forEach(btn => btn.addEventListener('click', () => {
        state.settings.appearance = btn.dataset.appearance;
        $$('[data-appearance]', form).forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
        save(); applyTheme(); renderBackground();
      }));
      $$('[data-samples]', form).forEach(btn => btn.addEventListener('click', () => {
        const added = insertSamples(btn.dataset.samples);
        btn.textContent = added ? t('settings.samples.added', { count: added }) : t('settings.samples.exists');
        render();
      }));
      $('[data-export]', form).addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(exportJSON());
        a.download = `garage-${toDateInput(new Date())}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
      });
      $('#import-file', form).addEventListener('change', async e => {
        const file = e.target.files[0];
        if (!file) return;
        try { importJSON(await file.text()); sheet.close(); applyTheme(); render(); }
        catch (error) { alert(error.message); }
      });
      $('[data-reset]', form).addEventListener('click', () => {
        if (!confirm(t('settings.reset.confirm'))) return;
        resetAll(); save(); sheet.close(); render();
      });
    },
    onSave: applyWeight,
  });
}

/** Stores the weight from the settings form, if it is a sensible number. */
function applyWeight(form) {
  const weight = parseNumber(form.elements.weight.value);
  if (weight && weight >= 30 && weight <= 200) state.settings.weightKg = weight;
}

function accountGroup() {
  if (!cloudEnabled) return '';
  if (account.user) {
    return group(t('settings.account'), [
      html`<div class="readonly wide"><span class="input-label">${t('common.signedInAs')}</span><span class="email">${account.user.email}</span></div>`,
      button(t('common.signOut'), { 'data-logout': true }, 'danger'),
    ], t('settings.account.hintSignedIn'), 'form-actions');
  }
  return group(t('settings.account'), [button(t('common.signIn'), { 'data-login': true })],
    t('settings.account.hintSignedOut'), 'form-actions');
}

// MARK: - Account button

/** Shows who is signed in at the top left, with a dot for sync status. */
function renderAccount() {
  const box = $('#account');
  box.hidden = !cloudEnabled;
  if (!cloudEnabled) return;
  if (!account.user) {
    box.innerHTML = html`<button class="login-pill" data-account-login aria-label="${t('common.signIn')}">${ICON.person}<span>${t('common.signIn')}</span></button>`;
    $('[data-account-login]', box).addEventListener('click', showLogin);
    return;
  }
  const email = account.user.email ?? '';
  box.innerHTML = html`
    <button class="avatar" aria-haspopup="true" aria-expanded="false" aria-controls="account-menu">
      <span aria-hidden="true">${(email[0] ?? '?').toUpperCase()}</span><span class="status-dot" aria-hidden="true"></span>
      <span class="visually-hidden">${t('account.label', { email })}</span>
    </button>
    <div class="account-menu" id="account-menu" hidden>
      <p class="eyebrow">${t('common.signedInAs')}</p>
      <p class="account-email">${email}</p>
      <p class="account-status" role="status"></p>
      <div class="account-actions">
        <button class="btn small" data-menu-settings>${t('nav.settings')}</button>
        <button class="btn small danger" data-menu-logout>${t('common.signOut')}</button>
      </div>
    </div>`;
  const button = $('.avatar', box), menu = $('.account-menu', box);
  const setOpen = open => { menu.hidden = !open; button.setAttribute('aria-expanded', String(open)); };
  button.addEventListener('click', e => { e.stopPropagation(); setOpen(menu.hidden); });
  menu.addEventListener('click', e => e.stopPropagation());
  $('[data-menu-settings]', box).addEventListener('click', () => { setOpen(false); settingsSheet(); });
  $('[data-menu-logout]', box).addEventListener('click', async () => {
    setOpen(false);
    await logOut();
    applyTheme(); render(); showLogin();
  });
  renderAccountStatus();
}

function renderAccountStatus() {
  const box = $('#account');
  const avatar = $('.avatar', box);
  if (!avatar) return;
  const state = account.error ? 'error' : account.syncing ? 'syncing' : 'saved';
  avatar.dataset.sync = state;
  avatar.title = `${account.user?.email ?? ''} · ${account.error ?? t(account.syncing ? 'account.saving' : 'account.saved')}`;
  const status = $('.account-status', box);
  if (status) status.textContent = account.error ?? t(account.syncing ? 'account.saving' : 'account.savedInAccount');
}

// Close the account menu on a click outside or Escape.
document.addEventListener('click', () => { const m = $('#account-menu'); if (m && !m.hidden) { m.hidden = true; $('.avatar')?.setAttribute('aria-expanded', 'false'); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = $('#account-menu'); if (m) m.hidden = true; } });

// MARK: - Sign-in

/** Sign-in: a link is sent to the email, so no password is needed. */
function showLogin() {
  $('#login')?.remove();
  const view = document.createElement('section');
  view.id = 'login';
  view.className = 'login';
  view.setAttribute('aria-labelledby', 'login-title');
  view.innerHTML = html`<form class="login-card" novalidate>
      <div class="breathing">${ICON.bike}</div>
      <p class="eyebrow">${t('app.name')}</p>
      <h2 id="login-title">${t('common.signIn')}</h2>
      <p class="login-text">${t('login.text')}</p>
      <label class="login-field"><span>${t('login.email')}</span>
        <input type="email" name="email" autocomplete="email" inputmode="email" required placeholder="${t('login.emailPlaceholder')}"></label>
      <button class="pill primary login-button" type="submit">${t('login.send')}</button>
      <p class="login-status" role="status" aria-live="polite"></p>
      <button class="link-button" type="button" data-skip>${t('login.skip')}</button>
    </form>`;
  document.body.append(view);
  const form = $('form', view);
  const status = $('.login-status', view);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.elements.email) return; // step two (the code) is handled by form.onsubmit
    const email = form.elements.email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { status.textContent = t('login.invalidEmail'); form.elements.email.focus(); return; }
    const button = $('.login-button', view);
    button.disabled = true; button.textContent = t('login.sending');
    try {
      await sendLoginLink(email);
      form.innerHTML = html`<div class="breathing">${ICON.check}</div>
        <p class="eyebrow">${t('login.checkMail')}</p><h2 id="login-title">${t('login.enterCode')}</h2>
        <p class="login-text">${th('login.sentTo', { email: html`<strong>${email}</strong>` })}</p>
        <label class="login-field"><span>${t('login.code')}</span>
          <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></label>
        <button class="pill primary login-button" type="submit">${t('common.signIn')}</button>
        <p class="login-status" role="status" aria-live="polite"></p>
        <button class="link-button" type="button" data-back>${t('login.useOtherAddress')}</button>`;
      $('[data-back]', form).addEventListener('click', showLogin);
      form.elements.code.focus();
      form.onsubmit = async ev => {
        ev.preventDefault();
        const code = form.elements.code.value.replace(/\s/g, '');
        const out = $('.login-status', form);
        if (!/^\d{6,10}$/.test(code)) { out.textContent = t('login.invalidCodeFormat'); return; }
        const submit = $('.login-button', form);
        submit.disabled = true; submit.textContent = t('login.signingIn');
        try {
          const user = await verifyCode(email, code);
          await useAccount(user);
          view.remove(); applyTheme(); render();
        } catch (error) {
          out.textContent = /expired|invalid/i.test(error.message)
            ? t('login.codeExpired')
            : t('login.codeFailed', { message: error.message });
          submit.disabled = false; submit.textContent = t('common.signIn');
        }
      };
    } catch (error) {
      status.textContent = /rate|seconds/i.test(error.message)
        ? t('login.rateLimited')
        : t('login.sendFailed', { message: error.message });
      button.disabled = false; button.textContent = t('login.send');
    }
  });
  $('[data-skip]', view).addEventListener('click', () => { skipLogin(); view.remove(); render(); });
  form.elements.email.focus();
}

// MARK: - Buttons

$('#mode-button').addEventListener('click', () => {
  const pager = $('#pager');
  const swap = () => { state.mode = state.mode === 'bikes' ? 'shoes' : 'bikes'; save(); render(); };
  if (reduceMotion.matches) return swap();
  // Fades between the modes, just like the swipes.
  pager.style.transition = 'opacity 0.25s'; pager.style.opacity = 0;
  setTimeout(() => { swap(); requestAnimationFrame(() => { pager.style.opacity = 1; }); }, 250);
});
$('#add-button').addEventListener('click', () => state.mode === 'bikes' ? bikeSheet() : shoeSheet());
$('#settings-button').addEventListener('click', settingsSheet);

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || sheet.contains(el)) return;
  const item = find(el.dataset.bike ?? el.dataset.id);
  switch (el.dataset.action) {
    case 'tab': goTo(Number(el.dataset.index)); break;
    case 'add': state.mode === 'bikes' ? bikeSheet() : shoeSheet(); break;
    case 'samples': insertSamples(state.mode); render(); break;
    case 'ride': rideSheet(item); break;
    case 'run': runSheet(item); break;
    case 'edit': state.mode === 'bikes' ? bikeSheet(item) : shoeSheet(item); break;
    case 'component': componentSheet(item, item.components.find(c => c.id === el.dataset.id)); break;
    case 'toggle-whole': toggleWhole(item, el); break;
  }
});

/** Zooms smoothly from the front part to the whole bike and shows all components. */
function toggleWhole(bike, button) {
  const whole = !ui.whole.has(bike.id);
  whole ? ui.whole.add(bike.id) : ui.whole.delete(bike.id);
  const page = button.closest('.page');
  const hero = $('.hero', page);
  hero?.classList.toggle('whole', whole);
  hero?.classList.toggle('partial', !whole);
  const img = hero && $('img', hero);
  if (img) layoutHero(img);
  // Only swap the component list and the buttons, so the zoom can finish gliding.
  const temp = document.createElement('div');
  temp.innerHTML = bikePage(bike);
  $('.comps', page).replaceWith($('.comps', temp));
  $('.actions', page).replaceWith($('.actions', temp));
  if (whole && !wide.matches) $('.page-inner', page).scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
}

wide.addEventListener('change', () => render());

// MARK: - Start

// Sync status is shown as a small ring around the gear.
onSyncChange(renderAccountStatus);

// Save immediately when the tab is hidden, and fetch changes from other devices when it is shown again.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') return flush();
  try { if (await refreshFromAccount() && !sheet.open) render(); } catch { /* offline: keep the local data */ }
});

applyTheme();
if (!cloudEnabled) {
  render();
} else {
  try {
    const user = await currentUser();
    if (user) {
      await useAccount(user);
      applyTheme();
      render();
    } else {
      render();
      if (!skippedLogin()) showLogin();
    }
  } catch (error) {
    // Offline or if Supabase doesn't respond: show what is saved in the browser.
    console.error(error);
    render();
  }
}
