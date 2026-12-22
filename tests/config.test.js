import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadCloud() {
  vi.resetModules();
  return import('../src/api/supabase.js');
}

describe('Supabase configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is disabled when the environment variables are empty', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    expect((await loadCloud()).enabled).toBe(false);
  });

  it('is disabled when only one variable is set', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    expect((await loadCloud()).enabled).toBe(false);
  });

  it('is enabled when both variables are set', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    expect((await loadCloud()).enabled).toBe(true);
  });
});
