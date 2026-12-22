import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // The app uses top-level await in src/main.js.
    target: 'es2022',
  },
  test: {
    environment: 'node',
    // Tests never talk to a real Supabase project, whatever is in .env.local.
    env: { VITE_SUPABASE_URL: 'https://dptsswlvvwazgpyxwxwy.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_DxGOKT9jQLPDxJA-Ce2QSw_edPhUdno' },
    include: ['tests/**/*.test.js'],
  },
});
