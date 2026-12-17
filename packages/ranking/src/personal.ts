import { PERSONAL } from './constants.ts';
import { snapshotContext } from './context.ts';
import { bucketForScore } from './score.ts';
import { normaliseBrand } from './similarity.ts';
import type { BevFeatures, PredictionSnapshot, Preparation, SuggestedOrder, UserId } from './types.ts';

interface Signals {
  direction: Map<string, number>;
  tooSweet: Map<string, number>;
  tooExpensive: Map<string, number>;
  recipes: Map<string, SuggestedOrder>;
}

const cache = new WeakMap<PredictionSnapshot, Signals>();

// Match controlled pairs *within* a brand and leaf, transfer the direction only
// within the same kind of serving. Missing or inferred profiles never enter.
function family(b: BevFeatures): string | undefined {
  const p = b.taste;
  return p && JSON.stringify([b.categoryId, p.base, p.carbonated, p.caffeine, p.dairy, b.isAlcoholic, p.serve]);
}

function extreme(level: number): number {
  return level <= 1 ? -1 : level === 3 ? 1 : 0;
}

function recipeGroup(b: BevFeatures): string {
  return JSON.stringify([b.categoryId, b.leafCategoryId ?? null, b.taste?.serve ?? null]);
}

function recipe(input: Preparation): Preparation {
  const out: Preparation = {};
  if (input.milk) out.milk = input.milk.trim().replace(/\s+/g, ' ');
  if (input.sweetness !== undefined) out.sweetness = input.sweetness;
  if (input.ice !== undefined) out.ice = input.ice;
  return out;
}

interface Pair {
  key: string;
  brand: string;
  loved: Set<number>;
  disliked: Set<number>;
}

function signals(snapshot: PredictionSnapshot): Signals {
  const hit = cache.get(snapshot);
  if (hit) return hit;
  const viewer = snapshot.viewer!;
  const { orders, reasons } = viewer.taste ?? {};
  const result: Signals = { direction: new Map(), tooSweet: new Map(), tooExpensive: new Map(), recipes: new Map() };
  const pairs = new Map<string, Pair>();
  const ordersByGroup = new Map<string, Map<string, SuggestedOrder>>();
  const scores = snapshotContext(snapshot).scores.get(viewer.id);
  for (const [id, score] of scores ?? []) {
    const b = snapshot.bevs[id];
    if (!b) continue;
    const bucket = bucketForScore(score);
    const custom = orders?.[id];
    if (custom) {
      // A customized drink can't teach us the sweetness of the default recipe.
      if (!b.customizable) continue;
      const order = recipe(custom.order);
      if (Object.keys(order).length === 0) continue;
      const group = recipeGroup(b);
      let variants = ordersByGroup.get(group);
      if (!variants) ordersByGroup.set(group, (variants = new Map()));
      const key = JSON.stringify([order.milk?.toLowerCase(), order.sweetness, order.ice]);
      const entry = variants.get(key) ?? { order, count: 0 };
      // A targeted dislike of the Bev, its price or its preparation isn't a veto
      // on this combination elsewhere. Sweetness is a property of the order.
      const reason = reasons?.[id];
      const veto = bucket === 'DISLIKED' && (!reason || reason === 'too_sweet');
      if (custom.again === false || veto) entry.count = -1;
      else if (entry.count >= 0 && (bucket === 'LOVED' || (bucket === 'FINE' && custom.again))) entry.count++;
      variants.set(key, entry);
      continue;
    }
    const key = family(b);
    const brand = normaliseBrand(b.brandKey);
    if (!key || !brand || brand === 'generic' || !b.leafCategoryId || bucket === 'FINE' || reasons?.[id]) continue;
    const level = extreme(b.taste!.sweetness);
    if (!level) continue;
    const match = JSON.stringify([key, brand, b.leafCategoryId]);
    let pair = pairs.get(match);
    if (!pair) pairs.set(match, (pair = { key, brand, loved: new Set(), disliked: new Set() }));
    (bucket === 'LOVED' ? pair.loved : pair.disliked).add(level);
  }
  const votes = new Map<string, { brands: Set<string>; directions: Set<number> }>();
  for (const { key, brand, loved, disliked } of pairs.values()) {
    for (const preference of loved) {
      if (!disliked.has(-preference)) continue;
      let vote = votes.get(key);
      if (!vote) votes.set(key, (vote = { brands: new Set(), directions: new Set() }));
      vote.brands.add(brand);
      vote.directions.add(preference);
    }
  }
  for (const [key, { brands, directions }] of votes) {
    if (brands.size >= PERSONAL.minBrands && directions.size === 1) result.direction.set(key, [...directions][0]!);
  }
  for (const [key, variants] of ordersByGroup) {
    const positive = [...variants.values()].filter((x) => x.count > 0);
    if (positive.length === 1 && positive[0]!.count >= PERSONAL.minOrders) result.recipes.set(key, positive[0]!);
  }

  for (const [id, reason] of Object.entries(reasons ?? {})) {
    const b = snapshot.bevs[id];
    if (!b) continue;
    const score = scores?.get(id);
    if (score !== undefined && bucketForScore(score) !== 'DISLIKED') continue;
    const key = family(b);
    if (reason === 'too_sweet' && key && !orders?.[id] && b.taste!.sweetness > 0) {
      result.tooSweet.set(key, Math.min(b.taste!.sweetness, result.tooSweet.get(key) ?? Infinity));
    } else if (reason === 'too_expensive') {
      result.tooExpensive.set(b.categoryId, Math.min(b.priceTier, result.tooExpensive.get(b.categoryId) ?? Infinity));
    }
    // No bitterness measurement. That reason, preparation and just_this are item-specific.
  }
  cache.set(snapshot, result);
  return result;
}

export interface Adjustment {
  delta: number;
  sweetnessMatch?: 'less' | 'more';
  suggestedOrder?: SuggestedOrder;
}

/** No viewer data, including preparation hints, is transferable between users. */
export function adjustment(snapshot: PredictionSnapshot, userId: UserId, b: BevFeatures, support: number): Adjustment {
  if (snapshot.viewer?.id !== userId) return { delta: 0 };
  const { direction, tooSweet, tooExpensive, recipes } = signals(snapshot);
  const key = family(b);
  const preference = key ? direction.get(key) ?? 0 : 0;
  const match = b.taste ? preference * extreme(b.taste.sweetness) : 0;
  const negative = (key && b.taste!.sweetness >= (tooSweet.get(key) ?? Infinity))
    || b.priceTier >= (tooExpensive.get(b.categoryId) ?? Infinity);
  const result: Adjustment = { delta: negative ? -PERSONAL.feedback : (match * PERSONAL.sweetness) / (1 + support) };
  if (match > 0 && !negative) result.sweetnessMatch = preference < 0 ? 'less' : 'more';
  const suggestion = b.customizable ? recipes.get(recipeGroup(b)) : undefined;
  if (suggestion && !negative) result.suggestedOrder = { ...suggestion, order: { ...suggestion.order } };
  return result;
}
