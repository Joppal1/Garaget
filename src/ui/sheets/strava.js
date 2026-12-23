// The Strava form: connect, say which gear is which, and pick a bike or shoe for activities that have none.
import {
  account, chooseActivity, chooseGear, disconnectStrava, refreshFromAccount, state, stravaConnected, stravaSignInUrl, stravaState,
  syncStrava, targetForGear,
} from '../../core/index.js';
import { dateText, km1 } from '../../i18n/format.js';
import { t } from '../../i18n/index.js';
import { render } from '../context.js';
import { $, $$, join, toDateInput } from '../dom.js';
import { button, field, group, openSheet, select, sheet } from '../forms.js';
import { html } from '../html.js';
import { showLogin } from '../login.js';
import { targetFrom, targetOptions, targetValue } from '../targets.js';

// The wording is decided by Strava's brand guidelines, so it is not translated.
export const viewOnStrava = id =>
  html`<a class="strava-link wide" href="https://www.strava.com/activities/${id}" target="_blank" rel="noopener">View on Strava</a>`;

const ERRORS = ['cancelled', 'connect_failed', 'missing_scope', 'not_connected', 'rate_limited', 'refused', 'too_many'];
const IGNORE = 'ignore';

/** The kind of activity a Strava gear is for: ids of bikes start with b, and of shoes with g. */
const gearKind = id => (id.startsWith('g') ? 'run' : 'ride');

const errorText = error => t(`strava.error.${ERRORS.includes(error) ? error : 'unavailable'}`);

export function stravaSheet() {
  const { error } = stravaState();
  const status = html`<p class="hint strava-error" role="status">${error ? errorText(error) : ''}</p>`;
  const body = !account.user ? signedOut() : stravaConnected() ? connected() : notConnected();
  openSheet({
    title: 'Strava',
    cancelLabel: '',
    saveLabel: t('common.done'),
    body: [status, ...body, html`<p class="hint">Powered by Strava</p>`],
    onMount: mount,
  });
}

const signedOut = () => [group('', [button(t('common.signIn'), { 'data-login': true })], t('strava.signInFirst'), 'form-actions')];

const notConnected = () => {
  const today = toDateInput(new Date());
  return [
    group('', [field(t('strava.from'), html`<input type="date" name="from" value="${today}" max="${today}">`, { wide: true })],
      join([t('strava.intro'), t('strava.fromHint')], ' ')),
    group('', [button(t('strava.connect'), { 'data-connect': true }, 'primary')], '', 'form-actions'),
  ];
};

function connected() {
  const { gear, pending, busy } = stravaState();
  const waiting = pending.length ? group(t('strava.waiting'), pending.map(a => {
      const label = join([a.title, dateText(a.date), km1(a.km)]);
      return [field(label, select(`activity-${a.externalId}`, { '': t('strava.choose'), ...targetOptions(a.kind), [IGNORE]: t('strava.ignore') }, ''), { wide: true }),
        viewOnStrava(a.externalId)];
    }), t('strava.waitingHint')) : '';
  const equipment = group(t('strava.gear'), gear.map(g =>
      field(g.name, select(`gear-${g.id}`, { '': t('strava.noTarget'), ...targetOptions(gearKind(g.id)) }, targetValue(targetForGear(state, g.id))), { wide: true })),
    t(gear.length ? 'strava.gearHint' : 'strava.noGear'));
  // The first time nothing is linked, and linking the gear places most of the waiting activities.
  const linked = gear.some(g => targetForGear(state, g.id));
  return [
    ...(linked ? [waiting, equipment] : [equipment, waiting]),
    group('', [
      button(t(busy ? 'strava.syncing' : 'strava.sync'), { 'data-sync': true, disabled: busy }),
      button(t('strava.disconnect'), { 'data-disconnect': true, disabled: busy }, 'danger'),
    ], t('strava.keepHint'), 'form-actions'),
  ];
}

/** Draws the page and this form again, keeping the scroll position of the form. */
function redraw() {
  const top = $('.sheet-body', sheet)?.scrollTop ?? 0;
  render();
  if (!sheet.open) return; // closed while waiting for an answer
  stravaSheet();
  const body = $('.sheet-body', sheet);
  if (body) body.scrollTop = top;
}

function mount(form) {
  $('[data-login]', form)?.addEventListener('click', () => { sheet.close(); showLogin(); });
  $('[data-connect]', form)?.addEventListener('click', () => {
    const [y, m, d] = form.elements.from.value.split('-').map(Number);
    if (y) location.assign(stravaSignInUrl(new Date(y, m - 1, d)));
  });
  $$('select', form).forEach(el => el.addEventListener('change', () => {
    const [what, id] = el.name.split('-');
    const target = targetFrom(el.value);
    if (what === 'gear') chooseGear(id, target);
    else if (target || el.value === IGNORE) chooseActivity(id, target);
    redraw();
  }));
  const wait = async (el, work) => {
    $$('button, select', form).forEach(x => { x.disabled = true; });
    el.textContent = t('strava.syncing');
    await work();
    redraw();
  };
  $('[data-sync]', form)?.addEventListener('click', e => wait(e.target, async () => {
    await refreshFromAccount().catch(() => {});
    await syncStrava({ force: true });
  }));
  $('[data-disconnect]', form)?.addEventListener('click', e => {
    if (confirm(t('strava.confirmDisconnect'))) wait(e.target, disconnectStrava);
  });
}
