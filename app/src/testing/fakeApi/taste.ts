// The fake mirrors the optional private part of get_prediction_snapshot. The
// ranking package owns every inference and ordering decision.
import { localDayKey, PERSONAL, type BevFeatures, type Preparation, type ViewerTaste } from '@bevi/ranking';
import type { TasteReason } from '@bevi/shared';

import { CATALOG_FLAVOR_PROFILES } from './catalog';
import type { FakeBev, FakeDb, FakeUser } from './db';

export function catalogTaste(b: FakeBev): Pick<BevFeatures, 'taste' | 'customizable' | 'leafCategoryId'> {
  const profile = CATALOG_FLAVOR_PROFILES.get(b.id);
  const customizable = !b.barcode && !/\b(bottled|canned|rtd)\b/i.test(b.name)
    && (b.categoryId === 'boba' || (['coffee', 'tea', 'smoothie'].includes(b.categoryId)
      && (!!b.createdById || (b.brand ?? 'generic').toLowerCase() === 'generic'
        || profile?.serve === 'hot' || profile?.serve === 'either')));
  return { taste: profile, customizable, leafCategoryId: b.leafCategoryId };
}

export function viewerTaste(db: FakeDb, me: FakeUser, now: string, visible: Set<string>): ViewerTaste {
  const ranked = new Map(db.rankings.filter((r) => r.userId === me.id && visible.has(r.bevId)).map((r) => [r.bevId, r]));
  const reasons: Record<string, TasteReason> = {};
  const orders: Record<string, { order: Preparation; again?: boolean }> = {};
  for (const { userId, rankingId, record } of Object.values(db.tastingPosts ?? {})) {
    if (userId !== me.id || !rankingId || rankingId !== ranked.get(record.bevId)?.id || !record.order) continue;
    const { ice, sweetness, milk } = record.order;
    const order: Preparation = {};
    if (milk) order.milk = milk;
    if (ice) order.ice = ice;
    if (sweetness !== undefined) order.sweetness = sweetness;
    orders[record.bevId] = { order };
  }
  for (const { ownerId, answer } of db.tasteAnswers ?? []) {
    const { bevId } = answer;
    if (ownerId !== me.id || !visible.has(bevId)) continue;
    if (answer.kind === 'hidden') {
      if (!ranked.has(bevId) && answer.reason) reasons[bevId] = answer.reason;
    } else if (ranked.get(bevId)?.id === answer.rankingId) {
      if (answer.reason) reasons[bevId] = answer.reason;
      if (answer.orderAgain !== null && orders[bevId]) orders[bevId].again = answer.orderAgain;
    }
  }
  const seen: Record<string, number> = {};
  // Date-only local keys make the difference independent of daylight-saving hours.
  const today = Date.parse(localDayKey(now, me.timezone));
  for (const item of db.recommendationImpressions ?? []) {
    if (!visible.has(item.bevId) || db.recommendationRequests?.[item.requestId]?.userId !== me.id) continue;
    const days = (today - Date.parse(localDayKey(item.at, me.timezone))) / 86_400_000;
    if (days >= 1 && days <= PERSONAL.recentDays) seen[item.bevId] = Math.min(days, seen[item.bevId] ?? Infinity);
  }
  return { orders, reasons, seen };
}
