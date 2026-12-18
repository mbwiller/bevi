import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TasteFeedback } from '@bevi/shared';
import { predictScore } from '@bevi/ranking';
import { createRecsApi } from '../src/recs';
import { createSnapshotCache, toViewerSnapshot } from '../src/snapshot';
import { createTastingsApi } from '../src/tastings';

type Json = Parameters<typeof toViewerSnapshot>[1];
const order = { milk: 'Oat', sweetness: 0, ice: 'none' };
const profiles = ['a', 'b', 'c', 'd'].map((id) => [id, 'classic_milk_tea', true, 'tea', false, 1, 3, true, 'either']);
function fixture(taste?: unknown) {
  const json: Json = {
    generatedAt: '2026-12-17T15:30:00Z',
    viewer: { id: 'u', timezone: 'America/New_York', canSeeAlcohol: false, rankingCount: 3 },
    global: { n: 3, mean: 7, stddev: 2, byCategoryMean: {} },
    users: [['u', 3, 7, 2]], categoryStats: [],
    bevs: ['a', 'b', 'c', 'd', 'beer'].map((id) => [id, 'Milk tea', id, null, 'boba', 2, false, null, id === 'beer', 1, 6, 0, 6, null]),
    rankings: [['u', 'a', 9], ['u', 'b', 8], ['u', 'c', 5]], taste,
  };
  const rpc = vi.fn(async (name: string, _args?: unknown): Promise<{ data: unknown; error: unknown }> => ({
    data: name === 'get_prediction_snapshot' ? json : name === 'get_hidden_recommendations' ? [] : null, error: null,
  }));
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) }, rpc,
  } as unknown as SupabaseClient;
  const cache = createSnapshotCache(client);
  return { api: createRecsApi(client, cache), client, cache, rpc, json };
}

describe('personal recommendation wire format', () => {
  it('resolves consistent preparations from current viewer ratings on the same cached snapshot as detail', async () => {
    const { api, cache, rpc } = fixture({ profiles, orders: [['a', order, null], ['b', order, true]] });
    const result = await api.getRecommendations({ categoryId: 'boba' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ bev: { id: 'd' }, suggestedOrder: { order, count: 2 } });
    const { snapshot } = await cache.get('u');
    expect(predictScore(snapshot, 'u', 'd').suggestedOrder).toEqual(result.items[0]!.suggestedOrder);
    expect(rpc.mock.calls.filter(([name]) => name === 'get_prediction_snapshot')).toHaveLength(1);
    expect(JSON.stringify(rpc.mock.calls)).not.toContain('Oat');
    expect(JSON.stringify(result)).not.toContain('orderAgain');
  });

  it('reads day offsets and curated data, filters malformed, missing and ineligible rows', async () => {
    const { cache } = fixture({
      profiles: [...profiles, ['b', 'x', false, 'tea', false, 1, 6, false, 'hot'], ['beer', null, true], null],
      orders: [['a', order, false], ['c', { extras: 'skip' }, true], ['b', { sweetness: 101 }, null], ['d', order, true], [null]],
      reasons: [['d', 'too_sweet'], ['b', 'private text'], ['unknown', 'just_this'], ['beer', 'too_bitter']],
      seen: [['d', 2], ['a', 0], ['c', 8], ['b', '1'], ['unknown', 4], ['beer', 3]],
    });
    const { snapshot } = await cache.get('u');
    expect(snapshot.viewer!.taste).toEqual({ orders: { a: { order, again: false } }, reasons: { d: 'too_sweet' }, seen: { d: 2 } });
    expect(snapshot.bevs.a!.taste).toMatchObject({ sweetness: 3, serve: 'either' });
    expect(snapshot.bevs.beer!.customizable).toBeUndefined();
    expect(predictScore(snapshot, 'u', 'd').avoidDiscovery).toBe(true);
  });

  it.each([undefined, null, {}, { profiles: false, orders: [null], reasons: 'none' }])('an older or incomplete snapshot still serves a list (%j)', async (taste) => {
    const { api } = fixture(taste);
    const result = await api.getRecommendations();
    expect(result.items[0]!.bev.id).toBe('d');
    expect(result.items[0]!.suggestedOrder).toBeUndefined();
  });

  it('rejects a session change before caching any private answers', async () => {
    const { cache } = fixture({ profiles, orders: [['a', order, true]] });
    await expect(cache.get('other')).rejects.toMatchObject({ code: 'unauthorized' });
    expect((await cache.get('u')).viewer.id).toBe('u');
  });

  it('answers and clears only the selected subject, invalidating caches after every relevant change', async () => {
    const { api, client, cache, rpc } = fixture();
    const invalidate = vi.spyOn(cache, 'invalidate');
    await api.setTasteFeedback!({ kind: 'hidden', bevId: 'd', reason: 'too_sweet' });
    expect(rpc).toHaveBeenCalledWith('set_taste_feedback', { p_bev_id: 'd', p_ranking_id: null, p_reason: 'too_sweet', p_order_again: null });
    for (const orderAgain of [false, true, null]) {
      await api.setTasteFeedback!({ kind: 'ranking', bevId: 'a', rankingId: 'rank', orderAgain, reason: null });
      expect(rpc).toHaveBeenCalledWith('set_taste_feedback', { p_bev_id: 'a', p_ranking_id: 'rank', p_reason: null, p_order_again: orderAgain });
    }
    await api.restore!('d');
    await api.resetHidden!();
    await createTastingsApi(client, cache).remove('4');
    expect(invalidate).toHaveBeenCalledTimes(7);
    await expect(api.setTasteFeedback!({ kind: 'ranking', bevId: 'd', reason: 'preparation' } as TasteFeedback))
      .rejects.toMatchObject({ code: 'validation' });
    expect(rpc).toHaveBeenCalledTimes(7);
  });

  it.each([
    ['PGRST202', 'Could not find the function public.set_taste_feedback', 'unsupported'],
    ['P0002', 'BEVI_TASTE_UNAVAILABLE', 'unsupported'],
    ['23505', 'BEVI_STALE_TASTE', 'conflict'],
    ['42501', 'BEVI_UNAUTHORIZED', 'unauthorized'],
    ['P0001', 'BEVI_RATE_LIMITED', 'rate_limited'],
  ])('maps %s %s without a fallback write', async (code, message, expected) => {
    const { api, rpc } = fixture();
    rpc.mockResolvedValueOnce({ data: null, error: { code, message } });
    await expect(api.setTasteFeedback!({ kind: 'hidden', bevId: 'd', reason: 'just_this' })).rejects.toMatchObject({ code: expected });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
