// Sample data, and moving the garage in and out of a file.
import { sampleBikes, sampleShoes } from '../data.js';
import { builtInName, t } from '../i18n/index.js';
import { save } from './account.js';
import { replaceState, state } from './state.js';

/** Adds the built-in sample bike or shoes if they are not there yet, under a name in any language. Returns how many were added. */
export function insertSamples(kind) {
  const key = kind === 'bikes' ? 'sample.bike' : 'sample.shoe';
  const name = t(key);
  const exists = state[kind].some(x => x.name && builtInName(key, x.name) === name);
  const fresh = exists ? [] : kind === 'bikes' ? sampleBikes(name) : sampleShoes(name);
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
