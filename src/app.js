// Garage on the web: the same views as the iOS app, built with plain HTML and JavaScript.
import {
  state, save, insertSamples, cloudEnabled, skippedLogin, currentUser, useAccount, refreshFromAccount, flush, onSyncChange,
} from './core/index.js';
import { html } from './ui/html.js';
import { showLogin } from './ui/login.js';
import { applyTheme, onSystemThemeChange } from './ui/theme.js';
import { runSheet, shoeSheet } from './ui/sheets/shoe.js';
import { rideSheet, bikeSheet, componentSheet } from './ui/sheets/bike.js';
import { sheet } from './ui/forms.js';
import { $, $$ } from './ui/dom.js';
import { ICON } from './ui/icons.js';
import { ui, reduceMotion, wide, setRenderer } from './ui/context.js';
import { t, getLocale, setLocale, resolveLocale } from './i18n/index.js';
import { update, goTo, initPager } from './ui/pager.js';
import { renderBackground } from './ui/background.js';
import { items, selectedIndex, find } from './ui/selection.js';
import { settingsSheet } from './ui/sheets/settings.js';
import { renderAccount, renderAccountStatus, initAccountMenu } from './ui/account.js';
import { recoveryHTML, shoePage } from './ui/shoe-page.js';
import { bikePage, layoutHero, toggleWhole } from './ui/bike-page.js';

// MARK: - Appearance

onSystemThemeChange(() => { applyTheme(); renderBackground(); });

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

// MARK: Shoe page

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

wide.addEventListener('change', () => render());

// MARK: - Start

setRenderer(render);
initPager();
initAccountMenu();

// Sync status is shown as a small ring around the gear.
onSyncChange(renderAccountStatus);

// Save immediately when the tab is hidden, and fetch changes from other devices when it is shown again.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') return flush();
  try { if (await refreshFromAccount() && !sheet.open) render(); } catch { /* offline: keep the local data */ }
});

applyTheme();
if (!cloudEnabled()) {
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
