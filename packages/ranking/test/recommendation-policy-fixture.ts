import type { BevFeatures, Prediction, PredictionSnapshot } from '../src/index.ts';
import { buildSnapshot } from './snapshot-fixture.ts';

export function policyBev(id: string, categoryId: string): BevFeatures {
  return { id, categoryId, brandKey: categoryId, flavorTokens: [categoryId], priceTier: 2, ratingCount: 0, mean: 0, stddev: 0, isAlcoholic: categoryId === 'beer' };
}

export function negativeExplorationSnapshot(dislikes = 2): PredictionSnapshot {
  const bevs = [policyBev('liked', 'tea'), policyBev('coffee-new', 'coffee'), policyBev('water-new', 'water')];
  const rows = [{ userId: 'u', bevId: 'liked', score: 9 }];
  for (let i = 0; i < dislikes; i++) {
    bevs.push(policyBev(`disliked-${i}`, 'coffee'));
    rows.push({ userId: 'u', bevId: `disliked-${i}`, score: 1 + i });
  }
  const s = buildSnapshot(rows, bevs);
  // Candidate families are uncharted, including the disliked category's new family.
  s.bevGraph = Object.fromEntries(bevs.map(b => [b.id, { community: b.id, pagerank: 0.1, bridge: 0.5 }]));
  s.viewer = { id: 'u', picks: ['coffee'] };
  return s;
}

export function reasonPrediction(parts: Prediction['layer1']['parts'], social = { z: 0, support: 0, neighbours: [] as string[] }, lambda = 0): Prediction {
  return { bevId: 'candidate', z: 0, score: 5, confidence: 0, lambda,
    layer1: { z: 0, confidence: 0, parts }, layer2: social };
}
