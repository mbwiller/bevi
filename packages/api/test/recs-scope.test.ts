import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { recommend, RANKING_VERSION } from '@bevi/ranking';
import { createRecsApi, seedDay } from '../src/recs.ts';
import { toViewerSnapshot, type SnapshotCache } from '../src/snapshot.ts';

const client = {
  auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) },
  storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `https://test/${path}` } }) }) },
} as unknown as SupabaseClient;

function fixture() {
  const hiddenIds: string[] = [];
  const calls: Array<[string, Record<string, unknown> | undefined]> = [];
  const localClient = { ...client, rpc: vi.fn(async (name: string, args?: Record<string, unknown>) => {
    calls.push([name, args]);
    return { data: name === 'get_hidden_recommendations' ? hiddenIds : name === 'begin_recommendation_request' ? 'request-1' : null, error: null };
  }) } as unknown as SupabaseClient;
  type Json = Parameters<typeof toViewerSnapshot>[1];
  const json: Json = {
    generatedAt: '2026-12-07T12:00:00Z',
    viewer: { id: 'u', timezone: 'America/New_York', canSeeAlcohol: true, rankingCount: 3 },
    global: { n: 3, mean: 5, stddev: 3, byCategoryMean: {} },
    users: [['u', 3, 5, 3]], categoryStats: [],
    bevs: [], rankings: [['u', 'tea-ranked', 9], ['u', 'coffee-ranked', 1], ['u', 'water-ranked', 5]],
  };
  for (const [id, category] of [['tea-ranked', 'tea'], ['coffee-ranked', 'coffee'], ['water-ranked', 'water']]) {
    json.bevs.push([id!, id!, category!, null, category!, 2, false, null, false, 1, 5, 0, 5]);
  }
  for (const category of ['tea', 'coffee', 'beer']) for (let i = 0; i < 30; i++) {
    const id = `${category}-${i}`;
    json.bevs.push([id, id, category, null, category, 2, false, null, category === 'beer', 0, null, null, null]);
  }
  const value = toViewerSnapshot(localClient, json);
  const snapshots: SnapshotCache = { get: vi.fn(async () => value), invalidate: vi.fn() };
  return { value, snapshots, hiddenIds, calls, localClient, api: createRecsApi(localClient, snapshots) };
}

describe('recommendation category scope through the real API adapter', () => {
  it('suppresses before top-N and exploration, replacing the candidate without changing rankings', async () => {
    const { api, hiddenIds, value } = fixture();
    const before = JSON.stringify(value.snapshot.rankings);
    const first = (await api.getRecommendations({ limit: 1, categoryId: 'coffee' })).items[0]!.bev.id;
    hiddenIds.push(first);
    const replacement = await api.getRecommendations({ limit: 1, categoryId: 'coffee' });
    expect(replacement.items).toHaveLength(1);
    expect(replacement.items[0]!.bev.id).not.toBe(first);
    expect(replacement.hiddenCount).toBe(1);
    expect(JSON.stringify(value.snapshot.rankings)).toBe(before);
  });
  it('records served context separately from actual impressions and uses idempotent feedback RPCs', async () => {
    const { api, calls } = fixture();
    const served = await api.getRecommendations({ limit: 1, categoryId: 'coffee' });
    expect(served.requestId).toBe('request-1');
    expect(calls.find(([name]) => name === 'begin_recommendation_request')?.[1]).toMatchObject({ p_scope: 'coffee',
      p_policy: `ranking-${RANKING_VERSION}/personal-1`, p_items: [{ bevId: served.items[0]!.bev.id, position: 0 }] });
    expect(calls.some(([name]) => name === 'record_recommendation_impressions')).toBe(false);
    await api.recordImpressions!('request-1',[{ bevId: served.items[0]!.bev.id, position: 0 }]);
    await api.dismiss!('coffee-1'); await api.restore!('coffee-1'); await api.resetHidden!();
    expect(calls).toContainEqual(['set_recommendation_hidden',{ p_bev_id: 'coffee-1',p_hidden: true }]);
    expect(calls).toContainEqual(['set_recommendation_hidden',{ p_bev_id: 'coffee-1',p_hidden: false }]);
  });
  it('keeps recommendations usable when served-list instrumentation fails', async () => {
    const { api, localClient } = fixture();
    const original = localClient.rpc.bind(localClient);
    localClient.rpc = ((name: string, args: Record<string, unknown>) => name === 'begin_recommendation_request'
      ? Promise.reject(new Error('Logging unavailable')) : original(name, args)) as typeof localClient.rpc;
    const result = await api.getRecommendations({ limit: 1 });
    expect(result.items).toHaveLength(1);
    expect(result.requestId).toBeUndefined();
  });
  it('selects 20 scoped candidates rather than filtering the global top 20', async () => {
    const { value, api } = fixture();
    const global = await api.getRecommendations({ limit: 20 });
    expect(global.items.filter(r => r.bev.categoryId === 'coffee').length).toBeLessThan(20);
    const scoped = await api.getRecommendations({ limit: 20, categoryId: 'coffee' });
    expect(scoped.items).toHaveLength(20);
    expect(scoped.items.every(r => r.bev.categoryId === 'coffee')).toBe(true);
    expect(scoped).toMatchObject({ basedOnCount: 3, rankingVersion: RANKING_VERSION });
    const seed = `u:${seedDay(value.snapshot.generatedAt, value.viewer.timezone)}`;
    expect(scoped.items.map(r => r.bev.id)).toEqual(recommend(value.snapshot, 'u', { ordering: 'personal', n: 20, seed, categoryId: 'coffee' }).map(r => r.bevId));
    expect((await api.getRecommendations({ limit: 1, categoryId: 'coffee' })).items).toHaveLength(1);
  });

  it('keeps scope, age, unranked eligibility and minimum-history lock consistent', async () => {
    const { value, api } = fixture();
    // Mutate only before the fixture has entered the immutable ranking engine.
    value.snapshot.users.u!.canSeeAlcohol = false;
    expect((await api.getRecommendations({ categoryId: 'beer' })).items).toEqual([]);
    const coffee = await api.getRecommendations({ categoryId: 'coffee' });
    expect(coffee.items.some(r => r.bev.id === 'coffee-ranked')).toBe(false);
    value.viewer.rankingCount = 2;
    expect(await api.getRecommendations({ categoryId: 'coffee' })).toMatchObject({ items: [], basedOnCount: 2 });
  });

  it('refresh invalidates the snapshot used by every category', async () => {
    const { api, snapshots } = fixture();
    await api.refresh();
    expect(snapshots.invalidate).toHaveBeenCalledTimes(1);
  });
});
