// Small pieces shared by the bike and shoe pages.
import { wearLevel } from '../model.js';
import { olderActivities } from '../core/index.js';
import { dateText, km1 } from '../i18n/format.js';
import { join } from './dom.js';
import { html } from './html.js';
import { ICON } from './icons.js';

export function stat(icon, label, value, color = 'var(--sand)') {
  return html`<div class="stat"><div class="stat-icon" style="color:${color}">${ICON[icon]}</div>
    <div style="min-width:0"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div></div>`;
}

export function wearBar(w) {
  const level = wearLevel(w);
  const pct = w == null ? 0 : Math.min(Math.max(w, 0), 1) * 100;
  return html`<div class="wear-bar"><div style="width:${pct}%;background:${level.color};opacity:${w == null ? 0 : 1}"></div></div>`;
}

// The wording is decided by Strava's brand guidelines, so it is not translated.
export const viewOnStrava = (id, cls = 'strava-link wide') =>
  html`<a class="${cls}" href="https://www.strava.com/activities/${id}" target="_blank" rel="noopener">View on Strava</a>`;

/**
 * The card with the latest rides or runs. It is always there: without any to list it says when the last one was.
 * `details(entry)` gives extra texts for a row, and `action` makes the saved ones clickable.
 */
export function recentCard(item, { entries, title, count, empty, lastText, details, action = null }) {
  const list = [...entries, ...olderActivities(item)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, count);
  const row = r => {
    const text = join([r.title ? dateText(r.date) : null, ...details(r)]);
    const content = html`<div class="row-head">
          <span><span class="row-title">${r.title ?? dateText(r.date)}</span><br>
          <span class="row-sub">${text}${r.older ? html`${text ? ' · ' : ''}${viewOnStrava(r.externalId, 'row-link')}` : ''}</span></span>
          <span style="font-family:var(--serif);font-size:18px;white-space:nowrap">${km1(r.km)}</span></div>`;
    return action && !r.older
      ? html`<button class="list-row" data-action="${action}" data-bike="${item.id}" data-id="${r.id}">${content}</button>`
      : html`<div class="list-row" style="cursor:default">${content}</div>`;
  };
  return html`<div class="card rides"><p class="eyebrow">${title}</p>${list.length
    ? html`<div class="list">${list.map(row)}</div>`
    : html`<p class="row-sub recent-empty">${item.synced?.last ? lastText(dateText(item.synced.last)) : empty}</p>`}</div>`;
}
