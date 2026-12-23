import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // The app uses top-level await in src/main.js.
    target: 'es2022',
  },
  test: {
    environment: 'node',
    // Tests never talk to a real Supabase project, whatever is in .env.local.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', VITE_STRAVA_CLIENT_ID: '' },
    include: ['tests/**/*.test.js'],
  },
});
