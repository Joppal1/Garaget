import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The Supabase adapter (src/api), with the Supabase library replaced by a recording fake.

const lib = vi.hoisted(() => ({ created: [], calls: [], result: {}, client: null }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args) => {
    lib.created.push(args);
    return lib.client;
  },
}));

const URL_ = 'https://example.supabase.co';
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const WEBP = 'data:image/webp;base64,UklGRg==';
const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';

function fakeClient() {
  const record = (name, ...args) => lib.calls.push([name, ...args]);
  // What the real library returns when nothing special happens.
  const defaults = { getSession: { data: { session: null } }, verifyOtp: { data: { user: null } }, select: { data: null } };
  const outcome = key => lib.result[key] ?? defaults[key] ?? {};
  return {
    auth: {
      getSession: async () => (record('getSession'), outcome('getSession')),
      signInWithOtp: async args => (record('signInWithOtp', args), outcome('signInWithOtp')),
      verifyOtp: async args => (record('verifyOtp', args), outcome('verifyOtp')),
      signOut: async () => (record('signOut'), outcome('signOut')),
    },
    from: table => ({
      select: columns => ({
        eq: (column, value) => ({
          maybeSingle: async () => (record('select', table, columns, column, value), outcome('select')),
        }),
      }),
      upsert: async row => (record('upsert', table, row), outcome('upsert')),
    }),
    storage: {
      from: bucket => ({
        upload: async (path, blob, options) => (record('upload', bucket, path, blob.type, options), outcome('upload')),
        getPublicUrl: path => ({ data: { publicUrl: `${URL_}/storage/v1/object/public/${bucket}/${path}` } }),
        remove: async paths => (record('remove', bucket, paths), outcome('remove')),
      }),
    },
  };
}

async function load({ configured = true } = {}) {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', configured ? URL_ : '');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', configured ? 'sb_publishable_test' : '');
  return (await import('../src/api/index.js')).backend;
}

beforeEach(() => {
  lib.created.length = 0;
  lib.calls.length = 0;
  lib.result = {};
  lib.client = fakeClient();
  globalThis.location = { origin: 'https://garage.example', pathname: '/app/' };
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete globalThis.location;
});

describe('when Supabase is not configured', () => {
  it('is disabled, finds no user and never loads the library', async () => {
    const backend = await load({ configured: false });
    expect(backend.enabled).toBe(false);
    expect(await backend.currentUser()).toBeNull();
    expect(lib.created).toEqual([]);
  });

  it('refuses everything else with a clear message', async () => {
    const backend = await load({ configured: false });
    await expect(backend.loadGarage('u1')).rejects.toThrow(/VITE_SUPABASE_URL/);
    await expect(backend.saveGarage('u1', {})).rejects.toThrow(/not configured/);
    await expect(backend.sendLoginLink('a@b.c')).rejects.toThrow(/not configured/);
    expect(lib.created).toEqual([]);
  });
});

describe('the client', () => {
  it('is created once, with the configured URL and key, and only when first needed', async () => {
    const backend = await load();
    expect(lib.created).toEqual([]);
    await backend.currentUser();
    await backend.loadGarage('u1');
    await backend.signOut();
    expect(lib.created).toEqual([[URL_, 'sb_publishable_test']]);
  });
});

describe('signing in', () => {
  it('currentUser returns the user of the session, or null', async () => {
    const backend = await load();
    lib.result.getSession = { data: { session: { user: { id: 'u1', email: 'me@example.com' } } } };
    expect(await backend.currentUser()).toEqual({ id: 'u1', email: 'me@example.com' });
    lib.result.getSession = { data: { session: null } };
    expect(await backend.currentUser()).toBeNull();
  });

  it('sendLoginLink asks for a link back to this page', async () => {
    const backend = await load();
    await backend.sendLoginLink('me@example.com');
    expect(lib.calls).toContainEqual(['signInWithOtp', { email: 'me@example.com', options: { emailRedirectTo: 'https://garage.example/app/' } }]);
  });

  it('sendLoginLink passes on the error, for example a rate limit', async () => {
    const backend = await load();
    lib.result.signInWithOtp = { error: new Error('email rate limit exceeded') };
    await expect(backend.sendLoginLink('me@example.com')).rejects.toThrow('rate limit');
  });

  it('verifyCode checks an email code and returns the user', async () => {
    const backend = await load();
    lib.result.verifyOtp = { data: { user: { id: 'u1', email: 'me@example.com' } } };
    expect(await backend.verifyCode('me@example.com', '123456')).toEqual({ id: 'u1', email: 'me@example.com' });
    expect(lib.calls).toContainEqual(['verifyOtp', { email: 'me@example.com', token: '123456', type: 'email' }]);
  });

  it('verifyCode passes on a wrong or expired code as an error', async () => {
    const backend = await load();
    lib.result.verifyOtp = { error: new Error('Token has expired or is invalid') };
    await expect(backend.verifyCode('me@example.com', '000000')).rejects.toThrow('expired');
  });

  it('signOut signs out', async () => {
    const backend = await load();
    await backend.signOut();
    expect(lib.calls).toContainEqual(['signOut']);
  });
});

describe('the saved garage', () => {
  it('loads the row of one user', async () => {
    const backend = await load();
    lib.result.select = { data: { data: { version: 1 }, updated_at: 'x' } };
    expect(await backend.loadGarage('u1')).toEqual({ data: { version: 1 }, updated_at: 'x' });
    expect(lib.calls).toContainEqual(['select', 'garages', 'data, updated_at', 'user_id', 'u1']);
  });

  it('returns null when there is no row yet, and throws on an error', async () => {
    const backend = await load();
    lib.result.select = { data: null };
    expect(await backend.loadGarage('u1')).toBeNull();
    lib.result.select = { error: new Error('denied') };
    await expect(backend.loadGarage('u1')).rejects.toThrow('denied');
  });

  it('saves the whole garage as one row for the user, with a timestamp', async () => {
    const backend = await load();
    await backend.saveGarage('u1', { version: 1, bikes: [] });
    const [, table, row] = lib.calls.find(c => c[0] === 'upsert');
    expect(table).toBe('garages');
    expect(row).toMatchObject({ user_id: 'u1', data: { version: 1, bikes: [] } });
    expect(new Date(row.updated_at).toISOString()).toBe(row.updated_at);
  });

  it('throws when saving fails', async () => {
    const backend = await load();
    lib.result.upsert = { error: new Error('denied') };
    await expect(backend.saveGarage('u1', {})).rejects.toThrow('denied');
  });
});

describe('uploading pictures', () => {
  it.each([
    [PNG, 'png', 'image/png'],
    [WEBP, 'webp', 'image/webp'],
    [JPEG, 'jpg', 'image/jpeg'],
  ])('puts a picture in the user\'s own folder with the right extension (%s)', async (dataUrl, ext, type) => {
    const backend = await load();
    const url = await backend.uploadImage('u1', dataUrl);

    const [, bucket, path, contentType, options] = lib.calls.find(c => c[0] === 'upload');
    expect(bucket).toBe('images');
    expect(path).toMatch(new RegExp(`^u1/[0-9a-f-]{36}\\.${ext}$`));
    expect(contentType).toBe(type);
    expect(options).toEqual({ contentType: type, cacheControl: '31536000' });
    expect(url).toBe(`${URL_}/storage/v1/object/public/images/${path}`);
  });

  it('uses a new name every time', async () => {
    const backend = await load();
    const a = await backend.uploadImage('u1', PNG);
    const b = await backend.uploadImage('u1', PNG);
    expect(a).not.toBe(b);
  });

  it('throws when the upload fails', async () => {
    const backend = await load();
    lib.result.upload = { error: new Error('too large') };
    await expect(backend.uploadImage('u1', PNG)).rejects.toThrow('too large');
  });
});

describe('removing pictures', () => {
  const own = path => `${URL_}/storage/v1/object/public/images/${path}`;
  const removed = () => lib.calls.filter(c => c[0] === 'remove');

  it('removes a picture in the user\'s own folder', async () => {
    const backend = await load();
    await backend.removeImage('u1', own('u1/abc.webp'));
    expect(removed()).toEqual([['remove', 'images', ['u1/abc.webp']]]);
  });

  it('decodes the path', async () => {
    const backend = await load();
    await backend.removeImage('u1', own('u1/my%20picture.webp'));
    expect(removed()).toEqual([['remove', 'images', ['u1/my picture.webp']]]);
  });

  it.each([
    ['a picture that ships with the site', 'img/inflite.webp'],
    ['a picture from another site', 'https://evil.example/u1/x.png'],
    ['another user\'s picture', own('u2/abc.webp')],
    ['a folder that only starts like the user id', own('u10/abc.webp')],
    ['a path that steps out of the folder', own('u1/../u2/abc.webp')],
    ['an encoded path that steps out of the folder', own('u1/%2E%2E/u2/abc.webp')],
    ['a broken encoding', own('u1/%E0%A4%A.webp')],
    ['nothing', undefined],
    ['an empty text', ''],
  ])('leaves %s alone', async (_name, url) => {
    const backend = await load();
    await backend.removeImage('u1', url);
    expect(removed()).toEqual([]);
  });
});
