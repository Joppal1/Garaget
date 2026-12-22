// Which bikes or shoes are listed, and which one is selected.
import { state } from '../core/index.js';

export const items = () => state.mode === 'bikes'
  ? state.bikes
  : [...state.shoes.filter(s => !s.retired), ...state.shoes.filter(s => s.retired)];
export const selectedIndex = () => Math.max(0, items().findIndex(x => x.id === state.selected[state.mode]));
export const find = id => state.bikes.find(b => b.id === id) ?? state.shoes.find(s => s.id === id);
