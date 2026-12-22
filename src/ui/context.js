// State and settings shared by the views.

/** Screen state that is not part of the garage: which bikes show all components, and the swipe position. */
export const ui = { whole: new Set(), progress: 0 };

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** Wide two-column layout, same breakpoint as in style.css. */
export const wide = matchMedia('(min-width: 1000px)');

// Views and sheets ask for the whole page to be drawn again after a change. The function that does it
// lives in the app shell, which registers it here, so the views do not have to import the shell.
let renderer = null;
export const setRenderer = fn => {
  renderer = fn;
};
export const render = () => renderer();
