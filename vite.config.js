import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // The app uses top-level await in src/app.js.
    target: 'es2022',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
