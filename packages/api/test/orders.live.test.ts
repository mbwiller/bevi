import { describe, expect, it } from 'vitest';
import { createBeviApi } from '../src/index';
import { randomTestUsername } from './testUsername';

const url = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

describe.skipIf(!url || !publishableKey || !/^http:\/\/(?:localhost|127\.0\.0\.1):/.test(url))(
  'drink orders through PostgREST on the local stack',
  () => {
    it('saves a variation, logs it once across retries, and keeps both post snapshots after removing it', async () => {
      const store = new Map<string, string>();
      const api = createBeviApi({
        url: url!,
        publishableKey: publishableKey!,
        authStorage: {
          getItem: (key) => store.get(key) ?? null,
          setItem: (key, value) => void store.set(key, value),
          removeItem: (key) => void store.delete(key),
        },
      });
      await api.signUp({ username: randomTestUsername(), password: 'local-drink-order-test' });
      try {
        await api.profile.updateMe({ onboarded: true });
        expect((await api.meta.getAppConfig()).drinkOrdersEnabled).toBe(true);
        const [bev] = await api.bevs.getStarterCandidates();
        const bevId = bev!.id;
        const initial = { sweetness: 0, ice: 'none' as const, milk: 'Oat' };
        const { ranking } = await api.rankings.submitRanking({
          bevId,
          bucket: 'LOVED',
          insertIndex: 0,
          expectedBucketSize: 0,
          comparisons: [],
          order: initial,
        });
        const usual = await api.usuals!.save({ bevId, order: initial });
        expect(usual).toMatchObject({ bevId, order: initial, revision: 1, score: ranking.score });
        expect(await api.usuals!.list()).toEqual([usual]);
        const next = await api.usuals!.save({ bevId, order: { ...initial, ice: 'light' }, replace: usual });
        await expect(api.usuals!.remove(usual)).rejects.toMatchObject({ code: 'conflict' });
        const input = { bevId, order: next.order, requestId: 'repeat-1' };
        const [one, two] = await Promise.all([api.tastings!.log(input), api.tastings!.log(input)]);
        expect(one).toEqual(two);
        expect((await api.feed.getPost(one.id)).tasting?.order).toEqual(next.order);
        await api.usuals!.remove(next);
        expect(await api.usuals!.list()).toEqual([]);
        expect((await api.tastings!.list(bevId)).items.map((item) => item.order)).toEqual([next.order, initial]);
        expect((await api.rankings.listMine()).items).toMatchObject([{ id: ranking.id, score: ranking.score }]);
        await api.rankings.rerankBev({
          bevId,
          bucket: 'FINE',
          insertIndex: 0,
          expectedBucketSize: 0,
          comparisons: [],
          order: { size: 'Medium' },
        });
        expect((await api.tastings!.list(bevId)).items[0]?.order).toEqual({ size: 'Medium' });
      } finally {
        await api.deleteAccount();
      }
    }, 60_000);
  },
);
