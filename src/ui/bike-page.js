// The page of one bike: picture, most worn components, figures, actions and recent rides.
import { CATEGORIES } from '../data.js';
import { dateText, km1, kmNumber } from '../i18n/format.js';
import { t } from '../i18n/index.js';
import { bikeStats, componentUsage, sortedByWear, wear, wearLevel } from '../model.js';
import { reduceMotion, ui, wide } from './context.js';
import { $, join } from './dom.js';
import { stat, wearBar } from './components.js';
import { html } from './html.js';
import { ICON } from './icons.js';
import { componentName } from './names.js';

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

export function bikePage(bike) {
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
export function layoutHero(img) {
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

/** Zooms smoothly from the front part to the whole bike and shows all components. */
export function toggleWhole(bike, button) {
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
