// Small helpers for working with the page.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const join = (parts, sep = ' · ') => parts.filter(p => p !== null && p !== undefined && p !== '').join(sep);
export const pad = n => String(n).padStart(2, '0');
export const toDateInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDateTimeInput = d => `${toDateInput(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
