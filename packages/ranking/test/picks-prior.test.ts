import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  categoryAffinity, categoryAffinityFromSum, categoryPickPrior, layer1, predictScore,
  PICK_PRIOR_MAX_RANKINGS, PICK_PRIOR_Z, RANKING_VERSION, recommend, storedScore,
  type BevFeatures, type PredictionSnapshot,
} from '../src/index.ts';
import { buildSnapshot, syntheticSnapshot } from './snapshot-fixture.ts';

function catalogBev(id: string, categoryId: string): BevFeatures {
  return { id, categoryId, brandKey: null, flavorTokens: [], priceTier: 1, ratingCount: 0, mean: 0, stddev: 0, isAlcoholic: categoryId === 'beer' };
}

function starterSnapshot(): PredictionSnapshot {
  const ranked = Array.from({ length: 3 }, (_, i) => catalogBev(`soda-${i}`, 'soda'));
  const candidates = ['coffee', 'energy', 'tea', 'beer'].flatMap(c => Array.from({ length: 20 }, (_, i) => catalogBev(`${c}-${i}`, c)));
  return buildSnapshot(ranked.map((b, i) => ({ userId: 'u', bevId: b.id, score: storedScore(i, 3, 'LOVED') })), [...ranked, ...candidates], { u: false });
}

describe('category-pick priors', () => {
  it('gives the three ordered picks their own prior, and none to other categories', () => {
    const picks = ['coffee', 'energy', 'tea', 'water'];
    expect(picks.map(c => categoryPickPrior(c, picks))).toEqual([...PICK_PRIOR_Z, 0]);
    expect(categoryPickPrior('soda', picks)).toBe(0);
    expect(categoryPickPrior('coffee')).toBe(0);
    expect(categoryAffinity([], categoryPickPrior('coffee', picks))).toBe(0.5);
  });

  it('shrinks the pick contribution and removes it at ten category rankings', () => {
    expect(categoryAffinity([], 0.5)).toBe(0.5);
    expect(categoryAffinity([0], 0.5)).toBeCloseTo(1 / 3, 12);
    expect(categoryAffinity(Array(9).fill(0) as number[], 0.5)).toBeCloseTo(1 / 11, 12);
    expect(categoryAffinity(Array(10).fill(0) as number[], 0.5)).toBe(0);
    expect(categoryAffinity([-1, -1], 0.5)).toBe(-0.25);
  });

  it('has only the specified prior contribution for any category evidence', () => {
    fc.assert(fc.property(
      fc.array(fc.integer({ min: -300, max: 300 }).map(x => x / 100), { maxLength: 25 }),
      fc.constantFrom(...PICK_PRIOR_Z),
      (zs, prior) => {
        const old = categoryAffinity(zs);
        const adjusted = categoryAffinity(zs, prior);
        if (zs.length >= PICK_PRIOR_MAX_RANKINGS) expect(adjusted).toBe(old);
        else expect(adjusted - old).toBeCloseTo(2 * prior / (zs.length + 2), 12);
        expect(categoryAffinityFromSum(zs.reduce((sum, z) => sum + z, 0), zs.length, prior)).toBe(adjusted);
      },
    ), { seed: 20261207, numRuns: 200 });
  });

  it('raises an unranked picked category without changing confidence or anyone else\'s prediction', () => {
    const base = starterSnapshot();
    const picked = { ...base, viewer: { id: 'u', picks: ['coffee', 'energy', 'tea'] } };
    const before = predictScore(base, 'u', 'coffee-0');
    const after = predictScore(picked, 'u', 'coffee-0');
    expect(after.layer1.parts.affinity).toBe(0.5);
    expect(after.score - before.score).toBeCloseTo(0.2, 12);
    expect(after.confidence).toBe(before.confidence);
    expect(after.layer2).toEqual(before.layer2);
    expect(predictScore(picked, 'someone-else', 'coffee-0')).toEqual(predictScore(base, 'someone-else', 'coffee-0'));
    expect(layer1(picked, 'u', 'energy-0').parts.affinity).toBe(0.3);
    expect(layer1(picked, 'u', 'tea-0').parts.affinity).toBe(0.15);
  });

  it('uses the same prior for exploration, including picks with no ranked drinks', () => {
    const base = starterSnapshot();
    const picked = { ...base, viewer: { id: 'u', picks: ['coffee'] } };
    const rows = recommend(picked, 'u', { n: 10, seed: 'picks-exploration', epsilon: 1 });
    expect(rows).toHaveLength(10);
    expect(rows.every(r => r.isExploration)).toBe(true);
    expect(rows.every(r => base.bevs[r.bevId]?.categoryId !== 'coffee')).toBe(true);
  });

  it('does not let a pick bypass the alcohol gate', () => {
    const base = starterSnapshot();
    const rows = recommend({ ...base, viewer: { id: 'u', picks: ['beer'] } }, 'u', { n: 100, seed: 'minor-picks' });
    expect(rows.some(r => base.bevs[r.bevId]?.isAlcoholic)).toBe(false);
  });

  it('keeps absent and empty picks exactly equivalent for scores and complete lists', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 10000 }), seed => {
      const base = syntheticSnapshot(`picks-compat-${seed}`, 8, 35);
      for (const user of Object.keys(base.users).slice(0, 3)) {
        const empty = { ...base, viewer: { id: user, picks: [] } };
        const opts = { n: 20, seed: `picks-compat-${seed}` };
        expect(recommend(empty, user, opts)).toEqual(recommend(base, user, opts));
        for (const b of Object.keys(base.bevs).slice(0, 4)) expect(predictScore(empty, user, b)).toEqual(predictScore(base, user, b));
      }
    }), { seed: 20261207, numRuns: 60 });
  });

  it('matches the generated vectors', () => {
    const vectors = JSON.parse(readFileSync(new URL('../../../shared/fixtures/picks-prior.vectors.json', import.meta.url), 'utf8')) as {
      version: string; cases: Array<{ fn: string; input: { zs: number[]; prior?: number; categoryId: string; picks?: string[] }; expected: number }>;
    };
    expect(vectors.version).toBe(RANKING_VERSION);
    for (const c of vectors.cases) {
      if (c.fn === 'categoryAffinity') expect(categoryAffinity(c.input.zs, c.input.prior)).toBe(c.expected);
      else if (c.fn === 'categoryPickPrior') expect(categoryPickPrior(c.input.categoryId, c.input.picks)).toBe(c.expected);
      else throw new Error(`Unhandled vector ${c.fn}`);
    }
  });
});
