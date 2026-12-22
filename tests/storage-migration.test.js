import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A minimal in-memory localStorage. `failWrites` makes setItem throw, like a full disk quota. */
function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const storage = {
    failWrites: false,
    get length() {
      return data.size;
    },
    key: i => [...data.keys()][i] ?? null,
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem(k, v) {
      if (storage.failWrites) throw new Error('QuotaExceededError');
      data.set(k, String(v));
    },
    removeItem: k => void data.delete(k),
    keys: () => [...data.keys()],
  };
  return storage;
}

const garage = name => JSON.stringify({ version: 1, mode: 'bikes', bikes: [{ id: 'b1', name }], shoes: [] });

async function loadStore(storage) {
  vi.resetModules();
  globalThis.localStorage = storage;
  return import('../js/store.js');
}

describe('storage key migration', () => {
  beforeEach(() => {
    delete globalThis.localStorage;
  });

  it('moves the old garage to the new key and loads it', async () => {
    const storage = createStorage({ 'cykelgarage.v1': garage('Old bike') });
    const { state } = await loadStore(storage);

    expect(state.bikes[0].name).toBe('Old bike');
    expect(storage.getItem('garage.v1')).toBe(garage('Old bike'));
    expect(storage.getItem('cykelgarage.v1')).toBeNull();
  });

  it('moves the skipped-login flag and per-user caches', async () => {
    const storage = createStorage({
      'cykelgarage.utanKonto': '1',
      'cykelgarage.user.abc-123': garage('Cached'),
    });
    await loadStore(storage);

    expect(storage.getItem('garage.skippedLogin')).toBe('1');
    expect(storage.getItem('garage.user.abc-123')).toBe(garage('Cached'));
    expect(storage.keys().filter(k => k.startsWith('cykelgarage'))).toEqual([]);
  });

  it('never overwrites data that already exists under the new key', async () => {
    const storage = createStorage({ 'cykelgarage.v1': garage('Old'), 'garage.v1': garage('New') });
    const { state } = await loadStore(storage);

    expect(state.bikes[0].name).toBe('New');
    expect(storage.getItem('garage.v1')).toBe(garage('New'));
    expect(storage.getItem('cykelgarage.v1')).toBe(garage('Old'));
  });

  it('keeps the old data when the new key cannot be written', async () => {
    const storage = createStorage({ 'cykelgarage.v1': garage('Precious') });
    storage.failWrites = true;
    await loadStore(storage);

    expect(storage.getItem('cykelgarage.v1')).toBe(garage('Precious'));
    expect(storage.getItem('garage.v1')).toBeNull();
  });

  it('does nothing on a fresh install', async () => {
    const storage = createStorage();
    const { state } = await loadStore(storage);

    expect(storage.keys()).toEqual([]);
    expect(state.bikes.length).toBeGreaterThan(0); // sample data
  });
});
