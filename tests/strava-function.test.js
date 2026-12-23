// The server function, against a stand-in for Strava. Nothing touches the network.
import { beforeEach, describe, expect, it } from 'vitest';
import { createHandler, toActivity } from '../supabase/functions/strava/handler.js';

const NOW = Date.UTC(2026, 11, 23, 12);
const hour = 3600000;
let rows, requests, replies, handler;

const tokens = (over = {}) => ({
  access_token: 'new-access', refresh_token: 'new-refresh', expires_at: (NOW + 6 * hour) / 1000,
  scope: 'read activity:read_all profile:read_all', athlete: { id: 77 }, ...over,
});
const row = (over = {}) => ({
  user_id: 'u1', athlete_id: 77, access_token: 'old-access', refresh_token: 'old-refresh',
  expires_at: new Date(NOW + hour).toISOString(), ...over,
});
const post = async (body, token = 'jwt-u1') => {
  const response = await handler(new Request('https://x.test/strava', {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  }));
  return { status: response.status, body: await response.json() };
};

beforeEach(() => {
  rows = new Map();
  requests = [];
  replies = {
    '/oauth/token': () => [200, tokens()],
    '/oauth/revoke': () => [200, null],
    '/api/v3/athlete': () => [200, { bikes: [{ id: 'b1', name: 'Inflite' }, { id: 'b2', name: 'Old', retired: true }], shoes: [{ id: 'g1', name: 'Superblast' }] }],
    '/api/v3/athlete/activities': () => [200, []],
  };
  handler = createHandler({
    clientId: '1', clientSecret: 'secret', now: () => NOW,
    userId: async token => (token.startsWith('jwt-') ? token.slice(4) : null),
    db: {
      get: async id => rows.get(id) ?? null,
      save: async r => void rows.set(r.user_id, r),
      remove: async id => void rows.delete(id),
    },
    fetch: async (url, options = {}) => {
      const u = new URL(url);
      requests.push({ path: u.pathname, params: u.searchParams, body: options.body, headers: options.headers });
      const [status, body] = replies[u.pathname](u.searchParams, options);
      return new Response(body === null ? null : JSON.stringify(body), { status });
    },
  });
});

describe('access', () => {
  it('refuses calls without a signed-in user, and unknown actions', async () => {
    expect(await post({ action: 'sync' }, 'nope')).toEqual({ status: 401, body: { error: 'signed_out' } });
    expect((await post({ action: 'constructor' })).body).toEqual({ error: 'invalid_request' });
    expect(requests).toEqual([]);
  });

  it('answers the browser\'s permission check', async () => {
    const response = await handler(new Request('https://x.test/strava', { method: 'OPTIONS' }));
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('authorization');
  });

  it('never sends tokens or the secret to the browser', async () => {
    const answers = [await post({ action: 'connect', code: 'c' }), await post({ action: 'sync', from: '2026-12-20T00:00:00.000Z' }), await post({ action: 'disconnect' })];
    expect(JSON.stringify(answers)).not.toMatch(/access|refresh|secret/);
  });
});

describe('connect', () => {
  it('stores the tokens for the user', async () => {
    expect((await post({ action: 'connect', code: 'c' })).body).toEqual({ connected: true });
    expect(rows.get('u1')).toMatchObject({ athlete_id: 77, refresh_token: 'new-refresh' });
  });

  it('gives the access back when a permission was unticked', async () => {
    replies['/oauth/token'] = () => [200, tokens({ scope: 'read activity:read' })];
    expect((await post({ action: 'connect', code: 'c' })).body).toEqual({ error: 'missing_scope' });
    expect(requests.at(-1).path).toBe('/oauth/revoke');
    expect(rows.size).toBe(0);
  });
});

describe('sync', () => {
  const sync = () => post({ action: 'sync', from: '2026-12-20T00:00:00.000Z' });
  beforeEach(() => rows.set('u1', row()));

  it('reads every page and answers with rides, runs and gear in use', async () => {
    const ride = { id: 1, sport_type: 'GravelRide', start_date: '2026-12-21T08:00:00Z', distance: 40123.4, moving_time: 3600, name: 'Loop', gear_id: 'b1' };
    const pages = [[ride, { ...ride, id: 2, sport_type: 'Swim' }], [{ ...ride, id: 3, sport_type: 'TrailRun', gear_id: null }], []];
    replies['/api/v3/athlete/activities'] = p => [200, pages[p.get('page') - 1]];
    const { body } = await sync();
    expect(body.activities.map(a => [a.externalId, a.kind, a.gearId])).toEqual([['1', 'ride', 'b1'], ['3', 'run', null]]);
    expect(body.activities[0]).toMatchObject({ km: 40.123, minutes: 60, date: '2026-12-21T08:00:00.000Z' });
    expect(body.gear).toEqual([{ id: 'b1', name: 'Inflite' }, { id: 'g1', name: 'Superblast' }]);
    expect(requests[0].headers.Authorization).toBe('Bearer old-access');
  });

  it('renews an old token and keeps the new refresh token', async () => {
    rows.set('u1', row({ expires_at: new Date(NOW).toISOString() }));
    expect((await sync()).status).toBe(200);
    expect(rows.get('u1').refresh_token).toBe('new-refresh');
    expect(requests.at(-1).headers.Authorization).toBe('Bearer new-access');
  });

  it('uses the token that another tab has just renewed', async () => {
    rows.set('u1', row({ expires_at: new Date(NOW).toISOString() }));
    replies['/oauth/token'] = () => {
      rows.set('u1', row({ access_token: 'other-tab', refresh_token: 'other' }));
      return [400, { errors: [{ resource: 'RefreshToken' }] }];
    };
    expect((await sync()).status).toBe(200);
    expect(requests.at(-1).headers.Authorization).toBe('Bearer other-tab');
  });

  it('forgets a user who removed the app on Strava', async () => {
    replies['/api/v3/athlete/activities'] = () => [401, {}];
    expect((await sync()).body).toEqual({ error: 'not_connected' });
    expect(rows.size).toBe(0);
    expect((await sync()).body).toEqual({ error: 'not_connected' });
  });

  it.each([
    ['our own secret is wrong', '/oauth/token', 401, { errors: [{ resource: 'Application' }] }, 'unavailable'],
    ['Strava is down', '/oauth/token', 503, {}, 'unavailable'],
    ['there are too many requests', '/api/v3/athlete/activities', 429, {}, 'rate_limited'],
    ['the subscription is missing', '/api/v3/athlete/activities', 403, {}, 'refused'],
  ])('disconnects nobody when %s', async (_name, path, status, body, error) => {
    rows.set('u1', row({ expires_at: new Date(NOW).toISOString() }));
    replies[path] = () => [status, body];
    expect((await sync()).body).toEqual({ error });
    expect(rows.size).toBe(1);
  });
});

describe('disconnect', () => {
  it('takes back the access and deletes the tokens', async () => {
    rows.set('u1', row());
    expect((await post({ action: 'disconnect' })).body).toEqual({ connected: false });
    expect(String(requests[0].body)).toBe('token=old-refresh');
    expect(rows.size).toBe(0);
  });

  it('keeps the tokens when Strava does not answer, so it can be tried again', async () => {
    rows.set('u1', row());
    replies['/oauth/revoke'] = () => [503, null];
    expect((await post({ action: 'disconnect' })).body).toEqual({ error: 'unavailable' });
    expect(rows.size).toBe(1);
  });
});

it('ignores sports without a bike or shoes', () => {
  for (const sport_type of ['Swim', 'Walk', 'WeightTraining', undefined]) expect(toActivity({ sport_type })).toBeNull();
});
