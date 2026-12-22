// The sheet (a modal form) and the building blocks of the forms in it.
import { BACKGROUNDS } from '../data.js';
import { account, save, storeImage } from '../core/index.js';
import { decimalText } from '../i18n/format.js';
import { labels, t } from '../i18n/index.js';
import { readImage } from '../model.js';
import { $, $$ } from './dom.js';
import { render } from './context.js';
import { html, attrs } from './html.js';
import { ICON } from './icons.js';

// MARK: - Sheets (forms)

export const sheet = $('#sheet');

export function openSheet({ title, body, saveLabel = t('common.save'), onSave, onMount, cancelLabel = t('common.cancel'), hideSave = false }) {
  sheet.innerHTML = html`<form class="sheet-inner" novalidate tabindex="-1">
    <header class="sheet-head">
      <h2>${title}</h2>
      <button type="button" class="icon-button" data-close aria-label="${t('common.close')}">${ICON.close}</button>
    </header>
    <div class="sheet-body">${body}</div>
    <footer class="sheet-foot">
      ${cancelLabel ? html`<button type="button" class="btn ghost" data-close>${cancelLabel}</button>` : ''}
      ${hideSave ? '' : html`<button type="submit" class="btn primary">${saveLabel}</button>`}
    </footer></form>`;
  const form = $('form', sheet);
  $$('[data-close]', sheet).forEach(b => b.addEventListener('click', () => sheet.close()));
  // The image picker shows the chosen image immediately.
  $$('.file-picker input[type=file]', sheet).forEach(input => input.addEventListener('change', () => {
    const file = input.files[0];
    const picker = input.closest('.file-picker');
    $('.file-name', picker).textContent = file ? file.name : t('picture.none');
    if (file) $('.file-thumb', picker).outerHTML = html`<img class="file-thumb" src="${URL.createObjectURL(file)}" alt="">`;
  }));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!onSave) return sheet.close();
    const submit = $('button[type=submit]', form);
    if (submit) submit.disabled = true;
    const ok = await onSave(form);
    if (submit) submit.disabled = false;
    if (ok !== false) { save(); sheet.close(); render(); }
  });
  onMount?.(form);
  if (!sheet.open) sheet.showModal(); // already open when the sheet is rebuilt, for example after changing language
  // With a mouse the cursor goes in the first field. On mobile the keyboard doesn't open by itself.
  const first = $('.sheet-body input:not([type=file]):not([type=checkbox]), .sheet-body select', sheet);
  if (first && matchMedia('(pointer: fine)').matches) first.focus(); else form.focus();
}
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

/** A field with a label above it. wide = full width, unit = unit on the right inside the box. */
export const field = (label, input, { wide = false, unit = '' } = {}) =>
  html`<label class="input${wide ? ' wide' : ''}"><span class="input-label">${label}</span>
    <span class="input-box">${input}${unit ? html`<span class="unit">${unit}</span>` : ''}</span></label>`;
export const textInput = (name, value, placeholder = '') => html`<input name="${name}" value="${value}" placeholder="${placeholder}" autocomplete="off">`;
export const numberInput = (name, value, placeholder = '0', cls = '') => html`<input name="${name}" value="${typeof value === 'number' ? decimalText(value) : value}" placeholder="${placeholder}" inputmode="decimal" autocomplete="off" class="${cls}">`;
export const select = (name, options, value) => html`<select name="${name}">${Object.entries(options).map(([k, v]) =>
  html`<option value="${k}"${attrs({ selected: k === value })}>${v}</option>`)}</select>`;
export const toggle = (label, name, checked) =>
  html`<label class="toggle wide"><input type="checkbox" role="switch" name="${name}"${attrs({ checked })}><span class="switch" aria-hidden="true"></span><span>${label}</span></label>`;
/** A button. `attributes` is an object of extra attributes, for example { 'data-delete': true }. */
export const button = (label, attributes = {}, kind = '') => html`<button type="button" class="btn ${kind}"${attrs(attributes)}>${label}</button>`;
export const filePicker = current => html`<div class="input wide"><span class="input-label">${t('field.picture')}</span>
    <div class="file-picker">
      ${current ? html`<img class="file-thumb" src="${current}" alt="">` : html`<span class="file-thumb no-image">${ICON.image}</span>`}
      <label class="btn">${t('picture.choose')}<input type="file" name="image" accept="image/*" class="visually-hidden"></label>
      <span class="file-name">${t(current ? 'picture.current' : 'picture.none')}</span>
    </div></div>`;
/** A section of the form. layout: 'form-grid' (fields in two columns), 'form-actions' (buttons) or 'form-list'. */
export const group = (title, rows, footer = '', layout = 'form-grid') =>
  html`<section class="form-section">${title ? html`<h3 class="section-title">${title}</h3>` : ''}
    <div class="${layout}">${rows}</div>${footer ? html`<p class="hint">${footer}</p>` : ''}</section>`;
export const bgOptions = () => labels('background', Object.keys(BACKGROUNDS));

export async function applyImage(form, target) {
  const file = form.elements.image?.files?.[0];
  if (!file) return true;
  try {
    const result = await readImage(file);
    // Signed in: the image is uploaded to the account. Otherwise it is stored in the browser.
    const image = await storeImage(result.image, target.image);
    Object.assign(target, { image, hue: result.hue, sat: result.sat });
    if (!result.transparent) alert(t('picture.hasBackground'));
    return true;
  } catch {
    alert(t(account.user ? 'picture.uploadFailed' : 'picture.readFailed'));
    return false;
  }
}
