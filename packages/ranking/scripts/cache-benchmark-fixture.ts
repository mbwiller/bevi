// Deterministic synthetic load, not evaluation data or a quality model.
import { createPrng, populationStats, RANKING_VERSION, storedScore, type BevFeatures, type Bucket, type PredictionSnapshot } from '../src/index.ts';

export function cacheBenchmarkFixture(count: number, users: number, history: number): PredictionSnapshot {
  const rand = createPrng(`cache-benchmark:${count}:${users}:${history}`);
  const ids = Array.from({ length: count }, (_, i) => `bev-${String(i).padStart(6, '0')}`);
  const bevs: PredictionSnapshot['bevs'] = {};
  const people: PredictionSnapshot['users'] = {};
  const rankings: PredictionSnapshot['rankings'] = [];
  const itemScores = new Map<string, number[]>();
  for (const [i, id] of ids.entries()) {
    bevs[id] = {
      id, categoryId: `category-${i % 16}`, brandKey: ` Brand   ${i % 47} `,
      flavorTokens: [`flavor-${i % 11}`, `flavor-${i % 7}`, 'citrus'],
      priceTier: (1 + i % 4) as BevFeatures['priceTier'], isAlcoholic: i % 16 > 11,
      ratingCount: 0, mean: 0, stddev: 0,
    };
  }
  for (let u = 0; u < users; u++) {
    const id = `user-${u}`;
    const selected = new Set<string>();
    while (selected.size < Math.min(history, count)) {
      const hot = rand() < 0.35;
      selected.add(ids[Math.floor(rand() * (hot ? Math.min(count, Math.max(20, history * 2)) : count))]!);
    }
    const buckets: Record<Bucket, string[]> = { LOVED: [], FINE: [], DISLIKED: [] };
    for (const bevId of selected) {
      const p = rand();
      buckets[p < 0.42 ? 'LOVED' : p < 0.8 ? 'FINE' : 'DISLIKED'].push(bevId);
    }
    const scores: number[] = [];
    for (const bucket of ['LOVED', 'FINE', 'DISLIKED'] as const) {
      const list = buckets[bucket];
      for (const [position, bevId] of list.entries()) {
        const score = storedScore(position, list.length, bucket);
        scores.push(score);
        rankings.push({ userId: id, bevId, score });
        const all = itemScores.get(bevId) ?? [];
        all.push(score);
        itemScores.set(bevId, all);
      }
    }
    people[id] = { id, stats: populationStats(scores), categoryStats: {}, canSeeAlcohol: u % 3 !== 0 };
  }
  for (const [id, scores] of itemScores) {
    const s = populationStats(scores);
    Object.assign(bevs[id]!, { ratingCount: s.n, mean: s.mean, stddev: s.stddev });
  }
  const global = populationStats(rankings.map(r => r.score));
  return {
    version: RANKING_VERSION, generatedAt: '2026-12-07T00:00:00Z',
    global: { mean: global.mean, stddev: global.stddev, byCategoryMean: {} },
    bevs, users: people, rankings, viewer: { id: 'user-0', picks: ['category-0', 'category-2'] },
  };
}
