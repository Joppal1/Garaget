// @vitest-environment happy-dom
//
// Snapshots of the texts that are not part of the rendered HTML: confirm and alert dialogs, status
// lines, login errors and feedback labels. Together with the render snapshots they pin down every
// user-facing string, so moving them into translation files cannot silently change them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { $, $$, bootApp, click, closeSheet, removeListeners, seededRandom, tick } from './helpers/dom.js';

const mocks = vi.hoisted(() => ({ readImage: null }));
vi.mock('../src/model.js', async importOriginal => ({
  ...(await importOriginal()),
  readImage: (...args) => mocks.readImage(...args),
}));

const submit = form => form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
const input = el => el.dispatchEvent(new window.Event('input', { bubbles: true }));
const withFiles = (el, files) => Object.defineProperty(el, 'files', { value: files, configurable: true });

let confirms;
let alerts;

async function boot(options) {
  await bootApp(options);
  confirms = [];
  alerts = [];
  globalThis.confirm = message => {
    confirms.push(message);
    return false;
  };
  globalThis.alert = message => void alerts.push(message);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
  vi.spyOn(Math, 'random').mockImplementation(seededRandom(11));
});
afterEach(() => {
  removeListeners();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('confirm dialogs', () => {
  it('asks before deleting a bike, component, shoe and everything', async () => {
    await boot({});
    click($('[data-action="edit"]'));
    click($('[data-delete]'));
    closeSheet();
    click($('[data-action="component"]'));
    click($('[data-delete]'));
    closeSheet();
    click($('#mode-button'));
    vi.runAllTimers();
    click($('[data-action="edit"]'));
    click($('[data-delete]'));
    closeSheet();
    click($('#settings-button'));
    click($('[data-reset]'));
    expect(confirms).toMatchSnapshot();
  });
});

describe('alerts', () => {
  it('rejects a file that is not a Garage export', async () => {
    await boot({});
    click($('#settings-button'));
    const file = $('#import-file');
    withFiles(file, [{ text: async () => JSON.stringify({ version: 2 }) }]);
    file.dispatchEvent(new window.Event('change', { bubbles: true }));
    await tick();
    expect(alerts).toMatchSnapshot();
  });

  it('explains when an image cannot be read', async () => {
    await boot({});
    mocks.readImage = async () => {
      throw new Error('bad image');
    };
    click($('#add-button'));
    withFiles($('input[name="image"]'), [{ name: 'x.png' }]);
    submit($('#sheet form'));
    await tick();
    expect(alerts).toMatchSnapshot();
  });

  it('warns that the picture has a background', async () => {
    await boot({});
    mocks.readImage = async () => ({ image: 'data:image/png;base64,AAAA', hue: 0.5, sat: 0.5, transparent: false });
    click($('#add-button'));
    withFiles($('input[name="image"]'), [{ name: 'x.png' }]);
    submit($('#sheet form'));
    await tick();
    expect(alerts).toMatchSnapshot();
  });

  it('warns when the browser storage is full', async () => {
    await boot({});
    const original = globalThis.localStorage;
    const full = { getItem: () => null, removeItem() {}, key: () => null, length: 0 };
    full.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    Object.defineProperty(globalThis, 'localStorage', { value: full, configurable: true });
    try {
      click($('#settings-button'));
      click($('[data-samples="bikes"]'));
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true });
    }
    expect(alerts).toMatchSnapshot();
  });
});

describe('feedback labels', () => {
  it('reports how many sample items were added', async () => {
    await boot({});
    globalThis.confirm = () => true;
    click($('#settings-button'));
    click($('[data-reset]'));
    click($('#settings-button'));
    const labels = [];
    for (const kind of ['bikes', 'shoes', 'bikes']) {
      const button = $(`[data-samples="${kind}"]`);
      click(button);
      labels.push(button.textContent);
    }
    expect(labels).toMatchSnapshot();
  });

  it('previews when a shoe is ready again after a run', async () => {
    await boot({});
    click($('#mode-button'));
    vi.runAllTimers();
    click($('[data-action="run"]'));
    const form = $('#sheet form');
    const preview = () => $('[data-preview]').textContent;
    const seen = { initial: preview() };

    form.elements.km.value = '10';
    input(form);
    seen.afterRun = preview();

    form.elements.end.value = '2025-01-01T08:00';
    form.elements.km.value = '1';
    input(form);
    seen.longAgo = preview();
    expect(seen).toMatchSnapshot();
  });
});

describe('static page text', () => {
  it('keeps the tab bar label', async () => {
    await boot({});
    expect($('#tabs').getAttribute('aria-label')).toMatchSnapshot();
    expect($('#title').textContent).toMatchSnapshot();
  });
});

describe('account status', () => {
  it('shows the saved state, and an error when saving to the account fails', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 5, 10, 15, 0, 0));
    await boot({ cloud: { currentUser: async () => ({ id: 'u1', email: 'me@example.com' }) } });
    await vi.advanceTimersByTimeAsync(0);
    const seen = { saved: { title: $('.avatar').title, status: $('.account-status').textContent } };

    const { cloudEnabled } = await import('../src/core/index.js');
    expect(cloudEnabled()).toBe(true);
    const { backend } = await import('../src/api/index.js');
    backend.saveGarage = async () => {
      throw new Error('offline');
    };
    click($('#settings-button'));
    click($('[data-samples="bikes"]'));
    click($('[data-samples="shoes"]'));
    closeSheet();
    await vi.advanceTimersByTimeAsync(1000);
    seen.failed = { title: $('.avatar').title, status: $('.account-status').textContent };
    expect(seen).toMatchSnapshot();
  });
});

describe('login messages', () => {
  const fillEmail = value => {
    const form = $('#login form');
    form.elements.email.value = value;
    submit(form);
    return tick().then(tick);
  };
  const status = () => $('#login .login-status').textContent;

  it('rejects an invalid email address', async () => {
    await boot({ cloud: {} });
    await fillEmail('not an email');
    expect(status()).toMatchSnapshot();
  });

  it.each([
    ['rate limit', 'email rate limit exceeded'],
    ['wait seconds', 'For security purposes, you can only request this after 30 seconds'],
    ['other', 'boom'],
  ])('shows an error when the link cannot be sent: %s', async (_name, message) => {
    await boot({
      cloud: {
        sendLoginLink: async () => {
          throw new Error(message);
        },
      },
    });
    await fillEmail('me@example.com');
    expect(status()).toMatchSnapshot();
    expect($('#login .login-button').textContent).toMatchSnapshot('button');
  });

  it.each([
    ['not digits', 'abc', null],
    ['expired', '123456', 'Token has expired or is invalid'],
    ['other', '123456', 'boom'],
  ])('shows an error for the code: %s', async (_name, code, failure) => {
    await boot({
      cloud: {
        verifyCode: async () => {
          throw new Error(failure);
        },
      },
    });
    await fillEmail('me@example.com');
    const form = $('#login form');
    form.elements.code.value = code;
    submit(form);
    await tick();
    await tick();
    expect($$('#login .login-status').map(el => el.textContent)).toMatchSnapshot();
    expect($('#login .login-button').textContent).toMatchSnapshot('button');
  });
});
