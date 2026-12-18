import type { BeviApi } from '@bevi/shared';

/** Call after emptyUser. Keep one unranked drink of the same type for prediction, list and ranking tests. */
export const milkTea = {
  first: 'kung-fu-tea-classic-milk-tea',
  second: 'thai-milk-tea-boba',
  candidate: 'gong-cha-classic-milk-tea',
  alternative: 'oolong-milk-tea-boba',
  order: { milk: 'Oat milk', sweetness: 50, ice: 'light' },
} as const;

export async function seedMilkTea(api: BeviApi, secondBucket: 'LOVED' | 'FINE' = 'LOVED') {
  await api.profile.updateMe({ onboarded: true });
  const first = await api.rankings.submitRanking({
    bevId: milkTea.first, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: 0, comparisons: [],
    order: { ...milkTea.order, size: 'Large', toppings: 'Pearls' },
  });
  const second = await api.rankings.submitRanking({
    bevId: milkTea.second, bucket: secondBucket, insertIndex: 0,
    expectedBucketSize: secondBucket === 'LOVED' ? 1 : 0, comparisons: [],
    order: { ...milkTea.order, extras: 'Extra foam' },
  });
  await api.rankings.submitRanking({
    bevId: 'coca-cola-classic', bucket: 'LOVED', insertIndex: 0,
    expectedBucketSize: secondBucket === 'LOVED' ? 2 : 1, comparisons: [],
  });
  return { first: first.ranking, second: second.ranking };
}
