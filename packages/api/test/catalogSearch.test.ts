import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createBevsApi } from '../src/bevs';
import { decodeCursor, encodeCursor } from '../src/paging';
import type { SnapshotCache } from '../src/snapshot';

const id = (i: number) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const rows = Array.from({ length: 61 }, (_, i) => ({
  id: id(i + 1), name: `Paging drink ${i + 1}`, brand: 'Paging', flavor: null,
  category_id: 'soda', photo_path: null, thumb_path: null, icon_path: null,
  price_tier: 1, price_estimated: false, rating_count: 0, avg_score: null, bayes_score: null,
  is_ranked: i === 0, in_want_to_try: i === 1,
}));

function setup(options: { rows?: typeof rows; user?: string | null; error?: unknown } = {}) {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const signals: AbortSignal[] = [];
  const data = options.rows ?? rows;
  const client = {
    auth: { getUser: async () => ({ data: { user: options.user === null ? null : { id: options.user ?? 'me' } }, error: null }) },
    rpc(name: string, args: Record<string, unknown>) {
      calls.push([name, args]);
      const offset = Number(args.p_offset ?? 0);
      const selected = name === 'get_bev_viewer_states'
        ? data.filter(r => (args.p_bev_ids as string[]).includes(r.id)).map(r => ({ bev_id: r.id, is_ranked: r.is_ranked, in_want_to_try: r.in_want_to_try }))
        : data.slice(offset, offset + Number(args.p_limit));
      const answer = { data: selected, error: options.error ?? null };
      const request = {
        abortSignal(signal: AbortSignal) { signals.push(signal); return request; },
        then(ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) { return Promise.resolve(answer).then(ok, fail); },
      };
      return request;
    },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  } as unknown as SupabaseClient;
  return { api: createBevsApi(client, {} as SnapshotCache), calls, signals };
}

describe('catalog search pages (#389)', () => {
  it('traverses 61 matches as 25, 25, 11 with a real continuation cursor', async () => {
    const { api, calls } = setup();
    const first = await api.search({ q: '  Paging   DRINK  ', limit: 25 });
    expect(first.items).toHaveLength(25);
    expect(first.nextCursor).not.toBeNull();
    const second = await api.search({ q: 'paging drink', limit: 25, cursor: first.nextCursor! });
    const third = await api.search({ q: 'paging drink', limit: 25, cursor: second.nextCursor! });
    expect([first.items.length, second.items.length, third.items.length]).toEqual([25, 25, 11]);
    expect(third.nextCursor).toBeNull();
    expect([...first.items, ...second.items, ...third.items].map(r => r.id)).toEqual(rows.map(r => r.id));
    expect(calls.map(c => c[0])).toEqual(['search_bevs_page', 'search_bevs_page', 'search_bevs_page']);
    expect(calls.map(c => c[1].p_offset)).toEqual([0, 25, 50]);
    expect(calls.every(c => c[1].p_limit === 26)).toBe(true);
  });

  it('includes viewer state and passes cancellation to the single page request', async () => {
    const { api, calls, signals } = setup();
    const signal = new AbortController().signal;
    const page = await api.search({ q: 'paging', limit: 2, signal });
    expect(page.items[0]).toMatchObject({ isRanked: true, inWantToTry: false });
    expect(page.items[1]).toMatchObject({ isRanked: false, inWantToTry: true });
    expect(signals).toEqual([signal]);
    expect(calls).toHaveLength(1);
  });

  it('terminates an exactly-full final page and clamps a large page size', async () => {
    const { api, calls } = setup({ rows: rows.slice(0, 25) });
    expect((await api.search({ q: 'paging', limit: 25 })).nextCursor).toBeNull();
    await api.search({ q: 'paging', limit: 10_000 });
    expect(calls[1]?.[1].p_limit).toBe(51);
  });

  it('rejects forged and cross-search cursors before requesting a page', async () => {
    const { api, calls } = setup();
    const first = await api.search({ q: 'paging', limit: 25 });
    const token = decodeCursor<Record<string, unknown>>(first.nextCursor)!;
    const bad = ['not-base64', encodeCursor(null), encodeCursor({ ...token, offset: -1 }),
      encodeCursor({ ...token, offset: 1.5 }), encodeCursor({ ...token, offset: 2 ** 32 }),
      encodeCursor({ ...token, v: 999 })];
    for (const cursor of bad) await expect(api.search({ q: 'paging', limit: 25, cursor })).rejects.toMatchObject({ code: 'validation' });
    for (const params of [{ q: 'other', limit: 25 }, { q: 'paging', limit: 24 }, { q: 'paging', categoryId: 'coffee' as const, limit: 25 }]) {
      await expect(api.search({ ...params, cursor: first.nextCursor! })).rejects.toMatchObject({ code: 'validation' });
    }
    expect(calls).toHaveLength(1);
  });

  it('rejects long queries, requires a user, and reports failures from the legacy matcher too', async () => {
    const { api, calls } = setup();
    await expect(api.search({ q: 'x'.repeat(201) })).rejects.toMatchObject({ code: 'validation' });
    expect(calls).toHaveLength(0);
    await expect(setup({ user: null }).api.search({ q: 'paging' })).rejects.toMatchObject({ code: 'unauthorized' });
    const missing = setup({ error: { code: 'PGRST202', message: 'missing RPC' } });
    await expect(missing.api.search({ q: 'paging' })).rejects.toBeDefined();
    expect(missing.calls.map(c => c[0])).toEqual(['search_bevs_page', 'search_bevs']);
  });

  it('batch-reads only requested viewer states, deduplicates IDs and bounds the request', async () => {
    const { api, calls, signals } = setup();
    const signal = new AbortController().signal;
    expect(await api.getViewerStates!([id(1), id(1), id(2)], signal)).toEqual([
      { bevId: id(1), isRanked: true, inWantToTry: false }, { bevId: id(2), isRanked: false, inWantToTry: true },
    ]);
    expect(calls[0]).toEqual(['get_bev_viewer_states', { p_bev_ids: [id(1), id(2)] }]);
    expect(signals).toEqual([signal]);
    expect(await api.getViewerStates!([])).toEqual([]);
    await expect(api.getViewerStates!(rows.map(r => r.id))).rejects.toMatchObject({ code: 'validation' });
    await expect(api.getViewerStates!(['not-an-id'])).rejects.toMatchObject({ code: 'validation' });
    await expect(setup({ user: null }).api.getViewerStates!([])).rejects.toMatchObject({ code: 'unauthorized' });
    expect(calls).toHaveLength(1);
  });
});
