// Sparar allt i webbläsarens localStorage, motsvarigheten till SwiftData i appen.
// Datan finns bara i den här webbläsaren. Exportera och importera för att flytta den.
import { sampleBikes, sampleShoes } from './data.js';

const KEY = 'cykelgarage.v1';

const empty = () => ({
  version: 1,
  mode: 'bikes',
  bikes: [],
  shoes: [],
  settings: { appearance: 'system', weightKg: 70 },
  selected: { bikes: null, shoes: null },
});

export const state = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.version === 1) return { ...empty(), ...saved, settings: { ...empty().settings, ...saved.settings } };
  } catch { /* trasig data: börja om */ }
  // Första besöket: lägg in exemplen, som appen gör i Debug-läge.
  return { ...empty(), bikes: sampleBikes(), shoes: sampleShoes() };
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    alert('Kunde inte spara. Webbläsarens lagring är full, prova att använda mindre bilder.');
    return false;
  }
}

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

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || data.version !== 1 || !Array.isArray(data.bikes)) throw new Error('Filen är inte en Cykelgarage-export.');
  Object.assign(state, empty(), data);
  save();
}

export function resetAll() {
  localStorage.removeItem(KEY);
  Object.assign(state, empty());
}
