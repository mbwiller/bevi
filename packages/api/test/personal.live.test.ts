import { describe, expect, it } from 'vitest';
import { createBeviApi } from '../src/index';
import { randomTestUsername } from './testUsername';

const url = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const local = url && /^http:\/\/(?:127\.0\.0\.1|localhost):/.test(url) && publishableKey;

describe.skipIf(!local)('personal recommendations through local PostgREST', () => {
  it('uses the same preparation in For You and detail and retires it on veto or deletion', async () => {
    const store = new Map<string, string>();
    const api = createBeviApi({
      url: url!, publishableKey: publishableKey!,
      authStorage: {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => void store.set(key, value),
        removeItem: (key) => void store.delete(key),
      },
    });
    await api.signUp({ username: randomTestUsername(), password: 'local-taste-test-only' });
    try {
      await api.profile.updateMe({ onboarded: true });
      expect((await api.meta.getAppConfig()).tasteFeedbackEnabled).toBe(true);
      // Seeded classic milk tea variants with the same leaf and serving style.
      const a = 'bc5baef9-da2c-5d97-a144-7b1a29b51293';
      const b = 'b94f02d4-e57c-57cd-b2fb-ad5cb1d950a5';
      const c = 'a02ba7f4-7ef0-5591-b3d3-0f0fd69aa585';
      const target = 'ed57caab-acac-5cd4-a7b6-9acbe28ca697';
      const order = { milk: 'Oat', sweetness: 0, ice: 'none' as const };
      const start = { insertIndex: 0, expectedBucketSize: 0, comparisons: [] };
      const { ranking } = await api.rankings.submitRanking({ ...start, bevId: a, bucket: 'LOVED', order });
      await api.rankings.submitRanking({ ...start, bevId: b, bucket: 'LOVED', insertIndex: 1, expectedBucketSize: 1, order });
      const negative = await api.rankings.submitRanking({ ...start, bevId: c, bucket: 'DISLIKED' });
      const list = async () => (await api.recs.getRecommendations({ categoryId: 'boba', limit: 50 })).items.find((r) => r.bev.id === target);
      const detail = async () => (await api.bevs.get(target)).prediction?.suggestedOrder;
      expect((await list())?.suggestedOrder).toEqual({ count: 2, order });
      expect(await detail()).toEqual({ count: 2, order });
      const repeat = { kind: 'ranking' as const, bevId: a, rankingId: ranking.id, reason: null };
      await api.recs.setTasteFeedback!({ ...repeat, orderAgain: false });
      expect(await detail()).toBeUndefined();
      await api.recs.setTasteFeedback!({ ...repeat, orderAgain: true });
      expect(await detail()).toEqual({ count: 2, order });
      const dislike = { kind: 'ranking' as const, bevId: c, rankingId: negative.ranking.id, orderAgain: null, reason: 'preparation' as const };
      await api.recs.setTasteFeedback!(dislike);
      await api.rankings.rerankBev({ ...start, bevId: c, bucket: 'FINE' });
      await expect(api.recs.setTasteFeedback!(dislike)).rejects.toMatchObject({ code: 'conflict' });
      await api.recs.dismiss!(target);
      const hide = { kind: 'hidden' as const, bevId: target, reason: 'too_sweet' as const };
      await api.recs.setTasteFeedback!(hide);
      expect(await list()).toBeUndefined();
      await api.recs.restore!(target);
      await expect(api.recs.setTasteFeedback!(hide)).rejects.toMatchObject({ code: 'conflict' });
      expect((await list())?.suggestedOrder).toEqual({ count: 2, order });
      await api.tastings!.remove((await api.tastings!.list(a)).items[0]!.id);
      expect(await detail()).toBeUndefined();
      expect((await api.bevs.get(a)).myRanking).toBeTruthy();
    } finally {
      await api.deleteAccount();
    }
  }, 60_000);
});
