// The settings form, including the account section.
import { account, cloudEnabled, exportJSON, importJSON, insertSamples, logOut, resetAll, save, state, stravaAvailable } from '../../core/index.js';
import { parseNumber } from '../../i18n/format.js';
import { languageNames, t } from '../../i18n/index.js';
import { unreadNews } from '../../news.js';
import { render, wide } from '../context.js';
import { $, $$, toDateInput } from '../dom.js';
import { button, field, group, numberInput, openSheet, select, sheet } from '../forms.js';
import { html } from '../html.js';
import { showLogin } from '../login.js';
import { renderBackground } from '../background.js';
import { applyTheme } from '../theme.js';
import { newsSheet } from './news.js';
import { stravaSheet } from './strava.js';

// Settings
export function settingsSheet() {
  const a = state.settings.appearance;
  openSheet({
    title: t('nav.settings'),
    cancelLabel: '',
    saveLabel: t('common.done'),
    body: [
      // On a wide screen the bell in the top bar opens the news.
      wide.matches ? '' : group('', [button(html`${t('nav.news')}${unreadNews(state).length ? html` <span class="badge">${t('news.new')}</span>` : ''}`, { 'data-news': true })], '', 'form-actions'),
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
      stravaAvailable() ? group(t('settings.sync'), [button(t('strava.open'), { 'data-strava': true })], t('strava.intro'), 'form-actions')
        : group(t('settings.sync'), [html`<div class="readonly wide"><span>${t('settings.sync.services')}</span><span class="badge">${t('settings.sync.soon')}</span></div>`],
        t('settings.sync.hint')),
    ],
    onMount(form) {
      $('[data-news]', form)?.addEventListener('click', () => { applyWeight(form); save(); newsSheet(); });
      $('[data-strava]', form)?.addEventListener('click', () => { applyWeight(form); save(); stravaSheet(); });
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
  if (!cloudEnabled()) return '';
  if (account.user) {
    return group(t('settings.account'), [
      html`<div class="readonly wide"><span class="input-label">${t('common.signedInAs')}</span><span class="email">${account.user.email}</span></div>`,
      button(t('common.signOut'), { 'data-logout': true }, 'danger'),
    ], t('settings.account.hintSignedIn'), 'form-actions');
  }
  return group(t('settings.account'), [button(t('common.signIn'), { 'data-login': true })],
    t('settings.account.hintSignedOut'), 'form-actions');
}
