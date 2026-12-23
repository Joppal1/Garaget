// The server function that talks to Strava. It holds the client secret and the users' tokens.
// The logic is in handler.js, which is tested without Supabase or Strava.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHandler } from './handler.js';

const env = (name: string) => Deno.env.get(name) ?? '';
const secretKeys = env('SUPABASE_SECRET_KEYS');
const key = (secretKeys && JSON.parse(secretKeys).default) || env('SUPABASE_SERVICE_ROLE_KEY');
const admin = createClient(env('SUPABASE_URL'), key, { auth: { persistSession: false, autoRefreshToken: false } });

const must = <T>({ data, error }: { data: T; error: unknown }) => {
  if (error) throw error;
  return data;
};
const accounts = () => admin.from('strava_accounts');

Deno.serve(createHandler({
  clientId: env('STRAVA_CLIENT_ID'),
  clientSecret: env('STRAVA_CLIENT_SECRET'),
  apiUrl: env('STRAVA_API_URL') || undefined,
  async userId(token: string) {
    const { data, error } = await admin.auth.getUser(token);
    return error ? null : data.user.id;
  },
  db: {
    get: async (userId: string) => must(await accounts().select('*').eq('user_id', userId).maybeSingle()),
    async save(row: Record<string, unknown>) {
      // A Strava account belongs to one garage at a time. Connecting it again moves it.
      must(await accounts().delete().eq('athlete_id', row.athlete_id).neq('user_id', row.user_id));
      must(await accounts().upsert({ ...row, updated_at: new Date().toISOString() }));
    },
    remove: async (userId: string) => must(await accounts().delete().eq('user_id', userId)),
  },
}));
