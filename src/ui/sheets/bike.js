// The forms for a bike: log km, new or edit bike, and a component.
import { BIKE_TYPES, newBike } from '../../data.js';
import { forgetImage, save, state } from '../../core/index.js';
import { dateText, km1, parseNumber } from '../../i18n/format.js';
import { labels, t } from '../../i18n/index.js';
import { addWheelset, logRide, moveRide, removeRide, removeWheelset, replaceComponent, setBrakes } from '../../model.js';
import { viewOnStrava } from '../components.js';
import { render } from '../context.js';
import { $, toDateInput } from '../dom.js';
import { applyImage, bgOptions, button, field, filePicker, group, numberInput, openSheet, select, sheet, textInput } from '../forms.js';
import { html } from '../html.js';
import { componentName, wheelsetName } from '../names.js';
import { targetFrom, targetOptions, targetValue } from '../targets.js';

// Log km
export function rideSheet(bike) {
  openSheet({
    title: t('sheet.ride.title'),
    body: group('', [
      field(t('field.distance'), numberInput('km', '', '0', 'big'), { wide: true, unit: 'km' }),
      field(t('field.date'), html`<input type="date" name="date" value="${toDateInput(new Date())}" max="${toDateInput(new Date())}">`),
      bike.wheelsets ? field(t('field.wheels'), select('wheelset', wheelsetOptions(bike), bike.activeWheelset)) : '',
      field(t('field.name'), textInput('title', '', t('common.optional')), { wide: Boolean(bike.wheelsets) }),
    ], t('sheet.ride.hint')),
    onSave(form) {
      const distance = parseNumber(form.elements.km.value);
      if (!distance || distance <= 0) { form.elements.km.focus(); return false; }
      const [y, m, d] = form.elements.date.value.split('-').map(Number);
      const today = toDateInput(new Date()) === form.elements.date.value;
      logRide(bike, { km: distance, date: today ? new Date() : new Date(y, m - 1, d, 12), title: form.elements.title.value.trim() || null, wheelset: form.elements.wheelset?.value });
    },
  });
}

const wheelsetOptions = bike => Object.fromEntries(bike.wheelsets.map(w => [w.id, wheelsetName(w)]));

// A ride that is already logged: move it to another bike or other wheels, or remove it
export function editRideSheet(bike, ride) {
  const options = targetOptions('ride');
  const current = targetValue({ bike, wheelset: ride.wheelset });
  // The wheels may have been removed since. Say so, instead of silently showing some other wheels.
  const choices = current in options ? options : { [current]: `${bike.name} · ${t('wheelset.removed')}`, ...options };
  openSheet({
    title: ride.title ?? t('sheet.editRide.title'),
    body: [group('', [
      html`<div class="readonly wide"><span>${dateText(ride.date)}</span><span>${km1(ride.km)}</span></div>`,
      ride.source === 'Strava' && ride.externalId ? viewOnStrava(ride.externalId) : '',
      field(t('sheet.editRide.usedOn'), select('target', choices, current), { wide: true }),
    ], t(ride.externalId ? 'sheet.editRide.hintSynced' : 'sheet.editRide.hint', { source: ride.source ?? '' })),
      // A synced ride would come back at the next sync, so it has to be removed at the source.
      ride.externalId ? '' : group('', [button(t('sheet.editRide.delete'), { 'data-delete': true }, 'danger')], '', 'form-actions')],
    onMount(form) {
      $('[data-delete]', form)?.addEventListener('click', () => {
        if (!confirm(t('sheet.editRide.confirmDelete'))) return;
        removeRide(bike, ride.id);
        save(); sheet.close(); render();
      });
    },
    onSave(form) {
      const { value } = form.elements.target;
      if (value === current) return;
      const target = targetFrom(value);
      moveRide(bike, ride.id, target.bike, target.wheelset);
    },
  });
}

// New or edit wheelset
export function wheelsetSheet(bike, set) {
  const first = !bike.wheelsets;
  openSheet({
    title: set ? wheelsetName(set) : t('wheelset.add'),
    body: [group('', [
      first ? field(t('wheelset.currentName'), textInput('current', '', t('wheelset.currentPlaceholder')), { wide: true }) : '',
      field(t(first ? 'wheelset.newName' : 'field.name'), textInput('name', set?.name ?? '', t('wheelset.namePlaceholder')), { wide: true }),
    ], t(first ? 'wheelset.firstHint' : 'wheelset.hint')),
      set && bike.wheelsets.length > 1
        ? group('', [button(t('wheelset.delete'), { 'data-delete': true }, 'danger')], '', 'form-actions') : ''],
    onMount(form) {
      $('[data-delete]', form)?.addEventListener('click', () => {
        if (!confirm(t('wheelset.confirmDelete', { name: wheelsetName(set) }))) return;
        removeWheelset(bike, set.id);
        save(); sheet.close(); render();
      });
    },
    onSave(form) {
      const name = form.elements.name.value.trim();
      if (!name) { form.elements.name.focus(); return false; }
      if (set) set.name = name;
      else addWheelset(bike, name, form.elements.current?.value.trim());
    },
  });
}

// New or edit bike
export function bikeSheet(bike) {
  const isNew = !bike;
  const b = bike ?? { name: '', brand: '', model: '', year: '', type: 'road', brakes: 'disc', background: 'automatic', startKm: 0 };
  openSheet({
    title: isNew ? t('nav.newBike') : b.name,
    body: [group(t('sheet.bike.group'), [
      field(t('field.name'), textInput('name', b.name, t('sheet.bike.namePlaceholder'))),
      field(t('field.brand'), textInput('brand', b.brand)),
      field(t('field.model'), textInput('model', b.model)),
      field(t('field.year'), numberInput('year', b.year, '')),
      field(t('field.type'), select('type', labels('bikeType', BIKE_TYPES), b.type)),
      field(t('field.brakes'), select('brakes', labels('brakes', ['disc', 'rim']), b.brakes)),
      field(t('field.startKm'), numberInput('startKm', b.startKm), { unit: 'km' }),
    ]), group(t('field.picture'), [
      filePicker(b.image),
      field(t('field.background'), select('background', bgOptions(), b.background), { wide: true }),
    ], t('picture.hint')),
      isNew ? '' : group('', [button(t('sheet.bike.delete'), { 'data-delete': true }, 'danger')], '', 'form-actions')],
    onMount(form) {
      $('[data-delete]', form)?.addEventListener('click', () => {
        if (!confirm(t('sheet.bike.confirmDelete', { name: b.name }))) return;
        forgetImage(b.image);
        state.bikes = state.bikes.filter(x => x.id !== b.id);
        save(); sheet.close(); render();
      });
    },
    async onSave(form) {
      const e = form.elements;
      const target = isNew ? newBike({ brakes: e.brakes.value }) : bike;
      if (!(await applyImage(form, target))) return false;
      target.name = e.name.value.trim() || (e.model.value.trim() || t('bike.defaultName'));
      target.brand = e.brand.value.trim();
      target.model = e.model.value.trim();
      target.year = parseNumber(e.year.value);
      target.type = e.type.value;
      target.startKm = parseNumber(e.startKm.value) ?? 0;
      target.background = e.background.value;
      if (!isNew && e.brakes.value !== target.brakes) setBrakes(target, e.brakes.value);
      if (isNew) { state.bikes.push(target); state.selected.bikes = target.id; }
    },
  });
}

// Component
export function componentSheet(bike, c) {
  openSheet({
    title: componentName(c),
    body: [group(t('sheet.component.group'), [
      field(t('field.brand'), textInput('brand', c.brand)),
      field(t('field.model'), textInput('model', c.model)),
      field(t('field.installed'), html`<input type="date" name="installed" value="${toDateInput(new Date(c.installedAt))}">`),
      field(t('field.sinceReplacement'), numberInput('km', Math.round(c.km)), { unit: 'km' }),
    ]), group(t('sheet.component.lifespan'), [
      field(t('field.distance'), numberInput('lifespanKm', c.lifespanKm, '–'), { unit: 'km' }),
      field(t('field.time'), numberInput('lifespanDays', c.lifespanDays, '–'), { unit: t('unit.days') }),
    ], t('sheet.component.lifespanHint')),
      group('', [
        button(t('sheet.component.replaceToday'), { 'data-replace': true }),
        button(t('sheet.component.delete'), { 'data-delete': true }, 'danger'),
      ], (c.history ?? []).length ? t('sheet.component.history', { count: c.history.length, date: dateText(c.installedAt) }) : '', 'form-actions')],
    onMount(form) {
      $('[data-replace]', form).addEventListener('click', () => {
        replaceComponent(c, { brand: form.elements.brand.value.trim(), model: form.elements.model.value.trim() });
        save(); sheet.close(); render();
      });
      $('[data-delete]', form).addEventListener('click', () => {
        if (!confirm(t('sheet.component.confirmDelete', { name: componentName(c) }))) return;
        bike.components = bike.components.filter(x => x.id !== c.id);
        save(); sheet.close(); render();
      });
    },
    onSave(form) {
      const e = form.elements;
      c.brand = e.brand.value.trim();
      c.model = e.model.value.trim();
      // Only when changed: the date field has no time of day, which tells rides before and after a replacement apart.
      const [y, m, d] = e.installed.value.split('-').map(Number);
      if (y && e.installed.value !== toDateInput(new Date(c.installedAt))) c.installedAt = new Date(y, m - 1, d).toISOString();
      c.km = parseNumber(e.km.value) ?? c.km;
      c.lifespanKm = parseNumber(e.lifespanKm.value);
      c.lifespanDays = parseNumber(e.lifespanDays.value);
    },
  });
}
