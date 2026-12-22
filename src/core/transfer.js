// Sample data, and moving the garage in and out of a file.
import { sampleBikes, sampleShoes } from '../data.js';
import { t } from '../i18n/index.js';
import { save } from './account.js';
import { replaceState, state } from './state.js';

/** Adds the built-in sample bikes or shoes that are not there yet. Returns how many were added. */
export function insertSamples(kind) {
  const names = new Set(state[kind].map(x => x.name));
  const fresh = (kind === 'bikes' ? sampleBikes() : sampleShoes()).filter(x => !names.has(x.name));
  state[kind].push(...fresh);
  save();
  return fresh.length;
}

export function exportJSON() {
  return new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
}

/** Replaces the garage with the contents of an export file. Throws an Error whose message is shown to the user. */
export function importJSON(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(t('error.invalidExport'));
  }
  if (!data || data.version !== 1 || !Array.isArray(data.bikes)) throw new Error(t('error.invalidExport'));
  replaceState(data);
  save();
}
