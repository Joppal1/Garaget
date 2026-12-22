// @vitest-environment happy-dom
//
// Render snapshots for the account parts of the UI (sign-in view, account button and menu, account
// section in settings). The Supabase client is replaced by a fake, so nothing touches the network.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { $, bootApp, click, removeListeners, seededRandom, tick } from './helpers/dom.js';

const EVIL_EMAIL = '"><img src=x onerror=alert(1)>@example.com';

const boot = ({ user }) =>
  bootApp({
    cloud: { currentUser: async () => user, verifyCode: async () => user ?? { id: 'u1', email: 'me@example.com' } },
  });

describe('account UI', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(3));
  });
  afterEach(() => {
    removeListeners();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('signed out: login pill, login view and the code step', async () => {
    await boot({ user: null });
    expect($('#account').outerHTML).toMatchSnapshot('account button');
    expect($('#login').outerHTML).toMatchSnapshot('login view');

    const form = $('#login form');
    form.elements.email.value = 'me+<b>x</b>@example.com';
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    await tick();
    expect($('#login form').innerHTML).toMatchSnapshot('code step');
    expect($('#login img[onerror]')).toBeNull();
  });

  it('signed in: avatar, menu and the account section in settings', async () => {
    await boot({ user: { id: 'u1', email: EVIL_EMAIL } });
    expect($('#account').outerHTML).toMatchSnapshot('avatar and menu');
    expect(document.querySelectorAll('img[onerror]')).toHaveLength(0);

    click($('[data-menu-settings]'));
    expect($('#sheet').innerHTML).toMatchSnapshot('settings signed in');
    expect(document.querySelectorAll('img[onerror]')).toHaveLength(0);
  });
});
