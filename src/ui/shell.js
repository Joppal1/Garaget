// The page shell: drawing the whole page (top bar, tabs, pages, background) from the garage state.
import { state, stravaConnected, stravaState } from '../core/index.js';
import { unreadNews } from '../news.js';
import { getLocale, resolveLocale, setLocale, t } from '../i18n/index.js';
import { setRenderer, ui, wide } from './context.js';
import { $, $$ } from './dom.js';
import { renderAccount } from './account.js';
import { renderBackground } from './background.js';
import { bikePage, layoutHero } from './bike-page.js';
import { html } from './html.js';
import { ICON } from './icons.js';
import { update } from './pager.js';
import { items, selectedIndex } from './selection.js';
import { shoePage } from './shoe-page.js';

/** Uses the language from the settings: a chosen language, or the browser's when set to 'system'. */
function applyLanguage() {
  setLocale(resolveLocale(state.settings.language));
}

/** Text that lives in index.html rather than in a template: the page language and a few labels. */
function applyStaticText() {
  applyLanguage();
  document.documentElement.lang = getLocale();
  document.title = t('app.name');
  $('#tabs').setAttribute('aria-label', t('nav.tabs'));
}

export function render() {
  const list = items();
  const bikes = state.mode === 'bikes';
  applyStaticText();
  $('#title').textContent = t('app.title');
  $('#mode-button').innerHTML = bikes ? ICON.shoe : ICON.bike;
  $('#mode-button').setAttribute('aria-label', t(bikes ? 'nav.showShoes' : 'nav.showBikes'));
  $('#add-button').innerHTML = ICON.plus;
  $('#add-button').setAttribute('aria-label', t(bikes ? 'nav.newBike' : 'nav.newShoe'));
  // News: a dot on the bell, or on the gear on a small screen (style.css shows one of them).
  const unread = unreadNews(state).length > 0;
  const dot = unread ? html`<span class="news-dot" aria-hidden="true"></span>` : '';
  $('#settings-button').innerHTML = html`${ICON.gear}${dot}`;
  $('#settings-button').setAttribute('aria-label', t(unread && !wide.matches ? 'nav.settingsUnread' : 'nav.settings'));
  $('#news-button').innerHTML = html`${ICON.bell}${dot}`;
  $('#news-button').setAttribute('aria-label', t(unread ? 'nav.newsUnread' : 'nav.news'));
  renderAccount();
  const waiting = stravaConnected() ? stravaState().pending.length : 0;
  $('#notice').hidden = !waiting;
  $('#notice').textContent = waiting ? t('strava.notice', { count: waiting }) : '';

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

/** Registers the renderer for the views, and redraws when the window or the layout changes. Call once at start. */
export function initShell() {
  setRenderer(render);
  addEventListener('resize', () => {
    const pager = $('#pager');
    pager.scrollLeft = selectedIndex() * pager.clientWidth;
    $$('.hero img').forEach(layoutHero);
    update();
  });
  wide.addEventListener('change', () => render());
}
