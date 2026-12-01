// Runs against a real local Supabase stack (`supabase start`), not mocks --
// milestone 1.1's "vitest harness with seeded users". Skipped entirely when
// SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY aren't set, which is every run in
// this environment (no Docker/supabase CLI here -- see the PR description);
// CI's `db` job sets them from `supabase status` before this runs.
import { describe, expect, it } from 'vitest';
import { createBeviApi } from '../src/index.ts';
import type { AuthStorageAdapter } from '../src/client.ts';
import { randomTestUsername } from './testUsername.ts';

const url = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

function memoryStorage(): AuthStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: (key) => void store.delete(key),
  };
}

describe.skipIf(!url || !publishableKey)('auth, against a live local stack', () => {
  it('signs up, is signed in, signs out, and the account can be deleted', async () => {
    const api = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: memoryStorage() });
    const username = randomTestUsername();

    const signedUp = await api.signUp({ username, password: 'correct-horse-battery-staple' });
    expect(signedUp.handle).toBe(username);

    const session = await api.getSession();
    expect(session?.userId).toBe(signedUp.userId);

    await api.signOut();
    expect(await api.getSession()).toBeNull();

    await api.signIn({ username, password: 'correct-horse-battery-staple' });
    await api.deleteAccount();
    expect(await api.getSession()).toBeNull();
  });

  it('signs up with no invite code, and ignores one an old caller still sends', async () => {
    const api = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: memoryStorage() });
    const fresh = await api.signUp({ username: randomTestUsername(), password: 'correct-horse-battery-staple' });
    expect(fresh.userId).toBeTruthy();
    await api.deleteAccount();

    const legacy = await api.signUp({ username: randomTestUsername(), password: 'correct-horse-battery-staple', inviteCode: 'wrong-code' });
    expect(legacy.userId).toBeTruthy();
    await api.deleteAccount();
  });

  it('rejects a taken username as conflict, not a generic error', async () => {
    const api = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: memoryStorage() });
    const username = randomTestUsername();
    await api.signUp({ username, password: 'correct-horse-battery-staple' });
    await api.signOut();
    const other = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: memoryStorage() });
    await expect(other.signUp({ username, password: 'correct-horse-battery-staple' })).rejects.toMatchObject({ code: 'conflict' });
    await api.signIn({ username, password: 'correct-horse-battery-staple' });
    await api.deleteAccount();
  });
});
