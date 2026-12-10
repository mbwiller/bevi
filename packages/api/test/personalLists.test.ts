import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createRankingsApi } from '../src/rankings';
import { createWantToTryApi } from '../src/wantToTry';
import { encodeCursor } from '../src/paging';
import { readPersonalWindow } from '../src/personalLists';
import type { SnapshotCache } from '../src/snapshot';

const bev = { id: 'b', name: 'Cold Brew', brand: 'Brand', flavor: 'Vanilla', category_id: 'coffee', photo_path: null,
  price_tier: 1, price_estimated: false, bev_stats: null, bev_icons: null };
const rank = { id: 'r', user_id: 'me', bev_id: 'b', bucket: 3, position: 0, score: 8,
  ranked_at: '2026-12-07T00:00:00Z', updated_at: '2026-12-07T00:00:00Z', note: null, bevs: bev };
const saved = { created_at: '2026-12-07T00:00:00Z', source_user_id: null, bevs: bev };

function client(rows: unknown[], error: unknown = null, user: string | null = 'me') {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const signals: AbortSignal[] = [];
  const c = {
    auth: { getUser: async () => ({ data: { user: user ? { id: user } : null }, error: null }) },
    rpc(name: string, args: Record<string, unknown>) {
      calls.push([name, args]);
      const answer = { data: name === 'get_bev_locations' ? [] : rows, error };
      const request = { abortSignal(signal: AbortSignal) { signals.push(signal); return request; },
        then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) { return Promise.resolve(answer).then(ok, bad); } };
      return request;
    },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  } as unknown as SupabaseClient;
  return { c, calls, signals };
}
const snapshots = { invalidate() {} } as unknown as SnapshotCache;

describe('personal-list read windows (#357)', () => {
  it('sends text, bucket, category, sort and offset together before the bounded read', async () => {
    const { c, calls, signals } = client([rank, { ...rank, id: 'r2' }]);
    const signal = new AbortController().signal;
    const page = await createRankingsApi(c, snapshots).listMine({ query: '  Vanilla,%  ', categoryId: 'coffee',
      bucket: 'LOVED', sort: 'recent', page: { limit: 1, cursor: encodeCursor({ offset: 55 }) }, signal });
    expect(calls[0]).toEqual(['list_my_rankings_search', { p_query: 'Vanilla,%', p_category_id: 'coffee',
      p_bucket: 3, p_sort: 'recent', p_offset: 55, p_limit: 2 }]);
    expect(signals).toEqual([signal]);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe(encodeCursor({ offset: 56 }));
    expect(calls[1]).toEqual(['get_bev_locations', { p_user_ids: ['me'], p_bev_ids: ['b'] }]);
  });
  it('filters Want to Try before the read window and ends a full final page', async () => {
    const { c, calls } = client([saved]);
    const page = await createWantToTryApi(c).list({ query: 'Brand', categoryId: 'coffee', limit: 1 });
    expect(calls[0]).toEqual(['list_want_to_try_search', { p_query: 'Brand', p_category_id: 'coffee', p_offset: 0, p_limit: 2 }]);
    expect(page.items[0]?.bev.name).toBe('Cold Brew');
    expect(page.nextCursor).toBeNull();
  });
  it('does not fall back to an unsearched list when the backend lacks search', async () => {
    const { c } = client([], { code: 'PGRST202', message: 'missing RPC' });
    await expect(createWantToTryApi(c).list({ query: 'coffee' })).rejects.toBeDefined();
    await expect(createRankingsApi(c, snapshots).listMine({ query: 'coffee' })).rejects.toBeDefined();
  });
  it('permits legacy reads only when no search was requested', async () => {
    const { c } = client([], { code: 'PGRST202', message: 'missing RPC' });
    expect(await readPersonalWindow(c, 'missing', {}, {}, true)).toBeNull();
  });
  it.each([-1, '55', 1.5])('restarts a forged offset %s', async (offset) => {
    const { c, calls } = client([]);
    await readPersonalWindow(c, 'read', {}, { cursor: encodeCursor({ offset }) }, false);
    expect(calls[0]?.[1].p_offset).toBe(0);
  });
  it('rejects long input before requesting data', async () => {
    const { c, calls } = client([]);
    await expect(createWantToTryApi(c).list({ query: 'x'.repeat(201) })).rejects.toMatchObject({ code: 'validation' });
    expect(calls).toEqual([]);
  });
  it('requires authentication', async () => {
    const { c, calls } = client([], null, null);
    await expect(createWantToTryApi(c).list({ query: 'coffee' })).rejects.toMatchObject({ code: 'unauthorized' });
    expect(calls).toEqual([]);
  });
});
