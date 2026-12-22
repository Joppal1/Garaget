// Light and dark appearance.
import { state } from '../core/index.js';
import { $ } from './dom.js';

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
export const isDark = () => state.settings.appearance === 'dark' || (state.settings.appearance === 'system' && darkQuery.matches);
export function applyTheme() {
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = isDark() ? '#161212' : '#f3eee3';
}

/** Calls fn when the device switches between light and dark mode. */
export const onSystemThemeChange = fn => darkQuery.addEventListener('change', fn);
