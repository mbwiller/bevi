import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXPLORE_DISLIKE_MIN, RANKING_VERSION, recommendationReason, recommend, type Prediction, type PredictionSnapshot, type RecommendOptions } from '../src/index.ts';
import { categoryEvidenceOf } from '../src/context.ts';
import { buildSnapshot } from './snapshot-fixture.ts';
import { negativeExplorationSnapshot, policyBev, reasonPrediction } from './recommendation-policy-fixture.ts';

describe('recommendation reasons require positive evidence', () => {
  it('does not let an absent neighbour or content term beat negative evidence', () => {
    expect(recommendationReason(reasonPrediction({ affinity: -1, content: -1, global: -1 }))).toBe('DISCOVER');
    expect(recommendationReason(reasonPrediction({ affinity: -1, content: 0, global: -1 }))).toBe('DISCOVER');
    expect(recommendationReason(reasonPrediction({ affinity: 0, content: 0, global: 0 }))).toBe('DISCOVER');
  });
  it('requires both neighbours and support for a social explanation', () => {
    const parts = { affinity: 0, content: 0, global: 0 };
    expect(recommendationReason(reasonPrediction(parts, { z: 1, support: 1, neighbours: [] }, 0.5))).toBe('DISCOVER');
    expect(recommendationReason(reasonPrediction(parts, { z: 1, support: 0, neighbours: ['v'] }, 0.5))).toBe('DISCOVER');
    expect(recommendationReason(reasonPrediction(parts, { z: 1, support: 1, neighbours: ['v'] }, 0.5))).toBe('NEIGHBOURS');
    expect(recommendationReason(reasonPrediction(parts, { z: -1, support: 1, neighbours: ['v'] }, 0.5))).toBe('DISCOVER');
  });
  it('uses the largest positive blended contribution, retaining the tie order', () => {
    expect(recommendationReason(reasonPrediction({ affinity: 1, content: 1, global: 1 }))).toBe('CATEGORY');
    expect(recommendationReason(reasonPrediction({ affinity: 0.1, content: 0.8, global: 1 }))).toBe('SIMILAR');
    expect(recommendationReason(reasonPrediction({ affinity: 0, content: 0, global: 1 }))).toBe('POPULAR');
  });
});

describe('scope before top-N', () => {
  it('returns a full scoped list even when that category is absent from the global top-N', () => {
    const s = negativeExplorationSnapshot();
    for (let i = 0; i < 35; i++) s.bevs[`tea-${i}`] = policyBev(`tea-${i}`, 'tea');
    for (let i = 0; i < 25; i++) s.bevs[`coffee-${i}`] = policyBev(`coffee-${i}`, 'coffee');
    const opts = { n: 20, seed: 'category-before-limit', epsilon: 0 };
    const global = recommend(s, 'u', opts);
    expect(global.filter(r => s.bevs[r.bevId]?.categoryId === 'coffee')).toHaveLength(0);
    const scoped = recommend(s, 'u', { ...opts, categoryId: 'coffee' });
    expect(scoped).toHaveLength(20);
    expect(scoped.every(r => s.bevs[r.bevId]?.categoryId === 'coffee')).toBe(true);
    expect(recommend(s, 'u', { ...opts, categoryId: 'no-such-category' })).toEqual([]);
    expect(recommend(s, 'u', { ...opts, categoryId: 'water', excludeBevIds: ['water-new'] })).toEqual([]);
  });
  it('does not bypass the age gate, even with a category and exploration share of 1', () => {
    const s = negativeExplorationSnapshot();
    s.users.u!.canSeeAlcohol = false;
    s.bevs.beer = policyBev('beer', 'beer');
    expect(recommend(s, 'u', { n: 20, seed: 'minor', categoryId: 'beer', epsilon: 1 })).toEqual([]);
  });
});

describe('exploration and explicit negative evidence', () => {
  it.each(['category', 'community'] as const)('%s exploration respects repeated dislikes without banning normal candidates', (exploration) => {
    const s = negativeExplorationSnapshot();
    expect(EXPLORE_DISLIKE_MIN).toBe(2);
    const list = recommend(s, 'u', { n: 2, seed: 'negative', epsilon: 1, exploration });
    expect(list).toHaveLength(2);
    expect(list.find(r => r.bevId === 'coffee-new')?.isExploration).toBe(false);
    expect(list.find(r => r.bevId === 'water-new')?.isExploration).toBe(true);
  });
  it('a single dislike is uncertain evidence, not an exploration ban', () => {
    const s = negativeExplorationSnapshot(1);
    const list = recommend(s, 'u', { n: 2, seed: 'one-negative', epsilon: 1 });
    expect(list.find(r => r.bevId === 'coffee-new')?.isExploration).toBe(true);
  });
  it('uses raw DISLIKED buckets, not a category merely below the viewer average', () => {
    const s = negativeExplorationSnapshot();
    const next = buildSnapshot(s.rankings.map(r => ({ ...r, score: r.bevId === 'liked' ? 9 : 5 })), Object.values(s.bevs));
    expect(categoryEvidenceOf(next, 'u').get('coffee')!.sum).toBeLessThan(0);
    expect(categoryEvidenceOf(next, 'u').get('coffee')!.disliked).toBe(0);
    expect(recommend(next, 'u', { n: 2, seed: 'fine', epsilon: 1 }).find(r => r.bevId === 'coffee-new')?.isExploration).toBe(true);
  });
  it('recovers when later feedback removes the strict dislike majority', () => {
    const s = negativeExplorationSnapshot();
    const next = buildSnapshot([...s.rankings, { userId: 'u', bevId: 'okay-1', score: 4 }, { userId: 'u', bevId: 'okay-2', score: 6 }],
      [...Object.values(s.bevs), policyBev('okay-1', 'coffee'), policyBev('okay-2', 'coffee')]);
    expect(categoryEvidenceOf(next, 'u').get('coffee')).toMatchObject({ n: 4, disliked: 2 });
    expect(recommend(next, 'u', { n: 2, seed: 'recovered', epsilon: 1 }).find(r => r.bevId === 'coffee-new')?.isExploration).toBe(true);
  });
  it('counts a duplicated drink only once, using its last score', () => {
    const s = negativeExplorationSnapshot();
    const next = buildSnapshot([...s.rankings, { userId: 'u', bevId: 'disliked-1', score: 6 }], Object.values(s.bevs));
    expect(categoryEvidenceOf(next, 'u').get('coffee')).toMatchObject({ n: 2, disliked: 1 });
  });
});

it('matches the generated recommendation-policy vectors', () => {
  type Case = { fn: 'recommendationReason'; input: Prediction; expected: unknown }
    | { fn: 'recommend'; input: { snapshot: PredictionSnapshot; userId: string; opts: RecommendOptions }; expected: unknown };
  const vectors = JSON.parse(readFileSync(new URL('../../../shared/fixtures/recommendation-policy.vectors.json', import.meta.url), 'utf8')) as { version: string; cases: Case[] };
  expect(vectors.version).toBe(RANKING_VERSION);
  for (const c of vectors.cases) {
    const result = c.fn === 'recommendationReason' ? recommendationReason(c.input) : recommend(c.input.snapshot, c.input.userId, c.input.opts);
    expect(result).toEqual(c.expected);
  }
});
