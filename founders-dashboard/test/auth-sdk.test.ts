import { afterEach, expect, it, vi } from 'vitest';
import { createBeviApi, stopAutoRefresh } from '@bevi/api';
import type { Session } from '@bevi/shared';
import { dashboardStorage } from '../src/storage';

/** Same-origin BroadcastChannel transport; auth/session behavior is the real installed SDK. */
class TestChannel {
  static channels = new Set<TestChannel>();
  listeners: ((event: { data: unknown }) => void)[] = [];
  constructor(readonly name: string) { TestChannel.channels.add(this); }
  addEventListener(_event: string, callback: (event: { data: unknown }) => void) { this.listeners.push(callback); }
  postMessage(data: unknown) {
    for (const channel of TestChannel.channels) if (channel !== this && channel.name === this.name) {
      queueMicrotask(() => { for (const callback of channel.listeners) callback({ data }); });
    }
  }
  close() { this.listeners = []; TestChannel.channels.delete(this); }
}
class TabStorage implements Storage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}
afterEach(() => { stopAutoRefresh(); for (const channel of [...TestChannel.channels]) channel.close(); vi.unstubAllGlobals(); });

it('keeps real SDK auth notifications and credentials aligned across tabs, reloads and copied tab storage', async () => {
  vi.stubGlobal('BroadcastChannel', TestChannel);
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/token?grant_type=password')) {
      const body = JSON.parse(String(init?.body)) as { email: string };
      const handle = body.email.split('@')[0]!;
      const user = { id: `fixture-${handle}`, email: body.email, aud: 'authenticated', role: 'authenticated', created_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {} };
      return new Response(JSON.stringify({ access_token: 'header.payload.signature', token_type: 'bearer', expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `fixture-refresh-${handle}`, user }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('/logout')) return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    throw new Error('Unexpected request in the no-network SDK test');
  });
  vi.stubGlobal('fetch', fetch);
  async function tab(storage: Storage) {
    const auth = dashboardStorage(storage);
    const api = createBeviApi({ url: 'https://fixture.supabase.co', publishableKey: ['sb', 'publishable', 'fixture'].join('_'), authStorage: auth.adapter, authStorageKey: auth.storageKey });
    await api.getSession(); stopAutoRefresh();
    const heard: (Session | null)[] = [];
    api.onAuthChange(session => { heard.push(session); });
    return { api, auth, heard };
  }
  const storageA = new TabStorage(), storageB = new TabStorage();
  const a = await tab(storageA), b = await tab(storageB);
  expect(a.auth.storageKey).not.toBe(b.auth.storageKey);
  const founder = await a.api.signIn({ username: 'founder', password: 'synthetic-password' });
  const member = await b.api.signIn({ username: 'member', password: 'synthetic-password' });
  await Promise.resolve();
  expect(a.heard.at(-1)).toEqual(founder);
  expect(await a.api.getSession()).toEqual(founder);
  expect(b.heard.at(-1)).toEqual(member);
  expect(await b.api.getSession()).toEqual(member);
  expect(new Set([...TestChannel.channels].map(c => c.name)).size).toBe(2);

  // Browsers may copy sessionStorage into a new tab. A persisted channel ID would
  // collide; this new page key must differ while still finding the saved session.
  const storageC = new TabStorage(); storageC.data = new Map(storageB.data);
  const c = await tab(storageC);
  expect(c.auth.storageKey).not.toBe(b.auth.storageKey);
  expect(await c.api.getSession()).toEqual(member);
  await c.api.signIn({ username: 'founder', password: 'synthetic-password' });
  expect(b.heard.at(-1)).toEqual(member);
  expect(await b.api.getSession()).toEqual(member);
  await a.api.signOut();
  expect(await a.api.getSession()).toBeNull();
  expect(b.heard.at(-1)).toEqual(member);
  expect(await b.api.getSession()).toEqual(member);
  expect(await c.api.getSession()).toEqual(founder);
  expect(fetch).toHaveBeenCalled();
});
