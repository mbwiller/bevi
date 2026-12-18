import { TASTE_REASONS, type TasteFeedback } from '@bevi/shared';

import { FakeApi } from '../FakeApi';
import { STORAGE_KEY, type FakeDb, type StorageLike } from '../db';
import { milkTea, seedMilkTea } from '../milkTea';
import { FRIEND, ME } from '../people';
import { viewerTaste } from '../taste';

function setup() {
  const data = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
  };
  const api = new FakeApi({ storage, latency: 0, now: () => new Date('2026-12-16T16:00:00Z') });
  api.signInAs(ME.handle);
  api.emptyUser();
  const read = () => JSON.parse(data.get(STORAGE_KEY)!) as FakeDb;
  const hint = async () => (await api.bevs.get(milkTea.candidate)).prediction?.suggestedOrder;
  return { api, read, hint };
}

it('uses two distinct current customized rankings, with the same private suggestion in list and detail', async () => {
  const { api, hint } = setup();
  const { first } = await seedMilkTea(api);
  const expected = { count: 2, order: milkTea.order };
  expect(await hint()).toEqual(expected);
  const recs = await api.recs.getRecommendations({ categoryId: 'boba', limit: 50 });
  expect(recs.items.find((r) => r.bev.id === milkTea.candidate)?.suggestedOrder).toEqual(expected);
  const before = await api.rankings.listMine();
  const posts = await api.tastings.list(first.bevId);
  const answer = { kind: 'ranking', bevId: first.bevId, rankingId: first.id, reason: null, orderAgain: false } as const;
  await api.recs.setTasteFeedback!(answer);
  expect(await hint()).toBeUndefined();
  expect(await api.rankings.listMine()).toEqual(before);
  expect(await api.tastings.list(first.bevId)).toEqual(posts);
  await api.recs.setTasteFeedback!({ ...answer, orderAgain: null });
  expect(await hint()).toEqual(expected);
  api.signInAs(FRIEND.handle);
  expect(await hint()).toBeUndefined();
  await expect(api.recs.setTasteFeedback!(answer)).rejects.toMatchObject({ code: 'conflict' });
  api.signInAs(ME.handle);
  expect(await hint()).toEqual(expected);
});

it('needs an explicit yes on Fine and retires that answer with the post, even with a usual and quick log', async () => {
  const { api, hint, read } = setup();
  const { second } = await seedMilkTea(api, 'FINE');
  const bevId = second.bevId;
  const [post] = (await api.tastings.list(bevId)).items;
  await api.usuals.save({ bevId, order: milkTea.order });
  await api.tastings.log({ bevId, requestId: '10000000-0000-4000-9000-000000000001', order: milkTea.order });
  expect(await hint()).toBeUndefined();
  const yes = { kind: 'ranking', bevId, rankingId: second.id, orderAgain: true, reason: null } as const;
  await api.recs.setTasteFeedback!(yes);
  expect((await hint())?.count).toBe(2);
  await api.tastings.remove(post!.id);
  expect(await hint()).toBeUndefined();
  expect(read().tasteAnswers).toEqual([]);
  await expect(api.recs.setTasteFeedback!(yes)).rejects.toMatchObject({ code: 'conflict' });
  expect((await api.tastings.list(bevId)).items).toHaveLength(1);
  expect((await api.rankings.listMine()).items).toHaveLength(3);
});

it('keeps two preferred orders when a third had a preparation issue, then respects a sweetness objection', async () => {
  const { api, hint } = setup();
  await seedMilkTea(api);
  const bevId = milkTea.alternative;
  const { ranking } = await api.rankings.submitRanking({
    bevId, bucket: 'DISLIKED', order: milkTea.order, insertIndex: 0, expectedBucketSize: 0, comparisons: [],
  });
  expect(await hint()).toBeUndefined();
  const input = { kind: 'ranking', bevId, rankingId: ranking.id, orderAgain: null } as const;
  await api.recs.setTasteFeedback!({ ...input, reason: 'preparation' });
  expect(await hint()).toEqual({ count: 2, order: milkTea.order });
  await api.recs.setTasteFeedback!({ ...input, reason: 'too_sweet' });
  expect(await hint()).toBeUndefined();
});

it('ties reasons to the exact ranking and rejects unsupported or mismatched answers', async () => {
  const { api, read } = setup();
  const { first } = await seedMilkTea(api);
  const bevId = first.bevId;
  const reason = { kind: 'ranking', bevId, rankingId: first.id, reason: 'preparation', orderAgain: null } as const;
  await expect(api.recs.setTasteFeedback!(reason)).rejects.toMatchObject({ code: 'validation' });
  const no = { ...reason, reason: null, orderAgain: false };
  await api.recs.setTasteFeedback!(no);
  const next = await api.rankings.rerankBev({
    bevId, bucket: 'DISLIKED', expectedBucketSize: 0, insertIndex: 0, comparisons: [],
  });
  expect(first.id).not.toBe(next.ranking.id);
  expect(read().tasteAnswers).toEqual([]);
  await expect(api.recs.setTasteFeedback!(no)).rejects.toMatchObject({ code: 'conflict' });
  await expect(api.recs.setTasteFeedback!({ ...no, rankingId: next.ranking.id })).rejects.toMatchObject({ code: 'validation' });
  const current = { ...reason, rankingId: next.ranking.id };
  for (const choice of TASTE_REASONS) {
    await api.recs.setTasteFeedback!({ ...current, reason: choice });
    expect(read().tasteAnswers?.map((a) => a.answer)).toEqual([{ ...current, reason: choice }]);
  }
  api.setAppConfig({ tasteFeedbackEnabled: false });
  await expect(api.recs.setTasteFeedback!(current)).rejects.toMatchObject({ code: 'unsupported' });
  await api.rankings.removeRanking(bevId);
  expect(read().tasteAnswers).toEqual([]);
});

it('only annotates an existing hide and retires the reason on Undo, reset or account deletion', async () => {
  const { api, read } = setup();
  await seedMilkTea(api);
  const bevId = milkTea.alternative;
  const input = { kind: 'hidden', bevId, reason: 'too_sweet' } as const;
  await expect(api.recs.setTasteFeedback!(input)).rejects.toMatchObject({ code: 'conflict' });
  await api.recs.dismiss!(bevId);
  await expect(api.recs.setTasteFeedback!({ ...input, reason: 'free text' } as unknown as TasteFeedback))
    .rejects.toMatchObject({ code: 'validation' });
  const before = (await api.bevs.get(milkTea.candidate)).prediction!;
  await api.recs.setTasteFeedback!(input);
  expect((await api.bevs.get(milkTea.candidate)).prediction!.score).toBeLessThan(before.score);
  await api.recs.restore!(bevId);
  expect(read().tasteAnswers).toEqual([]);
  expect((await api.bevs.get(milkTea.candidate)).prediction).toEqual(before);
  await expect(api.recs.setTasteFeedback!(input)).rejects.toMatchObject({ code: 'conflict' });
  await api.recs.dismiss!(bevId);
  await api.recs.setTasteFeedback!(input);
  await api.recs.resetHidden!();
  expect(read().tasteAnswers).toEqual([]);
  await api.recs.dismiss!(bevId);
  await api.recs.setTasteFeedback!(input);
  await api.deleteAccount();
  expect(read().tasteAnswers).toEqual([]);
});

it('uses prior local days of actual views only and respects the feature flag', async () => {
  const { api, read, hint } = setup();
  await seedMilkTea(api);
  const recs = await api.recs.getRecommendations({ categoryId: 'boba' });
  const bevId = recs.items[0]!.bev.id;
  const seen = (now: string) => {
    const db = read();
    const me = db.users.find((u) => u.handle === ME.handle)!;
    return viewerTaste(db, me, now, new Set(recs.items.map((r) => r.bev.id))).seen;
  };
  expect(seen('2026-12-17T05:01:00Z')).toEqual({});
  await api.recs.recordImpressions!(recs.requestId!, [{ bevId, position: 0 }]);
  expect(seen('2026-12-17T04:59:00Z')).toEqual({});
  expect(seen('2026-12-17T05:01:00Z')).toEqual({ [bevId]: 1 });
  expect(seen('2026-12-23T16:00:00Z')).toEqual({ [bevId]: 7 });
  expect(seen('2026-12-24T16:00:00Z')).toEqual({});
  expect(await hint()).toBeDefined();
  api.setAppConfig({ tasteFeedbackEnabled: undefined });
  expect(await hint()).toBeUndefined();
  expect((await api.recs.getRecommendations({ categoryId: 'boba' })).items.length).toBeGreaterThan(0);
});
