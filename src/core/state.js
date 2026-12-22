// The garage the app is showing: one object that the views read and the actions change.
import { sampleBikes, sampleShoes } from '../data.js';
import { LOCAL_KEY, migrateStorageKeys, readGarage } from './storage.js';
import { normalize } from './validate.js';

const empty = () => ({
  version: 1,
  mode: 'bikes',
  bikes: [],
  shoes: [],
  settings: { appearance: 'system', weightKg: 70, language: 'system' },
  selected: { bikes: null, shoes: null },
});

/** The built-in sample bikes and shoes, which a first-time visitor starts with. */
export const sampleGarage = () => ({ ...empty(), bikes: sampleBikes(), shoes: sampleShoes() });

/** The garage saved in this browser without an account, or the samples. */
export const localGarage = () => readGarage(LOCAL_KEY) ?? sampleGarage();

migrateStorageKeys(); // before anything is read
export const state = localGarage();

/** Replaces everything in the state with (cleaned) data, keeping the same object so views stay valid. */
export function replaceState(data) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, normalize(data));
}

export function resetAll() {
  replaceState(empty());
}
