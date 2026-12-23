// Requests from the browser: { action: 'connect', code, scope } | { action: 'sync', from } | { action: 'disconnect' }.
// Answers with JSON, and { error: '<code>' } when something goes wrong (see strava.error.* in src/i18n).

const OAUTH = 'https://www.strava.com/oauth';
const PAGE_SIZE = 200;
const MAX_PAGES = 25;
const CORS = {
  'Access-Control-Allow-Origin': '*', // safe: every call needs the user's own token, no cookies are used
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

class Failure extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** The parts of a Strava activity that the garage needs, or null for sports without a bike or shoes. */
export function toActivity(a) {
  const sport = a.sport_type ?? a.type ?? '';
  const kind = /Ride$/.test(sport) ? 'ride' : /Run$/.test(sport) ? 'run' : null;
  if (!kind) return null;
  return {
    source: 'Strava',
    externalId: a.id_str ?? String(a.id),
    kind,
    date: new Date(a.start_date).toISOString(),
    km: Math.round(a.distance ?? 0) / 1000,
    minutes: a.moving_time ? Math.round(a.moving_time / 60) : null,
    title: a.name || null,
    gearId: a.gear_id || null,
  };
}

/** @param {object} deps  Settings, `userId(token)`, `db` ({ get, save, remove }) and, in tests, `fetch` and `now`. */
export function createHandler({
  clientId, clientSecret, apiUrl = 'https://www.strava.com/api/v3', userId, db, fetch = globalThis.fetch, now = Date.now,
}) {
  async function call(url, options) {
    let response;
    try {
      response = await fetch(url, options);
    } catch {
      throw new Failure('unavailable', 502);
    }
    if (response.status === 429) throw new Failure('rate_limited', 429);
    if (response.status >= 500) throw new Failure('unavailable', 502);
    return response;
  }

  const token = fields => call(`${OAUTH}/token`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...fields }),
  });

  const toRow = (user, athlete, t) => ({
    user_id: user, athlete_id: athlete, access_token: t.access_token, refresh_token: t.refresh_token,
    expires_at: new Date(t.expires_at * 1000).toISOString(),
  });

  async function revoke(accessToken) {
    const response = await call(`${OAUTH}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}` },
      body: new URLSearchParams({ token: accessToken }),
    });
    if (!response.ok) throw new Failure('unavailable', 502);
  }

  async function connect(user, { code, scope }) {
    if (typeof code !== 'string' || !code) throw new Failure('invalid_request');
    const response = await token({ code, grant_type: 'authorization_code' });
    if (!response.ok) throw new Failure('connect_failed');
    const t = await response.json();
    // The user can untick permissions on Strava's page. Without these two nothing works.
    const granted = String(t.scope ?? scope ?? '').split(/[\s,]+/);
    if (!granted.some(s => s.startsWith('activity:read')) || !granted.includes('profile:read_all')) {
      await revoke(t.access_token);
      throw new Failure('missing_scope');
    }
    await db.save(toRow(user, t.athlete.id, t));
    return { connected: true };
  }

  /** A valid access token. They last six hours, and each renewal may replace the refresh token. */
  async function accessToken(user) {
    const row = await db.get(user);
    if (!row) throw new Failure('not_connected', 409);
    if (new Date(row.expires_at).getTime() > now() + 5 * 60000) return row.access_token;
    const response = await token({ grant_type: 'refresh_token', refresh_token: row.refresh_token });
    if (response.ok) {
      const fresh = toRow(user, row.athlete_id, await response.json());
      await db.save(fresh);
      return fresh.access_token;
    }
    // Another tab may have renewed it at the same moment, which makes this refresh token invalid.
    const latest = await db.get(user);
    if (latest && latest.refresh_token !== row.refresh_token) return latest.access_token;
    if (await isWrongSecret(response)) throw new Failure('unavailable', 502);
    await db.remove(user); // the user has removed the app on Strava
    throw new Failure('not_connected', 409);
  }

  /** Strava blames the 'Application' when our own settings are wrong. Then nobody must be disconnected. */
  async function isWrongSecret(response) {
    const body = await response.json().catch(() => null);
    return !body || (body.errors ?? []).some(e => e.resource === 'Application');
  }

  async function sync(user, { from }) {
    const start = new Date(from).getTime();
    if (typeof from !== 'string' || isNaN(start)) throw new Failure('invalid_request');
    const headers = { Authorization: `Bearer ${await accessToken(user)}` };
    const get = async path => {
      const response = await call(`${apiUrl}${path}`, { headers });
      if (response.status === 401) {
        await db.remove(user);
        throw new Failure('not_connected', 409);
      }
      if (!response.ok) throw new Failure('refused', 502); // for example no Strava subscription
      return response.json();
    };

    const activities = [];
    for (let page = 1; ; page++) {
      if (page > MAX_PAGES) throw new Failure('too_many');
      const list = await get(`/athlete/activities?after=${Math.floor(start / 1000) - 1}&per_page=${PAGE_SIZE}&page=${page}`);
      activities.push(...list.map(toActivity).filter(Boolean));
      if (!list.length) break; // Strava says that a page can be short without being the last one
    }
    const athlete = await get('/athlete');
    const gear = [...(athlete.bikes ?? []), ...(athlete.shoes ?? [])]
      .filter(g => !g.retired)
      .map(g => ({ id: g.id, name: g.nickname || g.name || g.id }));
    return { activities, gear };
  }

  async function disconnect(user) {
    const row = await db.get(user);
    if (row) {
      await revoke(row.refresh_token);
      await db.remove(user);
    }
    return { connected: false };
  }

  const actions = { connect, sync, disconnect };

  return async request => {
    const answer = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
    if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    try {
      const user = await userId((request.headers.get('Authorization') ?? '').replace(/^Bearer /, ''));
      if (!user) throw new Failure('signed_out', 401);
      if (!clientId || !clientSecret) throw new Failure('not_configured', 500);
      const body = (await request.json().catch(() => null)) ?? {};
      if (!Object.hasOwn(actions, body.action)) throw new Failure('invalid_request');
      return answer(await actions[body.action](user, body));
    } catch (error) {
      if (error instanceof Failure) return answer({ error: error.code }, error.status);
      console.error(error?.message ?? 'Unknown error'); // never the whole error: it could contain tokens
      return answer({ error: 'unavailable' }, 500);
    }
  };
}
