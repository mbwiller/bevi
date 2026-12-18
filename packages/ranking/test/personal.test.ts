import { describe, expect, it } from 'vitest';
import {
  PERSONAL, answer, currentPrompt, layer1, layer2, placementResult, predictScore, recommend, startPlacement,
  undo, userSimilarity, type PredictionSnapshot, type Preparation,
} from '../src/index.ts';
import { bobaSnapshot, teaSnapshot } from './personal-fixture.ts';
import { policyBev } from './recommendation-policy-fixture.ts';
import { buildSnapshot } from './snapshot-fixture.ts';

const options = { ordering: 'personal', seed: 'u:day', n: 20 } as const;
const predict = (s: PredictionSnapshot, id: string) => predictScore(s, 'u', id);
const list = (s: PredictionSnapshot) => recommend(s, 'u', options);

describe('independent evidence', () => {
  it('gives no confidence to price alone', () => {
    const sodas = Array.from({ length: 12 }, (_, i) => policyBev(String(i), 'soda'));
    const s = buildSnapshot(sodas.map((b) => ({ userId: 'u', bevId: b.id, score: 8.5 })), [...sodas, policyBev('water', 'water')]);
    expect(layer1(s, 'u', 'water')).toMatchObject({ confidence: 0, parts: { content: 0 } });
  });

  it('separates relative order from agreement on actual buckets', () => {
    const bevs = Array.from({ length: 6 }, (_, i) => policyBev(String(i), 'tea'));
    // Other users' sixth drink is at their mean, preserving the order and centre of the shared five.
    const rows = [9.5, 9.5, 6.5, 3.5].flatMap((hi, u) =>
      bevs.slice(0, u ? 6 : 5).map((b, i) => ({ userId: String(u), bevId: b.id, score: hi - (i === 5 ? 2 : i) * 0.4 })));
    const s = buildSnapshot(rows, bevs);
    expect(userSimilarity(s, '0', '1')).toBeCloseTo(1);
    expect(userSimilarity(s, '0', '2')).toBeCloseTo(0.5);
    expect(userSimilarity(s, '0', '3')).toBe(0);
    expect(layer2(s, '0', '5').neighbours).toEqual(['1', '2']);
  });

  it.each([true, false])('learns a consistent direction across brands, less sweet = %s', (less) => {
    const s = teaSnapshot([less, less]);
    const a = predict(s, less ? 'l0' : 'h0');
    const b = predict(s, less ? 'h0' : 'l0');
    expect(a.sweetnessMatch).toBe(less ? 'less' : 'more');
    expect(a.z - b.z).toBeCloseTo(2 * PERSONAL.sweetness);
    expect(a.confidence).toBe(b.confidence);
    expect(b.avoidDiscovery).toBe(true);
    expect(predict(s, 'neutral').sweetnessMatch).toBeUndefined();
    expect(predictScore(s, 'someone-else', a.bevId).sweetnessMatch).toBeUndefined();
    expect(list(s).slice(0, 4).every((x) => x.sweetnessMatch === a.sweetnessMatch)).toBe(true);
  });

  it('abstains on sparse, ambiguous, customized and mismatched evidence', () => {
    const same = teaSnapshot();
    for (const b of Object.values(same.bevs)) b.brandKey = 'same';
    const generic = teaSnapshot();
    generic.bevs['low-0']!.brandKey = generic.bevs['high-0']!.brandKey = 'Generic';
    const noLeaf = teaSnapshot();
    delete noLeaf.bevs['low-0']!.leafCategoryId;
    const mixed = teaSnapshot();
    mixed.bevs['high-1']!.taste!.caffeine = 3;
    const missing = teaSnapshot();
    delete missing.bevs['high-1']!.taste;
    const other = teaSnapshot();
    other.bevs.l0!.taste!.serve = 'hot';
    const custom = teaSnapshot(undefined, { orders: { 'low-1': { order: {} } } });
    for (const s of [same, generic, noLeaf, missing, mixed, other, custom, teaSnapshot([true]), teaSnapshot([true, true, false])]) {
      expect(predict(s, 'l0').sweetnessMatch).toBeUndefined();
    }
  });
});

describe('private explanations for negative feedback', () => {
  it.each(['too_bitter', 'just_this', 'preparation'] as const)('%s keeps a drink tried without training on the whole category', (reason) => {
    const s = teaSnapshot([true], { reasons: { 'high-0': reason } });
    expect(layer1(s, 'u', 'h0').parts.affinity).toBeGreaterThan(0);
    expect(predict(s, 'h0').avoidDiscovery).toBeUndefined();
    expect(list(s).map((x) => x.bevId)).not.toContain('high-0');
  });
  it('transfers too sweet only to comparable drinks with equal or higher perceived sweetness', () => {
    const s = teaSnapshot([true], { reasons: { 'high-0': 'too_sweet' } });
    s.bevs.h1!.taste!.carbonated = true;
    expect(predict(s, 'h0').avoidDiscovery).toBe(true);
    for (const id of ['h1', 'l0', 'water', 'neutral']) expect(predict(s, id).avoidDiscovery).toBeUndefined();
    const modified = teaSnapshot([true], { reasons: { 'high-0': 'too_sweet' }, orders: { 'high-0': { order: { sweetness: 100 } } } });
    expect(predict(modified, 'h0').avoidDiscovery).toBeUndefined();
  });
  it('uses a hide reason without counting the drink as ranked, and reset removes its effect', () => {
    const s = teaSnapshot([], { reasons: { h2: 'too_expensive' } });
    s.bevs.h0!.priceTier = 1;
    s.bevs.h1!.priceTier = 4;
    expect(predict(s, 'h1')).toMatchObject({ avoidDiscovery: true, confidence: 0, z: -PERSONAL.feedback });
    expect(predict(s, 'h0').z).toBe(0);
    expect(predict(s, 'water').z).toBe(0);
    expect(predict(teaSnapshot([]), 'h1').z).toBe(0);
    expect(list(s).some((x) => x.bevId === 'h1' && x.isExploration)).toBe(false);
  });
});

describe('suggest a complete, repeatable preparation', () => {
  const order: Preparation = { milk: 'Oat', sweetness: 0, ice: 'none' };
  const yes = { order, again: true };
  it.each(['preparation', 'just_this', 'too_bitter', 'too_expensive', 'too_sweet', undefined] as const)(
    'scopes a customized dislike to its stated reason (%s)', (reason) => {
      const s = bobaSnapshot({
        orders: { one: { order }, two: { order }, three: { order } },
        reasons: reason ? { three: reason } : {},
      }, 2);
      s.bevs.three!.priceTier = 4;
      s.bevs.four!.priceTier = 1;
      // A bad batch or a price objection to a pricier drink says nothing about the preparation.
      const hint = predict(s, 'four').suggestedOrder;
      if (!reason || reason === 'too_sweet') expect(hint).toBeUndefined();
      else expect(hint).toEqual({ count: 2, order });
    },
  );
  it('uses two current drinks, counts explicit repeats on Fine and preserves zero and no ice', () => {
    const s = bobaSnapshot({ orders: { one: { order: { ...order, milk: 'oat' } }, three: yes } });
    const result = predict(s, 'four');
    expect(result.suggestedOrder).toEqual({ count: 2, order: { ...order, milk: 'oat' } });
    expect(list(s)[0]!.suggestedOrder).toEqual(result.suggestedOrder);
    expect(predictScore(s, 'v', 'four').suggestedOrder).toBeUndefined();
    result.suggestedOrder!.order.milk = 'edited';
    expect(predict(s, 'four').suggestedOrder!.order.milk).toBe('oat');
  });
  it('withholds suggestions for unranked inputs, conflicting combinations, a veto or a different kind', () => {
    const other = bobaSnapshot();
    other.bevs.four!.leafCategoryId = 'fruit';
    const packaged = bobaSnapshot();
    packaged.bevs.four!.customizable = false;
    for (const s of [
      other, packaged, bobaSnapshot({ orders: { one: yes, missing: yes } }),
      bobaSnapshot({ orders: { one: yes, three: { order } } }),
      bobaSnapshot({ orders: { one: yes, two: yes, three: { order, again: false } } }),
      bobaSnapshot({ orders: { one: yes, two: yes, three: { order: { ice: 'light' }, again: true } } }),
      bobaSnapshot({ orders: { one: { order: {} }, two: { order: {} } } }),
    ]) expect(predict(s, 'four').suggestedOrder).toBeUndefined();
  });
});

describe('stable matches and measured discovery', () => {
  it('keeps two stable, rotates the next two, and fills fifth with a fresh discovery', () => {
    const s = teaSnapshot([]);
    const first = list(s);
    expect(first[4]!.isExploration).toBe(true);
    const fresh = teaSnapshot([], { seen: Object.fromEntries(first.slice(0, 5).map((x) => [x.bevId, 1])) });
    const next = list(fresh);
    expect(next.slice(0, 2)).toEqual(first.slice(0, 2));
    expect(next.slice(2, 5).every((x) => !first.slice(0, 5).some((y) => y.bevId === x.bevId))).toBe(true);
    const expired = teaSnapshot([], { seen: Object.fromEntries(first.map((x) => [x.bevId, 8])) });
    expect(list(expired)).toEqual(first);
  });
  it('uses unmodified scores despite brand diversity and falls back when no discovery is eligible', () => {
    const s = teaSnapshot([true, true]);
    s.bevs.l0!.brandKey = s.bevs.l1!.brandKey = 'a';
    const r = list(s);
    expect(r.slice(0, 2).map((x) => x.bevId)).toEqual(['l0', 'l2']);
    for (const x of r) expect(x.score).toBe(predict(s, x.bevId).score);
    expect(recommend(s, 'u', { ...options, epsilon: 1 }).filter((x) => x.isExploration && x.bevId.startsWith('h'))).toEqual([]);
  });
});

describe('near-previous questions', () => {
  it('preserves the tie convention, log, undo and fallback to anchored placement', () => {
    const input = { bevId: 'x', bucket: 'LOVED', nearPrevious: true, orderedBevIds: ['a', 'x', 'b', 'c', 'd'], tiers: [1, 1, 2, 1, 1] } as const;
    const s = startPlacement(input);
    expect(currentPrompt(s)?.comparedBevId).toBe('b');
    expect(undo(answer(s, 'TIE'))).toEqual(s);
    expect(placementResult(answer(s, 'TIE'))).toMatchObject({ insertIndex: 2, expectedBucketSize: 4, comparisons: [{ winnerBevId: 'b', loserBevId: 'x', tie: true }] });
    expect(startPlacement({ ...input, bevId: 'other' })).toEqual(startPlacement({ ...input, bevId: 'other', nearPrevious: false }));
  });
});
