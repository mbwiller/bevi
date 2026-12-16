import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createBevsApi } from '../src/bevs';
import type { SnapshotCache } from '../src/snapshot';

const row = { id: 'survivor', name: 'Cold brew', brand: null, flavor: null, category_id: 'coffee',
  photo_path: null, price_tier: 1, price_estimated: false, rating_count: 2, avg_score: 8, bayes_score: 7 };
function client(data: unknown[] = [row], error: unknown = null, user: string | null = 'me') {
  const calls: Array<[string, unknown]> = []; const signals: AbortSignal[] = [];
  const c = { auth: { getUser: async () => ({ data: { user: user ? { id: user } : null }, error: null }) },
    rpc(name: string, args: unknown) {
      calls.push([name, args]);
      const result = { data, error };
      const builder = { abortSignal(s: AbortSignal) { signals.push(s); return builder; },
        single: async () => ({ data: data[0] ?? null, error }),
        then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) { return Promise.resolve(result).then(ok, bad); } };
      return builder;
    }, storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  } as unknown as SupabaseClient;
  return { c, calls, signals };
}
const snapshots = { invalidate() {} } as unknown as SnapshotCache;
describe('catalog barcode lookup (#355)', () => {
  it('maps surviving catalog identities and passes cancellation', async () => {
    const { c, calls, signals } = client(); const signal = new AbortController().signal;
    expect(await createBevsApi(c, snapshots).lookupBarcode!(' 0123456789012 ', signal)).toEqual([
      expect.objectContaining({ id: 'survivor', name: 'Cold brew', bayesScore: 7 }),
    ]);
    expect(calls).toEqual([['lookup_bevs_barcode', { p_barcode: '0123456789012' }]]);
    expect(signals).toEqual([signal]);
  });
  it('does not invent a catalog match for unknown codes', async () => {
    expect(await createBevsApi(client([]).c, snapshots).lookupBarcode!('12345678')).toEqual([]);
  });
  it('rejects unsupported codes before a request', async () => {
    const { c, calls } = client();
    await expect(createBevsApi(c, snapshots).lookupBarcode!('123')).rejects.toMatchObject({ code: 'validation' });
    expect(calls).toEqual([]);
  });
  it('requires authentication', async () => {
    const { c, calls } = client([], null, null);
    await expect(createBevsApi(c, snapshots).lookupBarcode!('12345678')).rejects.toMatchObject({ code: 'unauthorized' });
    expect(calls).toEqual([]);
  });
  it('forwards a scan barcode to the atomic creation path even without nutrition', async () => {
    const { c, calls } = client([], { code: '23505', message: 'BEVI_DUPLICATE_BEV', details: 'survivor' });
    await expect(createBevsApi(c, snapshots).create({ name: 'Manual', categoryId: 'coffee',
      priceTier: 1, priceEstimated: false, barcode: '123456789012' })).rejects.toMatchObject({ code: 'conflict' });
    expect(calls[0]).toEqual(['create_bev_with_barcode', expect.objectContaining({ p_barcode: '123456789012', p_nutrition: null })]);
  });
});
