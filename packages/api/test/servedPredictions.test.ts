import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { RANKING_VERSION, recommend } from '@bevi/ranking';
import { createHandler, type Source } from '../../../supabase/functions/serve-predictions/core.ts';
import { createSnapshotCache, toViewerSnapshot } from '../src/snapshot';
import { createBevsApi } from '../src/bevs';
import { createRecsApi, seedDay } from '../src/recs';
import { createVenuesApi } from '../src/venues';

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const viewer = id(500);
function fixture() {
  const generatedAt = '2026-12-18T03:00:00Z';
  const json: Parameters<typeof toViewerSnapshot>[1] = {
    generatedAt,
    viewer: { id: viewer, rankingCount: 3, timezone: 'America/New_York', canSeeAlcohol: false },
    global: { n: 3, mean: 6, stddev: 2, byCategoryMean: {} },
    users: [[viewer, 3, 6, 2]],
    categoryStats: [],
    bevs: Array.from({ length: 70 }, (_, n) => [
      id(n),
      'Tea ' + n,
      'Bevi',
      null,
      'boba',
      2,
      false,
      'photo.jpg',
      false,
      1,
      6,
      0,
      6,
      'icon.png',
    ]),
    rankings: [
      [viewer, id(0), 9],
      [viewer, id(1), 8],
      [viewer, id(2), 5],
    ],
    taste: {
      profiles: Array.from({ length: 70 }, (_, n) => [id(n), 'milk_tea', true, 'tea', false, 1, 3, true, 'cold']),
      orders: [
        [id(0), { milk: 'Oat', sweetness: 0 }, true],
        [id(1), { milk: 'Oat', sweetness: 0 }, true],
      ],
    },
  };
  const route = { enabled: true, viewerId: viewer, rankingCount: 3, hiddenCount: 1, generatedAt };
  const source: Source = {
    stamp: async () => ({ ...route, visible: true, revision: '1', hidden: [id(6)] }),
    snapshot: vi.fn(async () => json),
  };
  const handler = createHandler(() => source);
  const invoke = vi.fn(async (_name: string, init: { body: unknown }): Promise<{ data: any; error: any }> => {
    const res = await handler(
      new Request('http://localhost/', {
        method: 'POST',
        headers: { authorization: 'Bearer local-test' },
        body: JSON.stringify(init.body),
      }),
    );
    return res.ok ? { data: await res.json(), error: null } : { data: null, error: { context: res } };
  });
  let ranked = false;
  let missing = false;
  function table(name: string) {
    return {
      data: [],
      count: 1,
      select() {
        return this;
      },
      eq() {
        return this;
      },
      maybeSingle: async () => ({
        data: ranked && name === 'rankings' ? { bucket: 3, score: 8, note: null, position: 1 } : null,
        error: null,
      }),
    };
  }
  let requests = 0;
  const rpc = vi.fn((name: string, _args?: unknown): any => {
    if (name === 'get_bev')
      return {
        maybeSingle: async () => ({
          data: {
            id: id(5),
            name: 'Tea 5',
            category_id: 'boba',
            status: 'active',
            price_tier: 2,
            price_estimated: false,
            is_starter: false,
            rating_count: 1,
            photo_path: null,
            icon_path: null,
            nutrition_label_path: null,
          },
          error: null,
        }),
      };
    if (name === 'venue_highlights')
      return {
        data: [
          {
            venue_id: id(40),
            candidate_ids: [id(8), id(5), id(5)],
            saved_count: 1,
            saved: [{ bevId: id(8), name: 'Tea 8', brand: null }],
          },
          { venue_id: id(41), candidate_ids: [id(8), id(7)] },
        ],
        error: null,
      };
    if (name === 'get_prediction_route')
      return missing ? { error: { code: 'PGRST202' } } : { data: { ...route }, error: null };
    if (name === 'get_prediction_snapshot') return { data: json, error: null };
    if (name === 'get_hidden_recommendations') return { data: [id(6)], error: null };
    if (name === 'begin_recommendation_request') return { data: 'request-' + ++requests, error: null };
    return { data: null, error: null };
  });
  const client = {
    functions: { invoke },
    rpc,
    from: table,
    auth: { getUser: async () => ({ data: { user: { id: viewer } } }) },
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: bucket + '/' + path } }),
      }),
    },
  } as unknown as SupabaseClient;
  const cache = createSnapshotCache(client);
  return {
    rpc,
    invoke,
    route,
    json,
    cache,
    source,
    client,
    missing() {
      missing = true;
    },
    ranked() {
      ranked = true;
    },
    api: createRecsApi(client, cache),
    bevs: createBevsApi(client, cache),
    venues: createVenuesApi(client, cache),
  };
}

describe('first-party scoring transport', () => {
  it('matches the exact seeded client ranking with orders and storage paths, with fresh impression ids on warm reads', async () => {
    const f = fixture();
    const actual = await f.api.getRecommendations({ limit: 20, categoryId: 'boba' });
    const again = await f.api.getRecommendations({ limit: 20, categoryId: 'boba' });
    const current = toViewerSnapshot(f.client, f.json);
    const expected = recommend(current.snapshot, viewer, {
      ordering: 'personal',
      categoryId: 'boba',
      n: 20,
      seed: viewer + ':' + seedDay(f.json.generatedAt, current.viewer.timezone),
      excludeBevIds: [id(6)],
    });
    expect(
      actual.items.map((r) => [r.bev.id, r.predictedScore, r.confidence, r.reason, r.suggestedOrder]),
    ).toEqual(
      expected.map((r) => [r.bevId, Math.round(r.score * 100) / 100, r.confidence, r.reason, r.suggestedOrder]),
    );
    expect(actual.items[0].bev.photoUrl).toBe('bev-photos/photo.jpg');
    expect(actual.items[0].bev.iconUrl).toBe('bev-icons/icon.png');
    expect(actual.items.some((r) => r.suggestedOrder?.order.sweetness === 0)).toBe(true);
    expect(again.items).toEqual(actual.items);
    expect(again.requestId).not.toBe(actual.requestId);
    expect(f.source.snapshot).toHaveBeenCalledTimes(1);
    expect(f.rpc.mock.calls.flat().includes('get_prediction_snapshot')).toBe(false);
    expect(JSON.stringify(actual).length).toBeLessThan(65536);
  });
  it('skips all prediction reads for an already ranked detail', async () => {
    const f = fixture();
    f.ranked();
    const drinks = await Promise.all([1, 2, 3].map(() => f.bevs.get(id(5))));
    expect(drinks.every((d) => d.prediction === null)).toBe(true);
    expect(f.rpc.mock.calls.some(([name]) => name.includes('prediction'))).toBe(false);
    expect(f.invoke).not.toHaveBeenCalled();
  });
  it('checks eligibility once for simultaneous cold detail, page and map reads and invalidates on writes', async () => {
    const f = fixture();
    f.route.rankingCount = 2;
    const [detail, page, pins] = await Promise.all([
      f.bevs.get(id(5)),
      f.api.getRecommendations(),
      f.venues.highlights!([id(40), id(41)]),
    ]);
    expect(detail.prediction).toBeNull();
    expect(page).toMatchObject({ items: [], basedOnCount: 2 });
    expect(pins[0].savedCount).toBe(1);
    expect(f.rpc.mock.calls.filter(([n]) => n === 'get_prediction_route')).toHaveLength(1);
    expect(f.rpc.mock.calls.some(([n]) => n === 'get_prediction_snapshot')).toBe(false);
    expect(f.invoke).not.toHaveBeenCalled();
    f.route.rankingCount = 3;
    f.cache.invalidate();
    expect((await f.bevs.get(id(5))).prediction?.rankingVersion).toBe(RANKING_VERSION);
  });
  it('batches unique visible ids and keeps saved content during a scoring outage', async () => {
    const f = fixture();
    await f.venues.highlights!([id(40), id(41)]);
    expect(f.invoke).toHaveBeenCalledTimes(1);
    expect(f.invoke.mock.calls[0][1].body).toMatchObject({ mode: 'scores', ids: [id(5), id(7), id(8)] });
    f.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 503 } } });
    expect(await f.venues.highlights!([id(40)])).toMatchObject([
      { venueId: id(40), savedCount: 1, prediction: null },
    ]);
  });
  it.each(['missing', 'disabled', '404', '410'])(
    'uses the local engine on %s without changing the page',
    async (mode) => {
      const f = fixture();
      if (mode === 'missing') f.missing();
      else if (mode === 'disabled') f.route.enabled = false;
      else f.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: Number(mode) } } });
      expect((await f.api.getRecommendations()).items).toHaveLength(20);
      expect(f.rpc.mock.calls.filter(([n]) => n === 'get_prediction_snapshot')).toHaveLength(1);
    },
  );
  it('does not downgrade on an identity mismatch, rate limit, or invalidation in flight', async () => {
    const f = fixture();
    f.invoke.mockResolvedValueOnce({ data: { viewerId: id(99) }, error: null });
    await expect(f.api.getRecommendations()).rejects.toMatchObject({ code: 'unauthorized' });
    f.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 429 } } });
    await expect(f.api.getRecommendations()).rejects.toMatchObject({ code: 'rate_limited' });
    f.invoke.mockImplementationOnce(async () => {
      f.cache.invalidate();
      return { data: null, error: null };
    });
    await expect(f.api.getRecommendations()).rejects.toMatchObject({ code: 'conflict' });
    expect(f.rpc.mock.calls.some(([n]) => n === 'get_prediction_snapshot')).toBe(false);
  });
});
