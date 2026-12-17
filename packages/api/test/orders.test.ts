import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createUsualsApi } from '../src/orders';
import { createRankingsApi } from '../src/rankings';
import { createTastingsApi, loadTastingSnapshots } from '../src/tastings';

const order = { sweetness: 0, ice: 'none', milk: 'Oat', size: '16 oz', toppings: 'Boba', extras: 'Half caf' } as const;
const usual = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Tea',
  brand: null,
  bevId: 'tea',
  order,
  revision: 1,
  score: 8.2,
};
const post = { id: '12', bevId: 'tea', kind: 'occasion', score: 8.2, bucket: 3, photoPaths: [], order };
const input = { bevId: 'tea', order, requestId: 'same-request' };
const placement = { bevId: 'tea', bucket: 'LOVED' as const, insertIndex: 0, expectedBucketSize: 0, comparisons: [], order };
const ranking = {
  ranking: { id: 'rank', user_id: 'me', bev_id: 'tea', bucket: 3, score: 8.2, position: 0, note: null },
  bucket_size: 1,
};

function setup(data: unknown = null, error: unknown = null) {
  const rpc = vi.fn(() =>
    Object.assign(Promise.resolve({ data, error }), { single: () => Promise.resolve({ data, error }) }),
  );
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'me' } }, error: null });
  const client = { rpc, auth: { getUser } } as unknown as SupabaseClient;
  const snapshots = { get: vi.fn(), invalidate: vi.fn() };
  return {
    client,
    rpc,
    getUser,
    snapshots,
    usuals: createUsualsApi(client),
    posts: createTastingsApi(client),
    rankings: createRankingsApi(client, snapshots),
  };
}

describe('drink orders', () => {
  it('sends a single customized ranking write with optional media, caption and place', async () => {
    const { rankings, rpc, snapshots } = setup(ranking);
    expect(
      (await rankings.submitRanking({ ...placement, venueId: 'shop', photoAssetIds: ['my/photo'], note: 'A good tea' }))
        .ranking.score,
    ).toBe(8.2);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('rank_with_order', {
      p_bev_id: 'tea',
      p_bucket: 3,
      p_insert_index: 0,
      p_expected_bucket_size: 0,
      p_comparisons: [],
      p_order: order,
      p_rerank: false,
      p_note: 'A good tea',
      p_venue_id: 'shop',
      p_photo_paths: ['my/photo'],
    });
    expect(snapshots.invalidate).toHaveBeenCalledTimes(1);
  });

  it.each([
    [undefined, false],
    [null, true],
    ['shop', true],
  ] as const)('preserves rerank place semantics for %s', async (venueId, update) => {
    const { rankings, rpc } = setup(ranking);
    await rankings.rerankBev({ ...placement, venueId });
    expect(rpc).toHaveBeenCalledExactlyOnceWith(
      'rank_with_order',
      expect.objectContaining({
        p_rerank: true,
        p_update_venue: update,
        p_venue_id: venueId ?? null,
        p_order: order,
        p_photo_paths: [],
      }),
    );
  });

  it('preserves the order in log responses, history and feed snapshots', async () => {
    const { posts, rpc } = setup(post);
    expect((await posts.log({ ...input, note: 'Today', venueId: 'shop', photoAssetIds: ['pic'] })).order).toEqual(order);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('log_tasting_with_order', {
      p_request_id: 'same-request',
      p_bev_id: 'tea',
      p_order: order,
      p_note: 'Today',
      p_venue_id: 'shop',
      p_photo_paths: ['pic'],
      p_occurred_at: null,
    });
    const batch = setup([post]);
    expect((await batch.posts.list('tea')).items[0]?.order).toEqual(order);
    expect((await loadTastingSnapshots(batch.client, [12])).get('12')?.order).toEqual(order);
  });

  it('does not require the migration when no options were selected', async () => {
    const { rankings, rpc } = setup(ranking);
    await rankings.submitRanking({ ...placement, order: {} });
    await rankings.rerankBev({ ...placement, order: {} });
    expect(rpc).toHaveBeenNthCalledWith(1, 'submit_ranking', expect.not.objectContaining({ p_order: {} }));
    expect(rpc).toHaveBeenNthCalledWith(2, 'rerank_bev', expect.anything());
    const tasting = setup(post);
    await tasting.posts.log({ ...input, order: {} });
    expect(tasting.rpc).toHaveBeenCalledExactlyOnceWith('log_tasting', expect.not.objectContaining({ p_order: {} }));
  });

  it('a missing RPC never retries a customized write without its order', async () => {
    const { posts, rankings, usuals, rpc, snapshots } = setup(null, { code: 'PGRST202', message: 'Unavailable' });
    await expect(usuals.list()).resolves.toEqual([]);
    for (const work of [
      () => posts.log(input),
      () => rankings.submitRanking(placement),
      () => rankings.rerankBev(placement),
      () => usuals.save(usual),
      () => usuals.remove(usual),
    ])
      await expect(work()).rejects.toMatchObject({ code: 'unsupported' });
    expect(rpc).toHaveBeenCalledTimes(6);
    expect(snapshots.invalidate).not.toHaveBeenCalled();
  });

  it('rejects malformed orders and stale input before sending any RPC', async () => {
    const { posts, rankings, usuals, rpc } = setup();
    for (const bad of [{ sweetness: 101 }, { milk: ' ' }, { extras: 'x'.repeat(101) }, { extras: 'x\u2028y' }]) {
      await expect(posts.log({ ...input, order: bad })).rejects.toMatchObject({ code: 'validation' });
      await expect(rankings.rerankBev({ ...placement, order: bad })).rejects.toMatchObject({ code: 'validation' });
      await expect(usuals.save({ ...input, order: bad })).rejects.toMatchObject({ code: 'validation' });
    }
    await expect(usuals.remove({ ...usual, revision: 0 })).rejects.toMatchObject({ code: 'validation' });
    await expect(usuals.save({ ...usual, replace: { id: '', revision: 1 } })).rejects.toMatchObject({ code: 'validation' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('reads and writes only the private preparation and its revision', async () => {
    expect(await setup([usual]).usuals.list()).toEqual([usual]);
    const { usuals, rpc } = setup(usual);
    await usuals.save(usual);
    await usuals.save({ ...usual, replace: usual });
    await usuals.remove(usual);
    expect(rpc.mock.calls).toEqual([
      ['save_drink_usual', { p_bev_id: 'tea', p_order: order, p_id: null, p_revision: null }],
      ['save_drink_usual', { p_bev_id: 'tea', p_order: order, p_id: usual.id, p_revision: 1 }],
      ['remove_drink_usual', { p_id: usual.id, p_revision: 1 }],
    ]);
    await expect(setup(null, { code: '23505', message: 'BEVI_STALE_USUAL' }).usuals.remove(usual)).rejects.toMatchObject({
      code: 'conflict',
    });
    await expect(setup(null, { code: '42501', message: 'BEVI_UNAUTHORIZED' }).usuals.list()).rejects.toMatchObject({
      code: 'unauthorized',
    });
    await expect(setup([{ ...usual, order: null }]).usuals.list()).rejects.toMatchObject({ code: 'unknown' });
  });

  it('never offers an invalid or non-editable usual for one-tap posting', async () => {
    for (const invalid of [
      null,
      {},
      [null],
      [{ ...usual, name: ' ' }],
      [{ ...usual, id: 'invalid' }],
      [{ ...usual, revision: 0 }],
      [{ ...usual, score: 11 }],
      [{ ...usual, score: -1 }],
      [{ ...usual, brand: {} }],
    ])
      await expect(setup(invalid).usuals.list()).rejects.toMatchObject({ code: 'unknown' });
    const unranked = { ...usual, score: null };
    expect(await setup([unranked]).usuals.list()).toEqual([unranked]);
  });

  it('requires authentication for every usual operation', async () => {
    const { usuals, getUser, rpc } = setup();
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    for (const work of [() => usuals.list(), () => usuals.save(usual), () => usuals.remove(usual)])
      await expect(work()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
