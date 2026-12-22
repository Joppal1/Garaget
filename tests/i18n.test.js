import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { html } from '../src/ui/html.js';
import { th } from '../src/ui/translate.js';
import {
  FALLBACK_LOCALE, availableLocales, builtInName, defineLocale, detectLocale, fill, getCatalog, getLocale, labels,
  languageNames, removeLocale, resolveLocale, setLocale, t,
} from '../src/i18n/index.js';

const placeholders = text => [...String(text).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
const messages = value => (typeof value === 'string' ? [value] : Object.values(value));

describe('t()', () => {
  beforeEach(() => setLocale('en'));
  afterEach(() => {
    setLocale('en');
    if (availableLocales().includes('xx')) removeLocale('xx');
  });

  it('returns the message for a key', () => {
    expect(t('common.save')).toBe('Save');
    setLocale('sv');
    expect(t('common.save')).toBe('Spara');
  });

  it('fills in placeholders, and leaves unknown ones visible', () => {
    expect(t('shoe.readyIn', { duration: '2 h' })).toBe('Ready in 2 h');
    expect(t('shoe.readyIn')).toBe('Ready in {duration}');
  });

  it('keeps special characters in values as they are (escaping is done by html``)', () => {
    expect(t('sheet.bike.confirmDelete', { name: '<b>"x"</b> & $1' })).toContain('<b>"x"</b> & $1');
  });

  it('chooses the plural form from count', () => {
    expect(t('sheet.component.history', { count: 1, date: 'D' })).toBe('Replaced 1 time, most recently D.');
    expect(t('sheet.component.history', { count: 3, date: 'D' })).toBe('Replaced 3 times, most recently D.');
    setLocale('sv');
    expect(t('sheet.component.history', { count: 1, date: 'D' })).toBe('Bytt 1 gång, senast D.');
    expect(t('sheet.component.history', { count: 2, date: 'D' })).toBe('Bytt 2 gånger, senast D.');
  });

  it('uses the other form for zero, and when count is missing', () => {
    expect(t('component.usage.days', { count: 0 })).toBe('0 days');
    expect(t('component.usage.days')).toBe('{count} days');
  });

  it('falls back to English for a key a language does not have', () => {
    defineLocale('xx', { 'common.save': 'XX save' });
    setLocale('xx');
    expect(t('common.save')).toBe('XX save');
    expect(t('common.cancel')).toBe('Cancel');
  });

  it('uses the plural rules of the fallback language when falling back', () => {
    defineLocale('xx', {});
    setLocale('xx');
    expect(t('component.usage.days', { count: 1 })).toBe('1 day');
  });

  it('returns the key itself for an unknown key', () => {
    expect(t('does.not.exist')).toBe('does.not.exist');
  });

  it('does not treat inherited object properties as keys', () => {
    expect(t('constructor')).toBe('constructor');
    expect(t('__proto__')).toBe('__proto__');
  });

  it('can remove a language that was added, but not English', () => {
    defineLocale('xx', {});
    removeLocale('xx');
    expect(availableLocales()).not.toContain('xx');
    expect(() => removeLocale('en')).toThrow();
  });

  it('refuses an unknown locale', () => {
    expect(() => setLocale('zz')).toThrow();
    expect(getLocale()).toBe('en');
  });

  it('builds option lists', () => {
    expect(labels('brakes', ['disc', 'rim'])).toEqual({ disc: 'Disc brakes', rim: 'Rim brakes' });
  });
});

describe('builtInName()', () => {
  afterEach(() => setLocale('en'));

  it('shows a stored built-in name in the current language, whatever language it was stored in', () => {
    setLocale('en');
    expect(builtInName('category.chain', 'Kedja')).toBe('Chain');
    expect(builtInName('category.chain', 'Chain')).toBe('Chain');
    setLocale('sv');
    expect(builtInName('category.chain', 'Chain')).toBe('Kedja');
  });

  it('keeps a custom name', () => {
    setLocale('en');
    expect(builtInName('category.chain', 'My special chain')).toBe('My special chain');
  });

  it('uses the built-in name when nothing is stored', () => {
    setLocale('en');
    expect(builtInName('category.chain', '')).toBe('Chain');
    expect(builtInName('category.chain', undefined)).toBe('Chain');
  });
});

describe('choosing a language', () => {
  it('ships English, Swedish, French, Spanish and German', () => {
    expect(availableLocales().sort()).toEqual(['de', 'en', 'es', 'fr', 'sv']);
  });

  it.each([
    [['fr-CA', 'en-US'], 'fr'],
    [['de-AT'], 'de'],
    [['ES'], 'es'],
    [['zh-CN', 'sv-SE', 'en'], 'sv'], // skips languages it does not have
    [['zh-CN', 'ja'], 'en'],
    [[], 'en'],
    [undefined, 'en'],
    [['', null, 7], 'en'],
  ])('detects %j as %s', (preferred, expected) => {
    expect(detectLocale(preferred)).toBe(expected);
  });

  it('uses a chosen language over the browser language', () => {
    expect(resolveLocale('sv', ['de'])).toBe('sv');
    expect(resolveLocale('system', ['de'])).toBe('de');
  });

  it('ignores a saved language it does not know', () => {
    expect(resolveLocale('klingon', ['fr'])).toBe('fr');
    expect(resolveLocale(undefined, ['fr'])).toBe('fr');
    expect(resolveLocale('constructor', ['fr'])).toBe('fr');
    expect(resolveLocale(7, [])).toBe('en');
  });

  it('names every language in itself', () => {
    expect(languageNames()).toEqual({ en: 'English', sv: 'Svenska', fr: 'Français', es: 'Español', de: 'Deutsch' });
  });
});

describe('fill()', () => {
  it('replaces every occurrence and handles repeated names', () => {
    expect(fill('{a} and {a} and {b}', { a: 1, b: 'x' })).toBe('1 and 1 and x');
  });

  it('does not interpret $ patterns in values', () => {
    expect(fill('Value: {v}', { v: "$& $1 $'" })).toBe("Value: $& $1 $'");
  });
});

describe('th()', () => {
  beforeEach(() => setLocale('en'));
  afterEach(() => {
    setLocale('en');
    if (availableLocales().includes('xx')) removeLocale('xx');
  });

  it('inserts html`` values as markup and escapes everything else', () => {
    const evil = '<img src=x onerror=alert(1)>';
    expect(String(th('login.sentTo', { email: html`<strong>${evil}</strong>` }))).toBe(
      'We have sent an email to <strong>&lt;img src=x onerror=alert(1)&gt;</strong>. Enter the code from the email, or tap the link in the same browser.',
    );
    expect(String(th('login.sentTo', { email: evil }))).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('escapes the message text itself', () => {
    defineLocale('xx', { 'test.key': 'a < b & {v}' });
    setLocale('xx');
    expect(String(th('test.key', { v: '"q"' }))).toBe('a &lt; b &amp; &quot;q&quot;');
  });

  it('leaves a placeholder without a value visible', () => {
    expect(String(th('login.sentTo', {}))).toContain('{email}');
  });
});

describe('catalogs', () => {
  const english = getCatalog(FALLBACK_LOCALE);
  const others = availableLocales().filter(code => code !== FALLBACK_LOCALE);

  it('English defines at least one message, and plural objects have an "other" form', () => {
    expect(Object.keys(english).length).toBeGreaterThan(100);
    for (const [key, value] of Object.entries(english)) {
      if (typeof value !== 'string') expect(value, key).toHaveProperty('other');
    }
  });

  it.each(others)('%s has exactly the same keys as English', code => {
    const catalog = getCatalog(code);
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(english).sort());
  });

  it.each(others)('%s uses the same placeholders as English for every message', code => {
    const catalog = getCatalog(code);
    for (const [key, base] of Object.entries(english)) {
      const wanted = [...new Set(messages(base).flatMap(placeholders))];
      for (const text of messages(catalog[key])) {
        const got = placeholders(text);
        // A plural form may leave out `count` (for example "one" can say "a day"), but nothing else.
        expect(got.filter(name => name !== 'count').every(name => wanted.includes(name)), `${code}:${key}`).toBe(true);
      }
    }
  });

  it.each(availableLocales())('%s has only text and plural forms, no markup and no empty messages', code => {
    for (const [key, value] of Object.entries(getCatalog(code))) {
      for (const text of messages(value)) {
        expect(typeof text, `${code}:${key}`).toBe('string');
        expect(text.trim(), `${code}:${key}`).not.toBe('');
        expect(text, `${code}:${key}`).not.toMatch(/<[a-z/]/i);
      }
    }
  });

  it.each(others)('%s is really translated, not copied from English', code => {
    const catalog = getCatalog(code);
    const same = Object.keys(english).filter(key => JSON.stringify(catalog[key]) === JSON.stringify(english[key]));
    // Names and units that are the same in several languages (EVA, MTB, "EU {size}", ...) are fine.
    expect(same.length / Object.keys(english).length, same.join(', ')).toBeLessThan(0.15);
  });

  it.each(others)('%s plural messages only use forms that language has', code => {
    const rules = new Intl.PluralRules(code);
    const allowed = new Set([...rules.resolvedOptions().pluralCategories, 'other']);
    for (const [key, value] of Object.entries(getCatalog(code))) {
      if (typeof value === 'string') continue;
      expect(Object.keys(value).every(form => allowed.has(form)), `${code}:${key}`).toBe(true);
      expect(value, `${code}:${key}`).toHaveProperty('other');
    }
  });
});

describe('keys used in the source', () => {
  const root = resolve(process.cwd(), 'src');
  const catalogFiles = new Set(availableLocales().map(code => join(root, 'i18n', `${code}.js`)));
  const files = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith('.js') && !catalogFiles.has(path)) files.push(path); // the catalogs only define keys
    }
  })(root);
  const source = files.map(file => readFileSync(file, 'utf8')).join('\n');

  const english = getCatalog(FALLBACK_LOCALE);
  const namespaces = new Set(Object.keys(english).map(key => key.split('.')[0]));

  // Any string that looks like a message key ("namespace.name") and any template prefix
  // (`category.${id}`) counts as a use. This also covers keys chosen with a ternary.
  const literals = [...new Set([...source.matchAll(/['"`]([a-z]\w*(?:\.\w+)+)['"`]/g)].map(m => m[1]))].filter(key =>
    namespaces.has(key.split('.')[0]),
  );
  // labels('prefix', keys) builds `prefix.key` for each key.
  const prefixes = [
    ...[...source.matchAll(/`([\w.]+\.)\$\{/g)].map(m => m[1]),
    ...[...source.matchAll(/\blabels\(\s*['"]([\w.]+)['"]/g)].map(m => m[1] + '.'),
  ];

  it('every key used in the source exists in English', () => {
    expect(literals.length).toBeGreaterThan(50);
    expect(literals.filter(key => !Object.hasOwn(english, key))).toEqual([]);
  });

  it('every English key is used somewhere', () => {
    const unused = Object.keys(english).filter(
      key => !literals.includes(key) && !prefixes.some(prefix => key.startsWith(prefix)),
    );
    expect(unused).toEqual([]);
  });
});
