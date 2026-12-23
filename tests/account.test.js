import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../src/i18n/index.js';
import { createFakeBackend } from './helpers/fakeBackend.js';
import { createStorage, loadStore } from './helpers/storage.js';

// The data layer on its own: saving, syncing to an account, signing in and out. A fake backend and a
// fake localStorage stand in for Supabase and the browser.

const USER = { id: 'u1', email: 'me@example.com' };
const garage = name => JSON.stringify({ version: 1, mode: 'bikes', bikes: [{ id: 'b1', name }], shoes: [] });
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

let storage;
let backend;
let core;

async function start({ stored = { 'garage.v1': garage('Saved here') }, user = USER, ...backendOverrides } = {}) {
  storage = createStorage(stored);
  backend = createFakeBackend({ user, ...backendOverrides });
  core = await loadStore(storage);
  core.setBackend(backend);
  return core;
}

beforeEach(() => {
  vi.useFakeTimers();
  setLocale('en');
  delete globalThis.localStorage;
  globalThis.alert = vi.fn();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('saving without an account', () => {
  it('writes to the browser straight away and never calls the backend', async () => {
    await start();
    core.state.bikes[0].name = 'Renamed';
    core.save();
    expect(JSON.parse(storage.getItem('garage.v1')).bikes[0].name).toBe('Renamed');
    await vi.advanceTimersByTimeAsync(10000);
    expect(backend.calls).toEqual([]);
    expect(core.account.syncing).toBe(false);
  });

  it('warns when the browser storage is full, but not when signed in', async () => {
    await start();
    storage.failWrites = true;
    core.save();
    expect(globalThis.alert).toHaveBeenCalledWith('Could not save. The browser storage is full, try using smaller pictures.');

    globalThis.alert.mockClear();
    await core.useAccount(USER);
    core.save();
    expect(globalThis.alert).not.toHaveBeenCalled();
  });
});

describe('saving to an account', () => {
  it('waits a moment so that several changes are saved together', async () => {
    await start();
    await core.useAccount(USER);
    backend.calls.length = 0;

    core.save();
    core.save();
    core.save();
    await vi.advanceTimersByTimeAsync(799);
    expect(backend.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(2);
    expect(backend.calls).toEqual([['saveGarage', 'u1']]);
    expect(core.account).toMatchObject({ syncing: false, error: null });
  });

  it('keeps a copy in the browser under the user and tells listeners when syncing starts and ends', async () => {
    await start();
    await core.useAccount(USER);
    const seen = [];
    core.onSyncChange(() => seen.push(core.account.syncing));

    core.state.bikes[0].name = 'Renamed';
    core.save();
    await vi.advanceTimersByTimeAsync(1000);

    expect(JSON.parse(storage.getItem('garage.user.u1')).bikes[0].name).toBe('Renamed');
    expect(seen).toEqual([true, false]);
    expect(backend.garages.get('u1').data.bikes[0].name).toBe('Renamed');
  });

  it('shows an error and tries again after five seconds when saving fails', async () => {
    let fail = true;
    await start({
      saveGarage: async () => {
        if (fail) throw new Error('offline');
      },
    });
    await core.useAccount(USER).catch(() => {}); // the first save may fail too
    fail = true;
    core.save();
    await vi.advanceTimersByTimeAsync(1000);
    expect(core.account.error).toBe('Could not save to the account. Trying again.');
    expect(core.account.syncing).toBe(false);

    fail = false;
    await vi.advanceTimersByTimeAsync(4000);
    expect(core.account.error).toBe('Could not save to the account. Trying again.'); // not yet
    await vi.advanceTimersByTimeAsync(1100);
    expect(core.account.error).toBeNull();
  });

  it('flush saves at once, and does nothing when nothing is waiting', async () => {
    await start();
    await core.useAccount(USER);
    await core.flush();
    backend.calls.length = 0;
    await core.flush();
    expect(backend.calls).toEqual([]);

    core.save();
    await core.flush();
    expect(backend.calls).toEqual([['saveGarage', 'u1']]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(backend.calls).toHaveLength(1); // the delayed save was cancelled
  });
});

describe('signing in', () => {
  it('moves the garage from the browser into a new account, uploading pictures', async () => {
    await start({ stored: { 'garage.v1': JSON.stringify({ version: 1, bikes: [{ id: 'b1', name: 'Mine', image: PNG }], shoes: [] }) } });
    await core.useAccount(USER);

    const saved = backend.garages.get('u1').data;
    expect(saved.bikes[0].name).toBe('Mine');
    expect(saved.bikes[0].image).toMatch(/^https:\/\/example\.supabase\.co\/storage\/v1\/object\/public\/images\/u1\//);
    expect(core.state.bikes[0].image).toBe(saved.bikes[0].image);
    expect(core.account.user).toEqual(USER);
    expect(storage.getItem('garage.user.u1')).not.toBeNull();
  });

  it('keeps a picture in the browser if it cannot be uploaded', async () => {
    await start({
      stored: { 'garage.v1': JSON.stringify({ version: 1, bikes: [{ id: 'b1', name: 'Mine', image: PNG }], shoes: [] }) },
      uploadImage: async () => {
        throw new Error('offline');
      },
    });
    await core.useAccount(USER);
    expect(core.state.bikes[0].image).toBe(PNG);
  });

  it('uses the account garage when there is one, and cleans it first', async () => {
    await start({ stored: { 'garage.v1': garage('Local') } });
    backend.garages.set('u1', {
      data: { version: 1, bikes: [{ id: '"><x>', name: 'Remote', image: 'javascript:alert(1)' }], shoes: [], evil: 1 },
      updated_at: 'x',
    });
    await core.useAccount(USER);

    expect(core.state.bikes).toHaveLength(1);
    expect(core.state.bikes[0]).toMatchObject({ name: 'Remote', image: null });
    expect(core.state.bikes[0].id).toMatch(/^[\w-]+$/);
    expect(core.state).not.toHaveProperty('evil');
    expect(backend.calls.filter(c => c[0] === 'saveGarage')).toEqual([]); // nothing to move in
  });

  it('forgets that the user skipped signing in', async () => {
    await start({ stored: { 'garage.skippedLogin': '1' } });
    expect(core.skippedLogin()).toBe(true);
    await core.useAccount(USER);
    expect(core.skippedLogin()).toBe(false);
  });

  it('remembers a choice to continue without an account', async () => {
    await start();
    expect(core.skippedLogin()).toBe(false);
    core.skipLogin();
    expect(core.skippedLogin()).toBe(true);
    expect(storage.getItem('garage.skippedLogin')).toBe('1');
  });
});

describe('getting changes made on another device', () => {
  it('does nothing without an account', async () => {
    await start();
    expect(await core.refreshFromAccount()).toBe(false);
    expect(backend.calls).toEqual([]);
  });

  it('replaces the garage when the account has a different version', async () => {
    await start();
    await core.useAccount(USER);
    backend.garages.set('u1', { data: JSON.parse(garage('From the phone')), updated_at: 'x' });

    expect(await core.refreshFromAccount()).toBe(true);
    expect(core.state.bikes[0].name).toBe('From the phone');
    expect(JSON.parse(storage.getItem('garage.user.u1')).bikes[0].name).toBe('From the phone');
  });

  it('reports no change when the versions are the same', async () => {
    await start();
    await core.useAccount(USER);
    expect(await core.refreshFromAccount()).toBe(false);
  });

  it('does not overwrite local changes that are still waiting to be saved', async () => {
    await start();
    await core.useAccount(USER);
    core.state.bikes[0].name = 'Typed just now';
    core.save(); // pending
    backend.garages.set('u1', { data: JSON.parse(garage('Older')), updated_at: 'x' });

    expect(await core.refreshFromAccount()).toBe(false);
    expect(core.state.bikes[0].name).toBe('Typed just now');
  });
});

describe('signing out', () => {
  it('saves, signs out, removes the cached copy and goes back to the garage in the browser', async () => {
    await start({ stored: { 'garage.v1': garage('Local garage') } });
    await core.useAccount(USER);
    core.state.bikes[0].name = 'Changed while signed in';
    core.save();

    await core.logOut();

    expect(backend.garages.get('u1').data.bikes[0].name).toBe('Changed while signed in'); // flushed first
    expect(backend.calls.some(c => c[0] === 'signOut')).toBe(true);
    expect(storage.getItem('garage.user.u1')).toBeNull();
    expect(core.account.user).toBeNull();
    expect(core.state.bikes[0].name).toBe('Local garage');
  });

  it('keeps the cached copy when the last changes could not be saved to the account', async () => {
    await start({
      saveGarage: async () => {
        throw new Error('offline');
      },
    });
    await core.useAccount(USER).catch(() => {});
    core.state.bikes[0].name = 'Unsaved';
    core.save();
    await core.logOut();
    expect(JSON.parse(storage.getItem('garage.user.u1')).bikes[0].name).toBe('Unsaved');
  });
});

describe('pictures', () => {
  it('are kept in the browser as they are when not signed in', async () => {
    await start();
    expect(await core.storeImage(PNG, 'old')).toBe(PNG);
    core.forgetImage('anything');
    expect(backend.calls).toEqual([]);
  });

  it('are uploaded when signed in, and the replaced one is removed', async () => {
    await start();
    await core.useAccount(USER);
    backend.calls.length = 0;

    const url = await core.storeImage(PNG, 'https://example.supabase.co/storage/v1/object/public/images/u1/old.webp');
    expect(url).toMatch(/\/u1\/picture-\d+\.webp$/);
    expect(backend.calls).toEqual([
      ['uploadImage', 'u1'],
      ['removeImage', 'u1', 'https://example.supabase.co/storage/v1/object/public/images/u1/old.webp'],
    ]);
  });

  it('does not fail when the old picture cannot be removed', async () => {
    await start({
      removeImage: async () => {
        throw new Error('gone');
      },
    });
    await core.useAccount(USER);
    await expect(core.storeImage(PNG, 'https://x/old.webp')).resolves.toMatch(/^https:/);
    expect(() => core.forgetImage('https://x/old.webp')).not.toThrow();
  });
});

describe('the backend interface', () => {
  it('reports whether accounts are available', async () => {
    await start({ enabled: false });
    expect(core.cloudEnabled()).toBe(false);
    core.setBackend(createFakeBackend({ enabled: true }));
    expect(core.cloudEnabled()).toBe(true);
  });

  it('passes sign-in calls through to the backend', async () => {
    await start({ user: null });
    expect(await core.currentUser()).toBeNull();
    await core.sendLoginLink('me@example.com');
    expect(await core.verifyCode('me@example.com', '123456')).toEqual({ id: 'u1', email: 'me@example.com' });
    expect(backend.calls).toEqual([['sendLoginLink', 'me@example.com'], ['verifyCode', 'me@example.com', '123456']]);
  });
});
