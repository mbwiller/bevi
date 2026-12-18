import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { predictScore } from '@bevi/ranking';
import { createVenuesApi } from '../src/venues';
import { toViewerSnapshot } from '../src/snapshot';

const venueId = '00000000-0000-4000-8000-00000000c781';
const next = '00000000-0000-4000-8000-00000000c782';
const drink = { bevId: 'tea', name: 'Pin tea', brand: null };
const row = {
  venue_id: venueId,
  saved_count: 2,
  saved: [drink],
  friend_count: 1,
  friend_favorite: drink,
  candidate_ids: ['tea', 'unused'],
};
const nearby = {
  venue: { id: venueId, place_type: 'cafe', lat: '40.75', lng: '-73.98', name: 'Tea House', kind: 'craft' },
  distance_m: 30,
  saved_count: 1,
  saved: [drink],
};
const here = { lat: 40.75046, lng: -73.98032 };
function snapshot(n = 9, catN = 7, id = 'me') {
  const history = Array.from({ length: Math.min(n, catN) }, (_, index) => 'ranked-' + index);
  type Bev = Parameters<typeof toViewerSnapshot>[1]['bevs'][number];
  return toViewerSnapshot({} as SupabaseClient, {
    generatedAt: '2026-12-17T00:00:00Z',
    viewer: { id, rankingCount: n, timezone: 'UTC', canSeeAlcohol: false },
    users: [[id, n, 7, 1.5]],
    categoryStats: [[id, 'tea', catN, 8, 1.3]],
    global: { n, mean: 6.5, stddev: 1, byCategoryMean: { tea: 6.7 } },
    bevs: [
      ['tea', 'Pin tea', null, null, 'tea', 1, false, null, false, 5, 7.2, 1.2, 7.1],
      ...history.map((bevId): Bev => [bevId, 'Another tea', null, null, 'tea', 1, false, null, false, 1, 8, 0, 7]),
    ],
    rankings: history.map((bevId) => [id, bevId, 8]),
  });
}
function fixture(data: unknown = [row], error: unknown = null) {
  const rpc = vi.fn().mockResolvedValue({ data, error });
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'me' } }, error: null });
  const client = { rpc, auth: { getUser } } as unknown as SupabaseClient;
  const get = vi.fn().mockResolvedValue(snapshot());
  return { rpc, get, getUser, api: createVenuesApi(client, { get, invalidate: vi.fn() }) };
}

describe('personal map signals', () => {
  it('uses one batched menu query and the same prediction engine as drink detail across branches', async () => {
    const { api, rpc, get } = fixture([row, { ...row, venue_id: next }]);
    const current = snapshot();
    get.mockResolvedValue(current);
    const expected = predictScore(current.snapshot, 'me', 'tea');
    const items = await api.highlights!([venueId, venueId, next]);
    expect(items.map((x) => x.venueId)).toEqual([venueId, next]);
    expect(items[0]).toMatchObject({
      savedCount: 2,
      saved: [drink],
      friendCount: 1,
      friendFavorite: drink,
      prediction: { ...drink, score: Math.round(expected.score * 100) / 100, confidence: expected.confidence },
    });
    expect(items[1]?.prediction).toBe(items[0]?.prediction);
    expect(get).toHaveBeenCalledExactlyOnceWith('me');
    expect(rpc).toHaveBeenCalledExactlyOnceWith('venue_highlights', { p_venue_ids: [venueId, next] });
  });

  it('reuses estimates across pans and clears them when the snapshot changes', async () => {
    const { api, get } = fixture();
    const first = (await api.highlights!([venueId]))[0]!.prediction;
    expect(first).not.toBeNull();
    expect((await api.highlights!([venueId]))[0]!.prediction).toBe(first);
    get.mockResolvedValue(snapshot(9, 0));
    expect((await api.highlights!([venueId]))[0]!.prediction).toBeNull();
  });

  it.each(['minimum', 'weak', 'different user', 'unavailable'] as const)(
    'retains saved and friend evidence without a prediction (%s)',
    async (reason) => {
      const { api, get } = fixture();
      if (reason === 'unavailable') get.mockRejectedValue(new Error('offline'));
      else
        get.mockResolvedValue(
          reason === 'minimum' ? snapshot(2) : reason === 'weak' ? snapshot(9, 0) : snapshot(9, 7, 'other'),
        );
      expect(await api.highlights!([venueId])).toEqual([
        { venueId, savedCount: 2, saved: [drink], friendCount: 1, friendFavorite: drink, prediction: null },
      ]);
    },
  );

  it('skips ranking work with no candidates and returns no invented signal', async () => {
    const { api, get, rpc } = fixture([{ ...row, friend_count: 0, saved_count: 0, saved: [], candidate_ids: [] }]);
    expect(await api.highlights!([])).toEqual([]);
    expect(await api.highlights!([venueId])).toEqual([]);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(get).not.toHaveBeenCalled();
  });

  it('uses a rounded center and no profile, social, snapshot or paid place lookup in the background', async () => {
    const { api, rpc, get } = fixture([nearby, { ...nearby, saved: [] }, { ...nearby, saved: [null] }]);
    expect(await api.nearbySaved!(here)).toEqual([
      expect.objectContaining({
        venue: expect.objectContaining({ id: venueId, placeType: 'cafe', lat: 40.75, lng: -73.98 }),
        distanceMeters: 30,
        savedCount: 1,
        saved: [drink],
      }),
    ]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('nearby_saved_venues', { p_lat: 40.75, p_lng: -73.98 });
    expect(get).not.toHaveBeenCalled();
  });

  it('only requests temporarily closed branches for monitoring and never carries that option into a fresh lookup', async () => {
    const { api, rpc } = fixture([nearby]);
    await api.nearbySaved!(here, { forMonitoring: true });
    await api.nearbySaved!(here);
    expect(rpc.mock.calls).toEqual([
      ['nearby_saved_venues', { p_lat: 40.75, p_lng: -73.98, p_for_monitoring: true }],
      ['nearby_saved_venues', { p_lat: 40.75, p_lng: -73.98 }],
    ]);
  });

  it('refuses unbounded requests and invalid positions', async () => {
    const { api, rpc } = fixture();
    const ids = Array.from({ length: 101 }, (_, i) => '00000000-0000-4000-8000-' + String(i).padStart(12, '0'));
    await expect(api.highlights!(ids)).rejects.toMatchObject({ code: 'validation' });
    await expect(api.highlights!(['bad'])).rejects.toMatchObject({ code: 'validation' });
    for (const bad of [
      { lat: 91, lng: 0 },
      { lat: 0, lng: -181 },
      { lat: NaN, lng: 0 },
    ])
      await expect(api.nearbySaved!(bad)).rejects.toMatchObject({ code: 'validation' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(['PGRST202', '42883'])('gives empty results on older servers (%s)', async (code) => {
    const { api, rpc, get } = fixture();
    for (const name of ['nearby_saved_venues', 'nearby_saved_venues', 'venue_highlights']) {
      rpc.mockResolvedValueOnce({ data: null, error: { code, message: 'function ' + name + '() does not exist' } });
    }
    expect(await api.nearbySaved!(here)).toEqual([]);
    expect(await api.nearbySaved!(here, { forMonitoring: true })).toEqual([]);
    expect(await api.highlights!([venueId])).toEqual([]);
    expect(get).not.toHaveBeenCalled();
  });

  it('preserves real errors and refuses signed-out requests', async () => {
    const { api, rpc, getUser } = fixture(null, { code: '42501', message: 'BEVI_UNAUTHORIZED' });
    await expect(api.nearbySaved!(here)).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(api.highlights!([venueId])).rejects.toMatchObject({ code: 'unauthorized' });
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(api.nearbySaved!(here)).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(api.highlights!([venueId])).rejects.toMatchObject({ code: 'unauthorized' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
