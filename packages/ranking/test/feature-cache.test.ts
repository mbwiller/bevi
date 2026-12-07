import { describe, expect, it, vi } from 'vitest';
import * as blend from '../src/blend.ts';
import { recommend, type PredictOptions, type RecommendOptions } from '../src/index.ts';
import { snapshotContext } from '../src/context.ts';
import { uncachedPredict } from './layer1-1.9.0.ts';
import { syntheticSnapshot } from './snapshot-fixture.ts';

const MODES: PredictOptions[] = [
  {}, { userSimilarity: 'pearson' }, { userSimilarity: 'stored' },
  { bevSimilarity: 'edges' }, { bevSimilarity: 'edges', userSimilarity: 'stored' },
];

describe('immutable snapshot feature cache', () => {
  it('preserves every prediction field exactly, cold and warm, across users and modes', () => {
    let compared = 0;
    for (let seed = 0; seed < 30; seed++) {
      const s = syntheticSnapshot(`cache-${seed}`, 8, 30 + seed);
      const ids = Object.keys(s.bevs);
      for (const [i, b] of Object.values(s.bevs).entries()) {
        b.brandKey = i % 2 ? '  MIXED   case ' : null;
        b.flavorTokens = [...b.flavorTokens, ...b.flavorTokens];
      }
      if (seed % 3 === 0) delete s.users['user-01']; // Stats-from-rankings fallback.
      if (seed % 4 === 0) delete s.bevs[ids.at(-1)!]; // Previously ranked drink removed.
      if (s.rankings[0]) s.rankings.push({ ...s.rankings[0], score: 2.35 }); // Last duplicate wins.
      s.viewer = { id: 'user-00', picks: seed % 2 ? ['coffee', 'water', 'soda'] : [] };
      s.edges = ids.slice(1, 6).map((b, i) => ({ a: ids[0]!, b, w: 0.3 + i * 0.1 }));
      s.userNeighbours = { 'user-00': [{ userId: 'user-01', sim: 0.7, common: 2 }] };
      const before = JSON.stringify(s);
      for (const user of ['user-00', 'user-01', 'absent']) for (const opts of MODES) {
        for (const id of Object.keys(s.bevs).slice(0, 8)) {
          const expected = uncachedPredict(s, user, id, opts);
          expect(blend.predictScore(s, user, id, opts)).toEqual(expected);
          expect(blend.predictScore(s, user, id, opts)).toEqual(expected);
          compared += 2;
        }
      }
      expect(JSON.stringify(s)).toBe(before);
    }
    expect(compared).toBe(7200);
  });

  it('keeps complete lists identical with the uncached predictor, including community modes', () => {
    let compared = 0;
    for (let seed = 0; seed < 12; seed++) {
      const s = syntheticSnapshot(`cache-lists-${seed}`);
      s.viewer = { id: 'user-00', picks: ['coffee', 'water'] };
      s.bevGraph = Object.fromEntries(Object.keys(s.bevs).map((b, i) => [b, { community: `c${i % 4}`, pagerank: 0.1, bridge: 0.5 }]));
      for (const user of ['user-00', 'user-01', 'absent']) {
        for (const mode of [{}, { diversity: 'community' as const }, { exploration: 'community' as const }]) {
          const opts: RecommendOptions = { n: 20, seed: `list-${seed}`, ...mode };
          const got = recommend(s, user, opts);
          const spy = vi.spyOn(blend, 'predictScore').mockImplementation(uncachedPredict);
          try {
            expect(recommend(s, user, opts)).toEqual(got);
            expect(spy).toHaveBeenCalled();
          } finally { spy.mockRestore(); }
          compared++;
        }
      }
    }
    expect(compared).toBe(108);
  });

  it('a fresh snapshot sees changed rankings, metadata, catalog and picks without leaking viewer state', () => {
    const original = syntheticSnapshot('cache-invalidation');
    original.viewer = { id: 'absent', picks: ['coffee'] };
    const id = Object.keys(original.bevs)[0]!;
    const before = blend.predictScore(original, 'absent', id);
    const next = structuredClone(original);
    next.bevs[id]!.categoryId = 'water';
    next.bevs[id]!.brandKey = 'new brand';
    next.bevs[id]!.flavorTokens = ['new', 'tokens'];
    next.rankings.push({ userId: 'absent', bevId: id, score: 9 });
    next.viewer = { id: 'absent', picks: ['water'] };
    expect(blend.predictScore(next, 'absent', id)).toEqual(uncachedPredict(next, 'absent', id));
    expect(blend.predictScore(next, 'absent', id)).not.toEqual(before);
    expect(blend.predictScore(original, 'absent', id)).toEqual(before);
    expect(blend.predictScore(next, 'user-00', id)).toEqual(uncachedPredict(next, 'user-00', id));
    expect(snapshotContext(next)).not.toBe(snapshotContext(original));
  });

  it('bounds prepared features to catalog entries and does not cache mutable prediction results', () => {
    const s = syntheticSnapshot('cache-size');
    const id = Object.keys(s.bevs)[0]!;
    const first = blend.predictScore(s, 'user-00', id);
    const expected = uncachedPredict(s, 'user-00', id);
    first.layer1.parts.content = 999;
    for (const user of Object.keys(s.users)) recommend(s, user, { n: 20, seed: user });
    expect(blend.predictScore(s, 'user-00', id)).toEqual(expected);
    expect(snapshotContext(s).contentFeatures.size).toBeLessThanOrEqual(Object.keys(s.bevs).length);
    expect(snapshotContext(s).globalScores.size).toBeLessThanOrEqual(Object.keys(s.bevs).length);
  });
});
