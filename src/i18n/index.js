// Translations. English (en.js) is the base: it defines every key and is the fallback for all
// other languages.
//
//   t('shoe.readyIn', { duration: '2 h' })        -> "Ready in 2 h"
//   t('sheet.component.history', { count: 2, date })  -> picks the plural form for count = 2
//
// A message is a string with {placeholders}, or an object of plural forms ({ one, other, ... })
// chosen with Intl.PluralRules from the `count` parameter. Messages contain no markup: to put
// markup around a value, use th() from ../ui/translate.js.
import en from './en.js';
import sv from './sv.js';
import fr from './fr.js';
import es from './es.js';
import de from './de.js';

export const FALLBACK_LOCALE = 'en';

const catalogs = { en, sv, fr, es, de };

let current = FALLBACK_LOCALE;

export const availableLocales = () => Object.keys(catalogs);
export const getLocale = () => current;
export const getCatalog = code => catalogs[code];

export function setLocale(code) {
  if (!Object.hasOwn(catalogs, code)) throw new Error(`Unknown locale: ${code}`);
  current = code;
}

/**
 * The first language in a list of preferred languages (for example navigator.languages, where
 * "fr-CA" counts as "fr") that the app has a catalog for. English if there is none.
 */
export function detectLocale(preferred = []) {
  for (const tag of preferred ?? []) {
    const base = String(tag).toLowerCase().split('-')[0];
    if (Object.hasOwn(catalogs, base)) return base;
  }
  return FALLBACK_LOCALE;
}

/** The language to use for a saved setting: 'system' (or anything unknown) follows the browser. */
export function resolveLocale(setting, preferred = globalThis.navigator?.languages) {
  return typeof setting === 'string' && setting !== 'system' && Object.hasOwn(catalogs, setting)
    ? setting
    : detectLocale(preferred);
}

/** The BCP 47 tag that the current language uses for Intl number and date formats, for example "sv-SE". */
export const intlLocale = () => catalogs[current]?.['meta.intlLocale'] ?? current;

/** { code: name } with every language named in itself, for the language list. */
export const languageNames = () =>
  Object.fromEntries(Object.entries(catalogs).map(([code, catalog]) => [code, catalog['meta.languageName'] ?? code]));

/** Adds or replaces a language. Used by tests, and later for languages that load on demand. */
export function defineLocale(code, messages) {
  catalogs[code] = messages;
}

/** Removes a language added with defineLocale. English cannot be removed, it is the fallback. */
export function removeLocale(code) {
  if (code === FALLBACK_LOCALE) throw new Error('The fallback language cannot be removed');
  if (current === code) current = FALLBACK_LOCALE;
  delete catalogs[code];
}

const pluralRules = new Map();
function pluralCategory(locale, count) {
  if (!pluralRules.has(locale)) pluralRules.set(locale, new Intl.PluralRules(locale));
  return pluralRules.get(locale).select(count);
}

function lookup(locale, key) {
  const catalog = catalogs[locale];
  return catalog && Object.hasOwn(catalog, key) ? catalog[key] : undefined;
}

/**
 * The message for a key as a template string, with the plural form already chosen but the
 * placeholders still in place. Falls back to English, and finally to the key itself.
 */
export function template(key, params = {}) {
  let message = lookup(current, key);
  let locale = current;
  if (message === undefined) {
    message = lookup(FALLBACK_LOCALE, key);
    locale = FALLBACK_LOCALE;
  }
  if (message === undefined) return key;
  if (typeof message === 'string') return message;
  const category = pluralCategory(locale, Number(params.count));
  return message[category] ?? message.other ?? key;
}

/** Replaces {placeholders}. A placeholder without a value is left as it is. */
export function fill(text, params = {}) {
  return text.replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(params, name) ? String(params[name]) : match));
}

export const t = (key, params = {}) => fill(template(key, params), params);

/** { key: label } for a list of option keys, for example labels('bikeType', ['road', 'gravel']). */
export const labels = (prefix, keys) => Object.fromEntries(keys.map(key => [key, t(`${prefix}.${key}`)]));

/**
 * The label of a built-in item (for example a component category) for a name that was stored with it.
 * A stored name that is the built-in label in some language is shown in the current language. Any
 * other stored name is a custom name and is kept as it is.
 */
export function builtInName(key, storedName) {
  if (!storedName) return t(key);
  const isBuiltIn = Object.values(catalogs).some(catalog => catalog[key] === storedName);
  return isBuiltIn ? t(key) : storedName;
}
