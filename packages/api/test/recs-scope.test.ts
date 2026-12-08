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
  const value = toViewerSnapshot(client, json);
  const snapshots: SnapshotCache = { get: vi.fn(async () => value), invalidate: vi.fn() };
  return { value, snapshots, api: createRecsApi(client, snapshots) };
}

describe('recommendation category scope through the real API adapter', () => {
  it('selects 20 scoped candidates rather than filtering the global top 20', async () => {
    const { value, api } = fixture();
    const global = await api.getRecommendations({ limit: 20 });
    expect(global.items.filter(r => r.bev.categoryId === 'coffee').length).toBeLessThan(20);
    const scoped = await api.getRecommendations({ limit: 20, categoryId: 'coffee' });
    expect(scoped.items).toHaveLength(20);
    expect(scoped.items.every(r => r.bev.categoryId === 'coffee')).toBe(true);
    expect(scoped).toMatchObject({ basedOnCount: 3, rankingVersion: RANKING_VERSION });
    const seed = `u:${seedDay(value.snapshot.generatedAt, value.viewer.timezone)}`;
    expect(scoped.items.map(r => r.bev.id)).toEqual(recommend(value.snapshot, 'u', { n: 20, seed, categoryId: 'coffee' }).map(r => r.bevId));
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
