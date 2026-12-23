// The forms for a shoe: log a run, and new or edit shoe.
import { FOAMS, newShoe, uid } from '../../data.js';
import { forgetImage, save, state } from '../../core/index.js';
import { dateText, decimalText, km1, parseNumber, weekdayTime } from '../../i18n/format.js';
import { labels, t } from '../../i18n/index.js';
import { compression, load, timeUntilReady } from '../../model.js';
import { render } from '../context.js';
import { $, $$, toDateTimeInput } from '../dom.js';
import { applyImage, bgOptions, button, field, filePicker, group, numberInput, openSheet, select, sheet, textInput, toggle } from '../forms.js';
import { html } from '../html.js';

// Log run
export function runSheet(shoe) {
  const now = new Date();
  openSheet({
    title: t('sheet.run.title'),
    body: group('', [
      field(t('field.distance'), numberInput('km', '', '0', 'big'), { wide: true, unit: 'km' }),
      field(t('field.time'), numberInput('minutes', '', t('common.optional')), { unit: 'min' }),
      field(t('field.endedAt'), html`<input type="datetime-local" name="end" value="${toDateTimeInput(now)}" max="${toDateTimeInput(now)}">`),
    ], html`<span data-preview>${t('sheet.run.previewDefault')}</span>`),
    onMount(form) {
      const preview = () => {
        const distance = parseNumber(form.elements.km.value);
        const end = new Date(form.elements.end.value);
        const out = $('[data-preview]', form);
        if (!distance || isNaN(end)) { out.textContent = t('sheet.run.previewDefault'); return; }
        const weight = state.settings.weightKg;
        const c = compression(shoe, weight, end) + load(distance, weight, shoe.sizeEU);
        const ready = new Date(end.getTime() + timeUntilReady(c, shoe.recoveryHours));
        out.textContent = ready > new Date()
          ? t('sheet.run.previewReady', { shoe: shoe.name, time: weekdayTime(ready) })
          : t('sheet.run.previewRecovered', { shoe: shoe.name });
      };
      form.addEventListener('input', preview);
    },
    onSave(form) {
      const e = form.elements;
      const distance = parseNumber(e.km.value);
      if (!distance || distance <= 0) { e.km.focus(); return false; }
      const minutes = parseNumber(e.minutes.value);
      const end = isNaN(new Date(e.end.value)) ? new Date() : new Date(e.end.value);
      const start = new Date(end.getTime() - (minutes ?? distance * 6) * 60000);
      shoe.runs.push({ id: uid(), date: start.toISOString(), km: distance, minutes, title: null, source: null });
    },
  });
}

// New or edit shoe
export function shoeSheet(shoe) {
  const isNew = !shoe;
  const s = shoe ?? newShoe({});
  const runs = [...s.runs].sort((a, b) => b.date.localeCompare(a.date));
  openSheet({
    title: isNew ? t('nav.newShoe') : s.name,
    body: [group(t('sheet.shoe.group'), [
      field(t('field.name'), textInput('name', isNew ? '' : s.name, t('sheet.shoe.namePlaceholder'))),
      field(t('field.brand'), textInput('brand', s.brand)),
      field(t('field.model'), textInput('model', s.model)),
      field(t('field.size'), numberInput('size', s.sizeEU, '42')),
    ]), group(t('sheet.shoe.foamGroup'), [
      field(t('field.foam'), select('foam', labels('foam', Object.keys(FOAMS)), s.foam)),
      field(t('field.recoveryTime'), numberInput('hours', s.recoveryHours), { unit: 'h' }),
      field(t('field.lifespan'), numberInput('lifespan', s.lifespanKm), { unit: 'km' }),
      field(t('field.startKm'), numberInput('startKm', s.startKm), { unit: 'km' }),
    ], t('sheet.shoe.foamHint')),
      group(t('field.picture'), [
        filePicker(s.image),
        field(t('field.background'), select('background', bgOptions(), s.background), { wide: true }),
        toggle(t('sheet.shoe.flipped'), 'flipped', s.flipped),
        isNew ? '' : toggle(t('sheet.shoe.retired'), 'retired', s.retired),
      ]),
      runs.length ? group(t('sheet.shoe.runs'), runs.map(r => html`<div class="list-item"><span>${dateText(r.date)} · ${km1(r.km)}</span>
          ${r.externalId ? html`<span class="row-sub">${r.source}</span>` : button(t('common.remove'), { 'data-delete-run': r.id }, 'small danger')}</div>`), '', 'form-list') : '',
      isNew ? '' : group('', [button(t('sheet.shoe.delete'), { 'data-delete': true }, 'danger')], '', 'form-actions')],
    onMount(form) {
      form.elements.foam.addEventListener('change', () => {
        const foam = FOAMS[form.elements.foam.value];
        form.elements.hours.value = decimalText(foam.hours);
        form.elements.lifespan.value = decimalText(foam.km);
      });
      $$('[data-delete-run]', form).forEach(btn => btn.addEventListener('click', () => {
        s.runs = s.runs.filter(r => r.id !== btn.dataset.deleteRun);
        btn.closest('.list-item').remove();
        save(); render();
      }));
      $('[data-delete]', form)?.addEventListener('click', () => {
        if (!confirm(t('sheet.shoe.confirmDelete', { name: s.name }))) return;
        forgetImage(s.image);
        state.shoes = state.shoes.filter(x => x.id !== s.id);
        save(); sheet.close(); render();
      });
    },
    async onSave(form) {
      const e = form.elements;
      if (!(await applyImage(form, s))) return false;
      s.name = e.name.value.trim() || e.model.value.trim() || t('shoe.defaultName');
      s.brand = e.brand.value.trim();
      s.model = e.model.value.trim();
      s.sizeEU = parseNumber(e.size.value) ?? 42;
      s.foam = e.foam.value;
      s.recoveryHours = parseNumber(e.hours.value) ?? FOAMS[s.foam].hours;
      s.lifespanKm = parseNumber(e.lifespan.value) ?? FOAMS[s.foam].km;
      s.startKm = parseNumber(e.startKm.value) ?? 0;
      s.background = e.background.value;
      s.flipped = e.flipped.checked;
      if (e.retired) s.retired = e.retired.checked;
      if (isNew) { state.shoes.push(s); state.selected.shoes = s.id; }
    },
  });
}
