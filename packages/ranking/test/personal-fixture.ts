import type { BevFeatures, PredictionSnapshot, ViewerTaste } from '../src/index.ts';
import { policyBev } from './recommendation-policy-fixture.ts';
import { buildSnapshot } from './snapshot-fixture.ts';

export function tea(id: string, brand: string, sweetness: 0 | 1 | 2 | 3): BevFeatures {
  return {
    ...policyBev(id, 'tea'), brandKey: brand, leafCategoryId: 'iced_tea',
    taste: { base: 'tea', serve: 'cold', carbonated: false, caffeine: 1, dairy: false, sweetness },
  };
}

export function teaSnapshot(choices = [true, true], taste?: ViewerTaste): PredictionSnapshot {
  const bevs: BevFeatures[] = [];
  const rows: PredictionSnapshot['rankings'] = [];
  for (const [i, less] of choices.entries()) {
    bevs.push(tea('low-' + i, 'brand-' + i, 1), tea('high-' + i, 'brand-' + i, 3));
    rows.push({ userId: 'u', bevId: 'low-' + i, score: less ? 9 : 2 }, { userId: 'u', bevId: 'high-' + i, score: less ? 2 : 9 });
  }
  for (let i = 0; i < 4; i++) bevs.push(tea('l' + i, 'new-' + i, 0), tea('h' + i, 'new-' + i, 3));
  bevs.push(tea('neutral', 'next', 2), policyBev('water', 'water'));
  const s = buildSnapshot(rows, bevs);
  s.viewer = { id: 'u', picks: [], taste };
  return s;
}

export function bobaSnapshot(taste?: ViewerTaste, thirdScore = 6): PredictionSnapshot {
  const ids = ['one', 'two', 'three', 'four'];
  const bevs = ids.map((id) => ({ ...policyBev(id, 'boba'), customizable: true, leafCategoryId: 'classic_milk_tea' }));
  const s = buildSnapshot(ids.slice(0, 3).map((bevId, i) => ({
    userId: 'u', bevId, score: i === 2 ? thirdScore : 9 - i * 1.5,
  })), bevs);
  const order = { milk: 'Oat', ice: 'light', sweetness: 50 } as const;
  s.viewer = { id: 'u', picks: [], taste: taste ?? { orders: { one: { order }, two: { order } } } };
  return s;
}
