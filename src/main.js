// Garage on the web: the same views as the iOS app, built with plain HTML and JavaScript.
import {
  state, save, insertSamples, cloudEnabled, skippedLogin, currentUser, useAccount, refreshFromAccount, flush, onSyncChange,
} from './core/index.js';
import { showLogin } from './ui/login.js';
import { applyTheme, onSystemThemeChange } from './ui/theme.js';
import { runSheet, shoeSheet } from './ui/sheets/shoe.js';
import { rideSheet, bikeSheet, componentSheet } from './ui/sheets/bike.js';
import { sheet } from './ui/forms.js';
import { $ } from './ui/dom.js';
import { reduceMotion } from './ui/context.js';
import { goTo, initPager } from './ui/pager.js';
import { renderBackground } from './ui/background.js';
import { find } from './ui/selection.js';
import { settingsSheet } from './ui/sheets/settings.js';
import { renderAccountStatus, initAccountMenu } from './ui/account.js';
import { startRecoveryTimer } from './ui/shoe-page.js';
import { toggleWhole } from './ui/bike-page.js';
import { render, initShell } from './ui/shell.js';

onSystemThemeChange(() => { applyTheme(); renderBackground(); });


// MARK: - Buttons

$('#mode-button').addEventListener('click', () => {
  const pager = $('#pager');
  const swap = () => { state.mode = state.mode === 'bikes' ? 'shoes' : 'bikes'; save(); render(); };
  if (reduceMotion.matches) return swap();
  // Fades between the modes, just like the swipes.
  pager.style.transition = 'opacity 0.25s'; pager.style.opacity = 0;
  setTimeout(() => { swap(); requestAnimationFrame(() => { pager.style.opacity = 1; }); }, 250);
});
$('#add-button').addEventListener('click', () => state.mode === 'bikes' ? bikeSheet() : shoeSheet());
$('#settings-button').addEventListener('click', settingsSheet);

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || sheet.contains(el)) return;
  const item = find(el.dataset.bike ?? el.dataset.id);
  switch (el.dataset.action) {
    case 'tab': goTo(Number(el.dataset.index)); break;
    case 'add': state.mode === 'bikes' ? bikeSheet() : shoeSheet(); break;
    case 'samples': insertSamples(state.mode); render(); break;
    case 'ride': rideSheet(item); break;
    case 'run': runSheet(item); break;
    case 'edit': state.mode === 'bikes' ? bikeSheet(item) : shoeSheet(item); break;
    case 'component': componentSheet(item, item.components.find(c => c.id === el.dataset.id)); break;
    case 'toggle-whole': toggleWhole(item, el); break;
  }
});

// MARK: - Start

initShell();
initPager();
initAccountMenu();
startRecoveryTimer();

// Sync status is shown as a small ring around the gear.
onSyncChange(renderAccountStatus);

// Save immediately when the tab is hidden, and fetch changes from other devices when it is shown again.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') return flush();
  try { if (await refreshFromAccount() && !sheet.open) render(); } catch { /* offline: keep the local data */ }
});

applyTheme();
if (!cloudEnabled()) {
  render();
} else {
  try {
    const user = await currentUser();
    if (user) {
      await useAccount(user);
      applyTheme();
      render();
    } else {
      render();
      if (!skippedLogin()) showLogin();
    }
  } catch (error) {
    // Offline or if Supabase doesn't respond: show what is saved in the browser.
    console.error(error);
    render();
  }
}
