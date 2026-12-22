// The page of one shoe: foam recovery, figures, actions and recent runs.
import { FOAMS } from '../data.js';
import { state } from '../core/index.js';
import { dateText, daysAgo, duration, km, km1, kmNumber, looseNumber, weekdayTime } from '../i18n/format.js';
import { t } from '../i18n/index.js';
import { compression, shoeStats, timeUntilReady, wearLevel } from '../model.js';
import { $$, join } from './dom.js';
import { find } from './selection.js';
import { stat, wearBar } from './components.js';
import { html } from './html.js';
import { ICON } from './icons.js';

export function recoveryHTML(shoe, now = new Date()) {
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

export function shoePage(shoe) {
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
        <p class="subtitle">${join([shoe.model, t('shoe.size', { size: looseNumber(shoe.sizeEU) })])}</p>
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

/** The recovery countdown of each shoe updates every minute. Call once at start. */
export function startRecoveryTimer() {
  setInterval(() => {
    $$('[data-recovery]').forEach(el => {
      const shoe = find(el.dataset.recovery);
      if (shoe) el.innerHTML = recoveryHTML(shoe);
    });
  }, 60000);
}
