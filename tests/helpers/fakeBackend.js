// An in-memory stand-in for the backend (src/api/index.js): same interface, no network.
// It keeps saved garages and uploaded pictures in memory and records every call in `calls`.

/** @param {object} overrides  Replace any method, or set `user` (what currentUser resolves to) and `enabled`. */
export function createFakeBackend(overrides = {}) {
  const garages = new Map(); // userId -> { data, updated_at }
  const images = new Map(); // url -> data URL
  const calls = [];
  const fake = {
    enabled: true,
    user: null,
    calls,
    garages,
    images,
    currentUser: async () => fake.user,
    sendLoginLink: async email => void calls.push(['sendLoginLink', email]),
    verifyCode: async (email, code) => {
      calls.push(['verifyCode', email, code]);
      return fake.user ?? { id: 'u1', email };
    },
    signOut: async () => void calls.push(['signOut']),
    loadGarage: async userId => {
      calls.push(['loadGarage', userId]);
      return garages.get(userId) ?? null;
    },
    saveGarage: async (userId, garage) => {
      calls.push(['saveGarage', userId]);
      garages.set(userId, { data: JSON.parse(JSON.stringify(garage)), updated_at: '2025-06-10T13:00:00.000Z' });
    },
    uploadImage: async (userId, dataUrl) => {
      calls.push(['uploadImage', userId]);
      const url = `https://example.supabase.co/storage/v1/object/public/images/${userId}/picture-${images.size + 1}.webp`;
      images.set(url, dataUrl);
      return url;
    },
    removeImage: async (userId, url) => {
      calls.push(['removeImage', userId, url]);
      images.delete(url);
    },
    strava: async (action, params) => {
      calls.push(['strava', action, params]);
      return action === 'sync' ? { activities: [], gear: [] } : {};
    },
    ...overrides,
  };
  return fake;
}
