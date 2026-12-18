import { PERSONAL, type BevFeatures, type PredictionSnapshot, type ViewerTaste } from '../../ranking/src/index.ts';
import { isDrinkOrder } from '../../../shared/src/orders.ts';
import { isTasteReason, type TasteHints } from '../../../shared/src/taste.ts';

function rows(value: unknown): unknown[][] {
  return Array.isArray(value) ? value.filter(Array.isArray) : [];
}

function level(value: unknown): value is 0 | 1 | 2 | 3 {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

/** Decode only visible rows of the optional extension. Old snapshots need no extra round trip. */
export function attachTaste(snapshot: PredictionSnapshot, raw: unknown): void {
  const viewer = snapshot.viewer;
  if (!viewer || !raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const payload = raw as Record<string, unknown>;
  const visible = (id: unknown): id is string => typeof id === 'string'
    && Object.prototype.hasOwnProperty.call(snapshot.bevs, id)
    && (!snapshot.bevs[id]!.isAlcoholic || snapshot.users[viewer.id]?.canSeeAlcohol === true);
  for (const [id, leaf, customizable, base, carbonated, caffeine, sweetness, dairy, serve] of rows(payload.profiles)) {
    if (!visible(id) || (leaf !== null && typeof leaf !== 'string') || typeof customizable !== 'boolean') continue;
    const b: BevFeatures = snapshot.bevs[id]!;
    b.leafCategoryId = leaf;
    b.customizable = customizable;
    if (typeof base === 'string' && base && typeof carbonated === 'boolean' && level(caffeine) && level(sweetness)
      && typeof dairy === 'boolean' && (serve === 'hot' || serve === 'cold' || serve === 'either')) {
      b.taste = { base, carbonated, caffeine, sweetness, dairy, serve };
    }
  }
  const taste: ViewerTaste = {};
  const ranked = new Set(snapshot.rankings.filter((r) => r.userId === viewer.id).map((r) => r.bevId));
  const orders: Record<string, NonNullable<ViewerTaste['orders']>[string]> = Object.create(null);
  for (const [id, order, again] of rows(payload.orders)) {
    if (!visible(id) || !ranked.has(id) || !isDrinkOrder(order)
      || Object.keys(order).some((key) => !['milk', 'sweetness', 'ice'].includes(key))
      || (again !== null && typeof again !== 'boolean')) continue;
    orders[id] = { order: { ...order }, ...(again !== null ? { again } : {}) };
  }
  const reasons: Record<string, NonNullable<ViewerTaste['reasons']>[string]> = Object.create(null);
  for (const [id, reason] of rows(payload.reasons)) {
    if (visible(id) && isTasteReason(reason)) reasons[id] = reason;
  }
  const seen: Record<string, number> = Object.create(null);
  for (const [id, days] of rows(payload.seen)) {
    if (visible(id) && typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= PERSONAL.recentDays) seen[id] = days;
  }
  if (Object.keys(orders).length) taste.orders = orders;
  if (Object.keys(reasons).length) taste.reasons = reasons;
  if (Object.keys(seen).length) taste.seen = seen;
  if (Object.keys(taste).length) viewer.taste = taste;
}

/** Do not spread internal ranking fields into the public API response. */
export function tasteHints(input: TasteHints): TasteHints {
  return {
    ...(input.sweetnessMatch ? { sweetnessMatch: input.sweetnessMatch } : {}),
    ...(input.suggestedOrder ? { suggestedOrder: input.suggestedOrder } : {}),
  };
}
