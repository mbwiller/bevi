import { describe, expect, it } from 'vitest';
import { publicConfig, contentPolicy } from '../scripts/config.mjs';
import { dashboardStorage } from '../src/storage';

describe('public-only build configuration', () => {
  const env = { PUBLIC_SUPABASE_URL: 'https://ci-placeholder.supabase.co', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ci' };
  it('projects only public values, never unrelated secrets', () => {
    expect(publicConfig({ ...env, SUPABASE_SERVICE_ROLE_KEY: 'unrelated-private-value' })).toEqual({ url: env.PUBLIC_SUPABASE_URL, publishableKey: env.PUBLIC_SUPABASE_PUBLISHABLE_KEY });
    expect(contentPolicy(env.PUBLIC_SUPABASE_URL)).toContain(`connect-src 'self' ${env.PUBLIC_SUPABASE_URL}`);
    expect(contentPolicy(env.PUBLIC_SUPABASE_URL)).not.toContain('unsafe-inline');
  });
  it('rejects privileged or unrecognized keys without including them in an error', () => {
    const serviceJwt = ['header', btoa(JSON.stringify({ role: 'service_role' })).replace(/=/g, ''), 'signature'].join('.');
    for (const key of ['sb_secret_synthetic_fixture', serviceJwt, 'unrecognized-key', '', 'sb_publishable_replace_me']) {
      expect(() => publicConfig({ ...env, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key })).toThrow('publishable or legacy anon');
      try { publicConfig({ ...env, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key }); } catch (error) { if (key) expect(String(error)).not.toContain(key); }
    }
  });
  it('allows legacy anon and local HTTP, but never remote HTTP or URL credentials', () => {
    const key = ['header', btoa(JSON.stringify({ role: 'anon' })).replace(/=/g, ''), 'signature'].join('.');
    expect(publicConfig({ ...env, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key }).publishableKey).toBe(key);
    expect(publicConfig({ ...env, PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321' }).url).toBe('http://127.0.0.1:54321');
    for (const url of ['http://bevi.example', 'https://user:password@bevi.example', 'https://bevi.example/?token=value', 'https://bevi.example/anything']) expect(() => publicConfig({ ...env, PUBLIC_SUPABASE_URL: url })).toThrow();
  });
});
describe('tab-scoped storage', () => {
  it('isolates dashboard auth and clears only its own keys', async () => {
    sessionStorage.clear(); localStorage.clear();
    sessionStorage.setItem('unrelated', 'keep'); localStorage.setItem('session', 'app session');
    const auth = dashboardStorage(sessionStorage);
    expect(await auth.adapter.getItem('session')).toBeNull();
    await auth.adapter.setItem('session', 'dashboard session');
    expect(localStorage.getItem('session')).toBe('app session');
    auth.clear();
    expect(await auth.adapter.getItem('session')).toBeNull();
    expect(sessionStorage.getItem('unrelated')).toBe('keep');
  });
  it('supports a memory-only session when storage is blocked', async () => {
    const auth = dashboardStorage(null);
    await auth.adapter.setItem('session', 'temporary');
    expect(await auth.adapter.getItem('session')).toBe('temporary');
    auth.clear(); expect(await auth.adapter.getItem('session')).toBeNull();
  });
  it('preserves session and SDK suffixes across reloads without reusing the broadcast key', async () => {
    sessionStorage.clear();
    const first = dashboardStorage(sessionStorage);
    for (const suffix of ['', '-user', '-code-verifier']) await first.adapter.setItem(first.storageKey + suffix, `value${suffix}`);
    const reload = dashboardStorage(sessionStorage);
    expect(reload.storageKey).not.toBe(first.storageKey);
    for (const suffix of ['', '-user', '-code-verifier']) expect(await reload.adapter.getItem(reload.storageKey + suffix)).toBe(`value${suffix}`);
    reload.clear();
    for (const suffix of ['', '-user', '-code-verifier']) expect(await reload.adapter.getItem(reload.storageKey + suffix)).toBeNull();
  });
  it('cannot resurrect a removed credential from memory after another page clears tab storage', async () => {
    sessionStorage.clear();
    const page = dashboardStorage(sessionStorage);
    await page.adapter.setItem(page.storageKey, 'previous credential');
    const laterPage = dashboardStorage(sessionStorage);
    laterPage.clear();
    expect(await page.adapter.getItem(page.storageKey)).toBeNull();
    const ephemeral = dashboardStorage(null);
    await ephemeral.adapter.setItem(ephemeral.storageKey, 'memory only');
    ephemeral.forgetMemory();
    expect(await ephemeral.adapter.getItem(ephemeral.storageKey)).toBeNull();
  });
  it('remembers an explicit removal if browser storage later becomes unavailable', async () => {
    const values = new Map<string, string>(); let blocked = false;
    const storage: Storage = {
      getItem: key => { if (blocked) throw new Error('Storage blocked'); return values.get(key) ?? null; },
      setItem: (key, value) => { values.set(key, value); }, removeItem: key => { values.delete(key); },
      clear: () => values.clear(), key: index => [...values.keys()][index] ?? null, get length() { return values.size; },
    };
    const auth = dashboardStorage(storage);
    await auth.adapter.setItem(auth.storageKey, 'old credential');
    values.clear();
    expect(await auth.adapter.getItem(auth.storageKey)).toBeNull();
    blocked = true;
    expect(await auth.adapter.getItem(auth.storageKey)).toBeNull();
  });
});
