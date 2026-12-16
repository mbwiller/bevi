import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createBevsApi } from '../src/bevs';
import { createRankingsApi } from '../src/rankings';
import { createWantToTryApi } from '../src/wantToTry';
import { createFeedApi } from '../src/feed';
import { createRecsApi } from '../src/recs';
import { createStatsApi } from '../src/stats';
import { createTastingsApi, loadTastingSnapshots } from '../src/tastings';
import { createNamedListsApi } from '../src/namedLists';
import { createAnalyticsApi } from '../src/analytics';
import { createDiagnosticsApi } from '../src/diagnostics';
import { toViewerSnapshot, type SnapshotCache } from '../src/snapshot';

const uid = '00000000-0000-4000-8000-000000000001';
const bid = '00000000-0000-4000-8000-000000000002';
const now = '2026-12-15T12:00:00Z';
const bev = { id: bid, name: 'Vanilla tea', brand: 'Brand', flavor: 'Vanilla', category_id: 'tea', photo_path: null,
  price_tier: 1, price_estimated: false, status: 'active', rating_count: 0, avg_score: null, bayes_score: null, created_at: now };
const rank = { id: 'r', user_id: uid, bev_id: bid, bucket: 3, score: 8, position: 0, note: null, ranked_at: now, updated_at: now, bevs: bev };
const post = { id: 1, kind: 'ranked', actor_id: uid, created_at: now, bev_id: bid, bev_name: 'Vanilla tea', bev_category_id: 'tea',
  bev_price_tier: 1, bev_price_estimated: false, bev_status: 'active', score: 8, bucket: 3, note: null, comments: [], also_bevd: { items: [], count: 0 }, like_count: 0, comment_count: 0 };
const additions = new Set(['search_bevs_page','get_bev_viewer_states','create_bev_with_barcode','lookup_bevs_barcode',
  'submit_ranking_with_photos','rerank_bev_with_photos','list_my_rankings_search','list_want_to_try_search',
  'get_tasting_snapshots','list_bev_tastings','log_tasting','edit_tasting','get_my_named_lists','create_named_list','get_named_list','edit_named_list',
  'get_hidden_recommendations','set_recommendation_hidden','reset_hidden_recommendations','begin_recommendation_request','record_recommendation_impressions',
  'record_usage_events','can_read_founder_analytics','record_app_error','compare_tastes']);

function fixture(code = 'PGRST202', message?: string) {
  const answers: Record<string, unknown> = {
    search_bevs: [bev], get_bev: bev, create_bev: bev, get_bev_nutrition: null,
    get_feed: [post], get_user_feed: [post], get_explore: [post], get_post: [post],
    get_bev_locations: [], get_user_bev_locations: [],
    submit_ranking: { ranking: rank, bucket_size: 1 }, rerank_bev: { ranking: rank, bucket_size: 1 },
    submit_ranking_with_location: { ranking: rank, bucket_size: 1 }, rerank_bev_with_location: { ranking: rank, bucket_size: 1 },
  };
  const tables: Record<string, unknown[]> = { rankings: [], want_to_try: [], follows: [], bev_flavor_profiles: [], profiles_view: [
    { id: uid, handle: 'tester', display_name: 'Tester', onboarded: true, timezone: 'UTC', created_at: now, can_see_alcohol: false },
  ] };
  const rpc = vi.fn((name: string, _args?: unknown) => {
    const result = additions.has(name) || name.endsWith('_history')
      ? { data: null, error: { code, message: message ?? (code === '42883' ? `function public.${name}(uuid) does not exist` : 'function not found') } }
      : { data: answers[name] ?? null, error: null };
    const query = { single: () => Promise.resolve(result), maybeSingle: () => Promise.resolve(result), abortSignal: (_s: AbortSignal) => query,
      then: (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve) };
    return query;
  });
  const from = vi.fn((name: string) => {
    let single = false;
    const query: unknown = new Proxy({}, { get(_target, key) {
      if (key === 'then') return (resolve: (r: unknown) => unknown) => Promise.resolve({ data: single ? (tables[name]?.[0] ?? null) : (tables[name] ?? []), error: null }).then(resolve);
      return () => { if (key === 'maybeSingle' || key === 'single') single = true; return query; };
    } });
    return query;
  });
  const client = { auth: { getUser: async () => ({ data: { user: { id: uid } }, error: null }) }, rpc, from,
    storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `https://example.test/${path}` } }) }) } } as unknown as SupabaseClient;
  const snapshot = toViewerSnapshot(client, { generatedAt: now, viewer: { id: uid, timezone: 'UTC', canSeeAlcohol: false, rankingCount: 4 },
    global: { n: 0, mean: 5, stddev: 1, byCategoryMean: {} }, users: [[uid, 4, 5, 1]], categoryStats: [], bevs: [], rankings: [] });
  const snapshots = { get: async () => snapshot, invalidate: vi.fn() } as unknown as SnapshotCache;
  return { client, rpc, tables, answers, snapshots };
}
const input = { bevId: bid, bucket: 'LOVED' as const, insertIndex: 0, expectedBucketSize: 0, comparisons: [] };

describe.each(['PGRST202', '42883'])('pre-migration backend (%s)', code => {
  it('search uses the old matcher and returns one page without invented viewer flags', async () => {
    const { client, snapshots, rpc } = fixture(code);
    const api = createBevsApi(client, snapshots);
    const page = await api.search({ q: ' vanilla ', limit: 20 });
    expect(page).toMatchObject({ items: [{ id: bid }], nextCursor: null });
    expect(page.items[0]?.isRanked).toBeUndefined();
    expect(rpc).toHaveBeenCalledWith('search_bevs', { p_query: 'vanilla', p_category_id: null, p_limit: 20 });
    await expect(api.getViewerStates!([bid])).resolves.toEqual([]);
    await expect(api.lookupBarcode!('123456789012')).resolves.toEqual([]);
  });
  it('scanned creation follows the old name dedupe path, never p_upc', async () => {
    const { client, snapshots, rpc } = fixture(code);
    const created = await createBevsApi(client, snapshots).create({ name: 'Vanilla tea', categoryId: 'tea', priceTier: 1, priceEstimated: false, barcode: '123456789012' });
    expect(created.id).toBe(bid);
    const calls = rpc.mock.calls.filter(([name]) => name.startsWith('create_'));
    expect(calls.map(([name]) => name)).toEqual(['create_bev_with_barcode','create_bev']);
    expect(calls[1]?.[1]).not.toHaveProperty('p_upc');
    expect(calls[1]?.[1]).not.toHaveProperty('p_barcode');
  });
  it.each(['submitRanking','rerankBev'] as const)('%s uses legacy RPCs for absent/empty photos and rejects unsupported photo writes', async method => {
    const { client, snapshots, rpc } = fixture(code);
    const api = createRankingsApi(client, snapshots);
    await api[method](input);
    await api[method]({ ...input, photoAssetIds: [] });
    expect(rpc.mock.calls.slice(0, 2).every(([name]) => !name.includes('photos'))).toBe(true);
    await expect(api[method]({ ...input, photoAssetIds: [`${uid}/photo.jpg`] })).rejects.toMatchObject({ code: 'unsupported' });
    expect(rpc.mock.calls.filter(([name]) => name.includes('photos'))).toHaveLength(1);
  });
  it('personal list fallbacks filter legacy rows before pagination', async () => {
    const { client, snapshots, tables } = fixture(code);
    tables.rankings = [rank, { ...rank, id: 'other', bevs: { ...bev, name: 'Espresso', brand: null, flavor: null, category_id: 'coffee' } }];
    tables.want_to_try = tables.rankings.map((r: any) => ({ created_at: now, source_user_id: null, bevs: r.bevs }));
    const ranked = await createRankingsApi(client, snapshots).listMine({ query: 'vanilla', categoryId: 'tea' });
    const saved = await createWantToTryApi(client).list({ query: 'vanilla', categoryId: 'tea' });
    expect(ranked.items.map(r => r.bev.name)).toEqual(['Vanilla tea']);
    expect(saved.items.map(r => r.bev.name)).toEqual(['Vanilla tea']);
  });
  it('feed, profile activity, Explore and post detail fall back, including absent snapshots', async () => {
    const { client, rpc } = fixture(code);
    const api = createFeedApi(client);
    expect((await api.getFeed()).items[0]?.id).toBe('1');
    expect((await api.listUser(uid)).items[0]?.id).toBe('1');
    expect((await api.getExplore()).items[0]?.id).toBe('1');
    expect((await api.getPost('1')).id).toBe('1');
    for (const name of ['get_feed','get_user_feed','get_explore','get_post']) expect(rpc.mock.calls.some(([n]) => n === name)).toBe(true);
    expect(await loadTastingSnapshots(client, [1])).toEqual(new Map());
  });
  it('does not acknowledge feedback, impressions or comparisons the server cannot handle', async () => {
    const { client, snapshots } = fixture(code);
    const recs = createRecsApi(client, snapshots);
    const unsupported = { code: 'unsupported' };
    await expect(recs.dismiss!(bid)).rejects.toMatchObject(unsupported);
    await expect(recs.restore!(bid)).rejects.toMatchObject(unsupported);
    await expect(recs.resetHidden!()).rejects.toMatchObject(unsupported);
    await expect(recs.recordImpressions!('request', [])).rejects.toMatchObject(unsupported);
    await expect(createStatsApi(client).compareTastes!(uid)).rejects.toMatchObject(unsupported);
  });
  it('keeps optional list/history and recommendation reads usable', async () => {
    const { client, snapshots, rpc } = fixture(code);
    expect(await createTastingsApi(client).list(bid)).toEqual({ items: [], nextCursor: null });
    expect(await createNamedListsApi(client).listMine()).toEqual([]);
    const recs = createRecsApi(client, snapshots);
    expect((await recs.getRecommendations()).items).toEqual([]);
    expect(rpc.mock.calls.some(([n]) => n === 'begin_recommendation_request')).toBe(true);
    expect(await createAnalyticsApi(client).canRead()).toBe(false);
  });
  it('usage and diagnostic queues receive a non-retryable unsupported result', async () => {
    const { client } = fixture(code);
    await expect(createAnalyticsApi(client).record([], uid)).rejects.toMatchObject({ code: 'unsupported' });
    await expect(createDiagnosticsApi(client).record({ id: 'test-report', capturedAt: now, appVersion: '0.1.0', build: '13', runtimeVersion: 'v1', platform: 'ios', source: 'test', name: 'Error', message: 'synthetic' })).rejects.toMatchObject({ code: 'unsupported' });
  });
});

it.each([
  'function private.search_bevs_page(text) does not exist',
  'function public.search_bevs_page_helper(text) does not exist',
  'function private.lookup(uuid) does not exist in search_bevs_page',
  'operator does not exist: uuid = text',
  'function not found',
])('does not mask an internal 42883: %s', async message => {
  const { client, snapshots, rpc } = fixture('42883', message);
  await expect(createBevsApi(client, snapshots).search({ q: 'tea' })).rejects.toMatchObject({ code: 'unknown' });
  await expect(createFeedApi(client).getFeed()).rejects.toMatchObject({ code: 'unknown' });
  await expect(createRecsApi(client, snapshots).dismiss!(bid)).rejects.toMatchObject({ code: 'unknown' });
  expect(rpc.mock.calls.map(([name]) => name)).toEqual(['search_bevs_page', 'get_feed_history', 'set_recommendation_hidden']);
});
