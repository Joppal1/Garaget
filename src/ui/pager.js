// Swiping between the pages: the pages fade, the background and the tabs follow the finger.
import { save, state } from '../core/index.js';
import { reduceMotion, ui } from './context.js';
import { $, $$ } from './dom.js';
import { items } from './selection.js';

/** Runs every frame during a swipe: the pages stay still and fade, the background follows the finger. */
export function update() {
  const pager = $('#pager');
  const width = pager.clientWidth || 1;
  const progress = pager.scrollLeft / width;
  ui.progress = progress;

  $$('.page', pager).forEach((page, i) => {
    const p = i - progress;
    const inner = page.firstElementChild;
    inner.style.opacity = 1 - Math.min(Math.abs(p) * 1.4, 1);
    inner.style.transform = Math.abs(p) < 0.999 ? `translateX(${-p * width}px)` : '';
  });

  const layers = $$('.bg-layer');
  const f = Math.min(Math.max(progress, 0), layers.length - 1);
  const lower = Math.floor(f), upper = Math.min(lower + 1, layers.length - 1), t = f - lower;
  layers.forEach((layer, i) => {
    const opacity = i === lower ? 1 : i === upper ? t : 0;
    layer.style.opacity = opacity;
    layer.style.visibility = opacity > 0.001 ? 'visible' : 'hidden';
    layer.style.zIndex = i === upper ? 1 : 0;
  });

  // The tabs follow along
  const index = Math.round(progress);
  const tabs = $$('.tab');
  tabs.forEach((tab, i) => tab.setAttribute('aria-selected', i === index ? 'true' : 'false'));
  const active = tabs[index], indicator = $('.tab-indicator');
  if (active && indicator) {
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.height = `${active.offsetHeight}px`;
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
  }
}

let scrollFrame = 0, settleTimer = 0;

/** Starts listening to swipes. Call once when the app starts. */
export function initPager() {
  $('#pager').addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(update);
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 120);
  }, { passive: true });
}

function settle() {
  const list = items();
  const index = Math.round(ui.progress);
  const item = list[index];
  if (item && state.selected[state.mode] !== item.id) {
    state.selected[state.mode] = item.id;
    save();
    $$('.tab')[index]?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
  }
}

export function goTo(index) {
  const pager = $('#pager');
  pager.scrollTo({ left: index * pager.clientWidth, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
}
