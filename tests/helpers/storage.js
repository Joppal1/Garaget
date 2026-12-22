import { vi } from 'vitest';

/** A minimal in-memory localStorage. `failWrites` makes setItem throw, like a full disk quota. */
export function createStorage(initial = {}) {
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

/** Imports a fresh copy of the data layer (src/core) on top of the given storage. */
export async function loadStore(storage) {
  vi.resetModules();
  globalThis.localStorage = storage;
  return import('../../src/core/index.js');
}
