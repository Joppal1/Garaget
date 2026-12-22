// The sign-in view: an email link or code, no password.
import { sendLoginLink, skipLogin, useAccount, verifyCode } from '../core/index.js';
import { t } from '../i18n/index.js';
import { render } from './context.js';
import { $ } from './dom.js';
import { html } from './html.js';
import { ICON } from './icons.js';
import { applyTheme } from './theme.js';
import { th } from './translate.js';

// MARK: - Sign-in

/** Sign-in: a link is sent to the email, so no password is needed. */
export function showLogin() {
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
