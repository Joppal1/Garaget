// The account button in the top bar: sign-in pill, or avatar with a menu and the sync status.
import { account, cloudEnabled, logOut } from '../core/index.js';
import { t } from '../i18n/index.js';
import { render } from './context.js';
import { $ } from './dom.js';
import { html } from './html.js';
import { ICON } from './icons.js';
import { showLogin } from './login.js';
import { settingsSheet } from './sheets/settings.js';
import { applyTheme } from './theme.js';

// MARK: - Account button

/** Shows who is signed in at the top left, with a dot for sync status. */
export function renderAccount() {
  const box = $('#account');
  box.hidden = !cloudEnabled();
  if (!cloudEnabled()) return;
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

export function renderAccountStatus() {
  const box = $('#account');
  const avatar = $('.avatar', box);
  if (!avatar) return;
  const state = account.error ? 'error' : account.syncing ? 'syncing' : 'saved';
  avatar.dataset.sync = state;
  avatar.title = `${account.user?.email ?? ''} · ${account.error ?? t(account.syncing ? 'account.saving' : 'account.saved')}`;
  const status = $('.account-status', box);
  if (status) status.textContent = account.error ?? t(account.syncing ? 'account.saving' : 'account.savedInAccount');
}

/** Closes the account menu on a click outside it or on Escape. Call once when the app starts. */
export function initAccountMenu() {
  document.addEventListener('click', () => { const m = $('#account-menu'); if (m && !m.hidden) { m.hidden = true; $('.avatar')?.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = $('#account-menu'); if (m) m.hidden = true; } });
}
