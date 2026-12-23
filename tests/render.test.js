// @vitest-environment happy-dom
//
// Render snapshots: boots the whole app in a fake DOM on the built-in sample data and records the
// HTML of every screen and form. They protect refactors of the templates: if the output changes,
// the change must be intended. Time and random ids are fixed so the output is deterministic.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { $, bootApp, click, closeSheet, removeListeners, seededRandom, sheetHtml } from './helpers/dom.js';

const boot = bootApp;

describe.each([
  ['narrow screen', false],
  ['wide screen', true],
])('render snapshots on a %s', (_name, wide) => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(42));
    await boot({ wide });
  });
  afterEach(() => {
    removeListeners();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('bike pages', () => {
    expect($('#title').outerHTML).toMatchSnapshot('title');
    expect($('.topbar').outerHTML).toMatchSnapshot('top bar');
    expect($('#tabs').outerHTML).toMatchSnapshot('tabs');
    expect($('#pager').innerHTML).toMatchSnapshot('pages');
    expect($('#background').innerHTML).toMatchSnapshot('background');
  });

  it('bike forms', () => {
    click($('#add-button'));
    expect(sheetHtml()).toMatchSnapshot('new bike');
    closeSheet();

    click($('[data-action="edit"]'));
    expect(sheetHtml()).toMatchSnapshot('edit bike');
    closeSheet();

    click($('[data-action="ride"]'));
    expect(sheetHtml()).toMatchSnapshot('log ride');
    closeSheet();

    click($('[data-action="component"]'));
    expect(sheetHtml()).toMatchSnapshot('edit component');
    closeSheet();
  });

  it('all components view', () => {
    click($('[data-action="toggle-whole"]'));
    expect($('.page .comps').outerHTML).toMatchSnapshot('comps');
    expect($('.page .col-side .actions').outerHTML).toMatchSnapshot('actions');
  });

  it('settings', () => {
    click($('#settings-button'));
    expect(sheetHtml()).toMatchSnapshot('settings');
  });

  it('shoe pages and forms', () => {
    click($('#mode-button'));
    vi.runAllTimers();
    expect($('#title').textContent).toBe('GARAGE');
    expect($('#tabs').outerHTML).toMatchSnapshot('shoe tabs');
    expect($('#pager').innerHTML).toMatchSnapshot('shoe pages');

    click($('#add-button'));
    expect(sheetHtml()).toMatchSnapshot('new shoe');
    closeSheet();

    click($('[data-action="edit"]'));
    expect(sheetHtml()).toMatchSnapshot('edit shoe');
    closeSheet();

    click($('[data-action="run"]'));
    expect(sheetHtml()).toMatchSnapshot('log run');
  });

  it('empty states', () => {
    localStorage.clear();
    click($('#settings-button'));
    click($('[data-reset]'));
    expect($('#pager').innerHTML).toMatchSnapshot('empty bikes');
    click($('#mode-button'));
    vi.runAllTimers();
    expect($('#pager').innerHTML).toMatchSnapshot('empty shoes');
  });
});

describe('render safety', () => {
  beforeEach(async () => {
    await boot({ wide: false });
  });
  afterEach(removeListeners);

  it('renders hostile names as text, never as markup', async () => {
    const evil = '<img src=x onerror="window.__pwned=1">';
    const { state } = await import('../src/core/index.js');
    state.bikes[0].name = evil;
    state.bikes[0].brand = evil;
    state.bikes[0].rides.push({ id: 'r1', date: '2025-06-01T08:00:00.000Z', km: 5, title: evil, source: evil, externalId: null });
    state.bikes[0].components[0].brand = evil;
    state.shoes[0].name = evil;
    click($('#settings-button'));
    click($('[data-samples="bikes"]')); // triggers a render
    closeSheet();

    expect(document.querySelectorAll('img[onerror]')).toHaveLength(0);
    expect(window.__pwned).toBeUndefined();
    expect($('#tabs').textContent).toContain(evil);
  });
});

describe('render with history and edge cases', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(7));
    await boot({ wide: false });
    const { state } = await import('../src/core/index.js');
    const { newBike, newShoe } = await import('../src/data.js');

    const bike = state.bikes[0];
    bike.rides.push(
      { id: 'r1', date: '2025-06-08T08:00:00.000Z', km: 42.5, title: 'Sunday loop', source: 'Strava', externalId: '1' },
      { id: 'r2', date: '2025-06-01T08:00:00.000Z', km: 12, title: null, source: null, externalId: null },
    );
    bike.components[0].history = [{ date: '2024-01-01T00:00:00.000Z', km: 2500, brand: 'KMC', model: 'X11' }];
    bike.components[0].brand = 'Shimano';
    bike.components[0].model = 'CN-HG701';
    bike.image = 'data:image/png;base64,iVBORw0KGgo=';

    const shoe = state.shoes[0];
    shoe.flipped = true;
    state.shoes[2].retired = true;
    shoe.runs.push(
      { id: 's1', date: '2025-06-09T06:00:00.000Z', km: 10, minutes: 55, title: 'Intervals', source: 'Garmin' },
      { id: 's2', date: '2025-06-02T06:00:00.000Z', km: 21.1, minutes: null, title: null, source: null },
    );

    state.bikes.push(newBike({ name: 'No picture', brakes: 'rim' }));
    state.shoes.push(newShoe({ name: 'No picture shoe', sizeEU: 43.5 }));
    click($('#settings-button'));
    click($('[data-samples="bikes"]')); // runs render()
    closeSheet();
  });
  afterEach(() => {
    removeListeners();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('bike pages with rides, history and a bike without a picture', () => {
    expect($('#tabs').outerHTML).toMatchSnapshot('tabs');
    expect($('#pager').innerHTML).toMatchSnapshot('pages');
  });

  it('component and bike forms with history and an image', () => {
    click($('[data-action="component"]'));
    expect(sheetHtml()).toMatchSnapshot('component with history');
    closeSheet();
    click($('[data-action="edit"]'));
    expect(sheetHtml()).toMatchSnapshot('bike with image');
  });

  it('shoe pages and forms with runs, flipped and retired', () => {
    click($('#mode-button'));
    vi.runAllTimers();
    expect($('#tabs').outerHTML).toMatchSnapshot('tabs');
    expect($('#pager').innerHTML).toMatchSnapshot('pages');
    click($('[data-action="edit"]'));
    expect(sheetHtml()).toMatchSnapshot('shoe with runs');
  });
});

describe('wheelsets and editing rides', () => {
  const submit = async () => {
    $('#sheet form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect($('#sheet').open).toBe(false));
  };
  let bike;
  let bikes;
  beforeEach(async () => {
    await boot({ wide: false });
    ({ bikes } = (await import('../src/core/index.js')).state);
    bike = bikes[0];
  });
  afterEach(removeListeners);

  const logKm = async (km, wheelset) => {
    click($('[data-action="ride"]'));
    $('#sheet [name="km"]').value = km;
    if (wheelset) $('#sheet [name="wheelset"]').value = wheelset;
    await submit();
  };
  const km = (b, category, wheelset) => b.components.find(c => c.category === category && c.wheelset === wheelset).km;

  it('adds a wheelset, mounts it, logs on it, moves the ride and deletes it', async () => {
    click($('[data-action="toggle-whole"]'));
    click($('.comps [data-action="wheelset"]'));
    $('#sheet [name="current"]').value = 'Lapierre';
    $('#sheet [name="name"]').value = '<b>Vision</b>';
    await submit();
    const [lapierre, vision] = bike.wheelsets;
    expect($('.comps').textContent).toContain('<b>Vision</b>'); // shown as text

    click($('[data-action="mount"]'));
    expect(bike.activeWheelset).toBe(vision.id);
    await logKm('40');
    await logKm('10', lapierre.id);
    expect([km(bike, 'chain'), km(bike, 'tireRear', vision.id), km(bike, 'tireRear', lapierre.id)]).toEqual([50, 40, 10]);

    const first = bike.rides.find(r => r.km === 40).id;
    click($(`[data-action="edit-ride"][data-id="${first}"]`));
    $('#sheet [name="target"]').value = bikes[3].id;
    await submit();
    expect([km(bike, 'chain'), km(bike, 'tireRear', vision.id), km(bikes[3], 'chain')]).toEqual([10, 0, 40]);

    click($('[data-action="edit-ride"]'));
    click($('#sheet [data-delete]'));
    expect(bike.rides).toHaveLength(0);
    expect(km(bike, 'chain')).toBe(0);
  });
});

describe('the recovery countdown', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(13));
    await boot({ wide: false });
  });
  afterEach(() => {
    removeListeners();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('updates every minute while the page is open', async () => {
    const { state } = await import('../src/core/index.js');
    const shoe = state.shoes[0];
    // A run that ended just now, so the foam still needs time to recover.
    shoe.runs.push({ id: 'now', date: new Date(2025, 5, 10, 14, 0).toISOString(), km: 10, minutes: 60, title: null, source: null });
    click($('#settings-button'));
    click($('[data-samples="bikes"]')); // draws the pages again
    closeSheet();
    click($('#mode-button'));
    // Reduced motion is on in these tests, so the switch to shoes is immediate.

    const card = () => $('[data-recovery]');
    const before = card().textContent;
    expect(before).toContain('Redo om');

    vi.setSystemTime(new Date(2025, 5, 10, 15, 30, 0));
    vi.advanceTimersByTime(60000);
    expect(card().textContent).not.toBe(before);
  });

  it('leaves the other page text alone', async () => {
    click($('#mode-button'));
    // Reduced motion is on in these tests, so the switch to shoes is immediate.
    const title = $('.page .name').textContent;
    vi.advanceTimersByTime(120000);
    expect($('.page .name').textContent).toBe(title);
  });
});
