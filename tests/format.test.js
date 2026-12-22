import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { availableLocales, setLocale } from '../src/i18n/index.js';
import {
  dateText, daysAgo, decimalText, duration, km, km1, kmNumber, looseNumber, number, parseNumber, weekdayTime,
} from '../src/i18n/format.js';

// Number formats use non-breaking spaces. Compare with a plain space.
const plain = text => text.replace(/[\u00a0\u202f]/g, ' ');

afterEach(() => setLocale('en'));

describe('numbers and distances per language', () => {
  it.each([
    ['en', '1,235 km', '12.3 km', '1,234,567', '43.5', '1234.5'],
    ['sv', '1 235 km', '12,3 km', '1 234 567', '43,5', '1234,5'],
    ['fr', '1 235 km', '12,3 km', '1 234 567', '43,5', '1234,5'],
    ['es', '1235 km', '12,3 km', '1.234.567', '43,5', '1234,5'], // Spanish does not group four digits
    ['de', '1.235 km', '12,3 km', '1.234.567', '43,5', '1234,5'],
  ])('%s', (locale, kmText, km1Text, millions, loose, decimal) => {
    setLocale(locale);
    expect(plain(km(1234.6))).toBe(kmText);
    expect(plain(km1(12.34))).toBe(km1Text);
    expect(plain(number(1234567))).toBe(millions);
    expect(looseNumber(43.5)).toBe(loose);
    expect(decimalText(1234.5)).toBe(decimal);
  });

  it('rounds kilometres and keeps one decimal where asked', () => {
    setLocale('en');
    expect(kmNumber(999.5)).toBe('1,000');
    expect(kmNumber(0.4)).toBe('0');
    expect(km1(5)).toBe('5.0 km');
    expect(number(2, 2)).toBe('2.00');
  });

  it('shows whole numbers without a decimal part', () => {
    setLocale('de');
    expect(looseNumber(42)).toBe('42');
    expect(decimalText(70)).toBe('70');
    expect(decimalText(0)).toBe('0');
  });

  it('gives an empty text for something that is not a number', () => {
    for (const value of [null, undefined, '', 'abc', NaN, Infinity]) expect(decimalText(value)).toBe('');
  });

  it('follows the language when it changes', () => {
    setLocale('en');
    const english = km(1234.6);
    setLocale('de');
    expect(km(1234.6)).not.toBe(english);
  });
});

describe('dates per language', () => {
  const date = new Date(2025, 5, 10, 15, 0); // Tuesday 10 June 2025, 15:00 local time

  it.each([
    ['en', '10 Jun 2025', 'Tuesday 15:00'],
    ['sv', '10 juni 2025', 'tisdag 15:00'],
    ['fr', '10 juin 2025', 'mardi 15:00'],
    ['es', '10 jun 2025', 'martes, 15:00'],
    ['de', '10. Juni 2025', 'Dienstag, 15:00'],
  ])('%s', (locale, day, weekday) => {
    setLocale(locale);
    expect(dateText(date.toISOString())).toBe(day);
    expect(weekdayTime(date)).toBe(weekday);
  });
});

describe('durations and "days ago" in every language', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0));
  });
  afterEach(() => vi.useRealTimers());

  it.each(availableLocales())('%s never shows a raw key or a placeholder', locale => {
    setLocale(locale);
    const at = (day, hour) => new Date(2025, 5, day, hour).toISOString();
    const texts = [
      duration(0), duration(30 * 60000), duration(2 * 3600000), duration(90 * 60000),
      daysAgo(null), daysAgo(at(10, 1)), daysAgo(at(9, 23)), daysAgo(at(7, 9)),
    ];
    for (const text of texts) {
      expect(text).not.toMatch(/\{|\}|^[a-z]+\.[a-z]/i);
      expect(text.trim()).not.toBe('');
    }
    expect(new Set(texts).size).toBe(texts.length); // every case reads differently
  });

  it('English wording', () => {
    setLocale('en');
    expect(duration(90 * 60000)).toBe('1 h 30 min');
    expect(duration(0)).toBe('less than a minute');
    expect(daysAgo(new Date(2025, 5, 10, 1).toISOString())).toBe('Today');
    expect(daysAgo(new Date(2025, 5, 9, 23).toISOString())).toBe('Yesterday');
    expect(daysAgo(new Date(2025, 5, 7, 9).toISOString())).toBe('3 d ago');
  });
});

describe('parseNumber', () => {
  it.each([
    ['42', 42],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['  82,5 ', 82.5],
    ['1 234,5', 1234.5],
    ['1\u00a0234,5', 1234.5],
    ['1\u202f234,5', 1234.5],
    ['1.234,5', 1234.5],
    ['1,234.5', 1234.5],
    ['1,234,567', 1234567],
    ['1.234.567', 1234567],
    ['-5', -5],
    ['0', 0],
    ['.5', 0.5],
    [42, 42],
    ['12 km', 12],
  ])('reads %j as %j', (text, expected) => {
    expect(parseNumber(text)).toBe(expected);
  });

  it.each([[''], ['   '], ['abc'], [null], [undefined], ['--'], [NaN], [{}]])('finds no number in %j', value => {
    expect(parseNumber(value)).toBeNull();
  });

  it.each(availableLocales())('reads back what %s shows in an editable field', locale => {
    setLocale(locale);
    for (const value of [0, 1, 42, 43.5, 82.5, 70, 1234.5, 0.25, 15000, 1234567.25]) {
      expect(parseNumber(decimalText(value)), `${locale} ${value}`).toBe(value);
    }
  });
});

describe('looseNumber', () => {
  it('limits the decimals', () => {
    setLocale('en');
    expect(looseNumber(43.456)).toBe('43.5');
    expect(looseNumber(43.456, 2)).toBe('43.46');
  });
});
