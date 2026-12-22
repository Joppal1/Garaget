// Small pieces shared by the bike and shoe pages.
import { wearLevel } from '../model.js';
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
