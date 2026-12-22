// Numbers, dates, durations and units, formatted for the current language.
// Everything here reads the language when it is called, so it follows the language setting.
import { intlLocale, t } from './index.js';

const DAY = 86400000;

const formatters = new Map();
function numberFormat(options) {
  const key = `${intlLocale()}|${JSON.stringify(options)}`;
  if (!formatters.has(key)) formatters.set(key, new Intl.NumberFormat(intlLocale(), options));
  return formatters.get(key);
}

// MARK: - Numbers

/** A number with the language's digit grouping and decimal separator, for example 1 235 or 1,235. */
export const number = (value, decimals = 0) =>
  numberFormat({ minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);

/** Like number(), but without trailing zeros: 43.5 stays 43.5 (or 43,5) and 42 stays 42. */
export const looseNumber = (value, maxDecimals = 1) => numberFormat({ maximumFractionDigits: maxDecimals }).format(value);

/**
 * A number for an editable field: the language's decimal separator, no digit grouping. Anything that
 * is not a number is returned as an empty string.
 */
export const decimalText = value =>
  typeof value === 'number' && Number.isFinite(value) ? numberFormat({ useGrouping: false, maximumFractionDigits: 6 }).format(value) : '';

/**
 * Reads a number that was typed by a person. Both "," and "." work as the decimal separator, spaces
 * (including non-breaking ones) are ignored. When both appear, the last one is the decimal separator
 * and the other one groups digits: "1.234,5" and "1,234.5" are both 1234.5. Returns null if there is
 * no number.
 */
export function parseNumber(value) {
  let text = String(value ?? '').replace(/[\s\u00a0\u202f]/g, '');
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.';
    const grouping = decimal === ',' ? /\./g : /,/g;
    text = text.replace(grouping, '').replace(decimal, '.');
  } else if ((text.match(/,/g) ?? []).length > 1) {
    text = text.replace(/,/g, ''); // 1,234,567
  } else if ((text.match(/\./g) ?? []).length > 1) {
    text = text.replace(/\./g, ''); // 1.234.567
  } else {
    text = text.replace(',', '.');
  }
  const n = parseFloat(text);
  return Number.isFinite(n) ? n : null;
}

// MARK: - Distances

export const km = value => `${number(Math.round(value))} km`;
export const kmNumber = value => number(Math.round(value));
export const km1 = value => `${number(value, 1)} km`;

// MARK: - Dates and durations

export const dateText = iso => new Date(iso).toLocaleDateString(intlLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
export const weekdayTime = date => date.toLocaleString(intlLocale(), { weekday: 'long', hour: '2-digit', minute: '2-digit' });

/** A length of time in milliseconds as "1 h 30 min". Rounds up to whole minutes. */
export function duration(ms) {
  const minutes = Math.ceil(ms / 60000);
  if (minutes < 1) return t('time.lessThanMinute');
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t('time.minutes', { minutes: rest });
  return rest === 0 ? t('time.hours', { hours }) : t('time.hoursMinutes', { hours, minutes: rest });
}

const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "Today", "Yesterday" or "3 d ago" for an ISO date. A dash when there is no date. */
export function daysAgo(iso) {
  if (!iso) return '–';
  const days = Math.floor((startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY);
  if (days < 1) return t('date.today');
  if (days === 1) return t('date.yesterday');
  return t('date.daysAgo', { days });
}
