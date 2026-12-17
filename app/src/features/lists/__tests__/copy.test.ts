import type { Recommendation } from '@bevi/shared';
import { reasonText } from '../copy';

const bev: Recommendation['bev'] = {
  id: 'coffee', name: 'Coffee', brand: null, flavor: null, categoryId: 'coffee',
  photoUrl: null, iconUrl: null, iconLabelBand: null, photoStatus: 'ready',
  priceTier: 1, priceEstimated: false, ratingCount: 0, bayesScore: null,
};

it('describes category and content evidence without asserting a Loved ranking', () => {
  expect(reasonText({ bev, reason: 'CATEGORY', isExploration: false })).toBe('Based on your coffee tastes');
  expect(reasonText({ bev, reason: 'SIMILAR', isExploration: false })).toBe('Based on similar Bevs');
  expect(reasonText({ bev: { ...bev, categoryId: 'other' }, reason: 'CATEGORY', isExploration: false })).toBe('Based on your tastes');
});

it('distinguishes the source of rating evidence and exploration', () => {
  expect(reasonText({ bev, reason: 'NEIGHBOURS', isExploration: false })).toBe('People who rank like you');
  expect(reasonText({ bev, reason: 'POPULAR', isExploration: false })).toBe('Based on Bevi ratings');
  expect(reasonText({ bev, reason: 'POPULAR', isExploration: true })).toBe('Something different');
});

it('uses neutral copy for a new reason until its evidence is understood', () => {
  const future = 'DISCOVER' as Recommendation['reason'];
  expect(reasonText({ bev, reason: future, isExploration: false })).toBe('Something to try');
});

it('gives the sweetness direction only when matched, keeping discovery copy neutral', () => {
  const ranked = { bev, reason: 'CATEGORY' as const, isExploration: false };
  expect(reasonText({ ...ranked, sweetnessMatch: 'less' })).toBe('You tend to like less sweet Bevs');
  expect(reasonText({ ...ranked, sweetnessMatch: 'more' })).toBe('You tend to like sweeter Bevs');
  expect(reasonText({ ...ranked, sweetnessMatch: 'less', isExploration: true })).toBe('Something different');
});
