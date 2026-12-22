// Translated text inside html`` templates, for messages that need markup around a value.
//
//   th('login.sentTo', { email: html`<strong>${address}</strong>` })
//
// The message itself is escaped. Placeholder values are escaped too, unless they are html``.
import { fill, template } from '../i18n/index.js';
import { escapeHtml, isSafeHtml, raw } from './html.js';

export function th(key, params = {}) {
  const parts = template(key, params).split(/(\{\w+\})/);
  const out = parts.map(part => {
    const match = /^\{(\w+)\}$/.exec(part);
    if (!match || !Object.hasOwn(params, match[1])) return escapeHtml(part);
    const value = params[match[1]];
    return isSafeHtml(value) ? String(value) : escapeHtml(fill(part, params));
  });
  return raw(out.join(''));
}

