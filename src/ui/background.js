// The calm colour background behind the pages: one layer per bike or shoe.
import { palette } from '../model.js';
import { $ } from './dom.js';
import { html } from './html.js';
import { items } from './selection.js';
import { isDark } from './theme.js';
import { update } from './pager.js';

export function renderBackground() {
  const dark = isDark();
  const list = items();
  const palettes = list.length ? list.map(x => palette(x, dark)) : [palette(null, dark)];
  $('#background').innerHTML = html`${palettes.map(p => html`<div class="bg-layer" style="background-color:${p.base}">
      <div class="glow g1" style="background:${p.g1}"></div>
      <div class="glow g2" style="background:${p.g2}"></div>
      <div class="glow g3" style="background:${p.g3}"></div></div>`)}`;
  document.body.style.background = palettes[0].base;
  update();
}
