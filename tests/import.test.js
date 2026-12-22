import { beforeEach, describe, expect, it } from 'vitest';
import { createStorage, loadStore } from './helpers/storage.js';

describe('importJSON', () => {
  let store;
  let storage;
  beforeEach(async () => {
    delete globalThis.localStorage;
    storage = createStorage();
    store = await loadStore(storage);
  });

  it.each([
    ['not JSON', 'definitely not json'],
    ['null', 'null'],
    ['a different version', JSON.stringify({ version: 2, bikes: [] })],
    ['bikes that are not a list', JSON.stringify({ version: 1, bikes: {} })],
  ])('throws for %s and keeps the current garage', (_name, text) => {
    const before = JSON.stringify(store.state);
    expect(() => store.importJSON(text)).toThrow();
    expect(JSON.stringify(store.state)).toBe(before);
  });

  it('replaces the garage with the cleaned data and saves it', () => {
    store.importJSON(
      JSON.stringify({ version: 1, bikes: [{ id: '"><x>', name: 'Imported', image: 'javascript:1' }], shoes: [], evil: 1 }),
    );

    expect(store.state.bikes).toHaveLength(1);
    expect(store.state.bikes[0]).toMatchObject({ name: 'Imported', image: null });
    expect(store.state.bikes[0].id).toMatch(/^[\w-]+$/);
    expect(store.state).not.toHaveProperty('evil');

    const saved = JSON.parse(storage.getItem('garage.v1'));
    expect(saved.bikes[0].name).toBe('Imported');
    expect(saved).not.toHaveProperty('evil');
  });

  it('can be exported and imported again without changes', async () => {
    // The built-in sample data is not normalised yet (for example it has no `flipped` flag), so
    // import once first to get a state that has been through the validator.
    store.importJSON(JSON.stringify(store.state));
    const exported = JSON.parse(await store.exportJSON().text());
    store.importJSON(JSON.stringify(exported));
    expect(store.state).toEqual(exported);
  });
});
