import { MENU_RECHECK_DAYS, type LocalPick, type MenuEvidence, type RecommendationsResult } from '@bevi/shared';
import { MIN_N_USER } from '@bevi/ranking';

import { visibleCategories } from '@/lib/categories';
import type { PickRow } from './FirstPicks';

export type LocalFilter = 'all' | 'saved' | 'friends' | 'noCaffeine';
export interface LocalRow extends PickRow {
  listing: LocalPick;
}

const day = 86_400_000;
export function menuLine(item: MenuEvidence, now = Date.now()): string {
  if (item.source === 'chain') return 'Chain listing · Check this branch';
  const age = item.verifiedAt ? now - Date.parse(item.verifiedAt) : NaN;
  if (!Number.isFinite(age) || age < 0) return 'Branch menu · Date unknown';
  if (age > MENU_RECHECK_DAYS * day) return 'Branch menu · Needs a recheck';
  const days = Math.floor(age / day);
  return days === 0
    ? 'Branch menu · Checked in the last day'
    : `Branch menu · Checked ${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function lateInDay(hour: number) {
  return hour >= 18 || hour < 5;
}

/** Prefer a saved drink first. In the evening, bring known caffeine-free
 * options forward within a group. Preserve server ordering for ties. */
export function localRows(
  matches: readonly LocalPick[],
  recs: RecommendationsResult | undefined,
  adult: boolean,
  filter: LocalFilter,
  hour: number,
): LocalRow[] {
  const allowed = new Set(visibleCategories(adult).map((c) => c.id));
  const predictions = new Map(
    (recs && recs.basedOnCount >= MIN_N_USER ? recs.items : []).map(
      (prediction, position) => [prediction.bev.id, { prediction, position }] as const,
    ),
  );
  const seen = new Set<string>();
  const rows: LocalRow[] = [];
  for (const listing of matches) {
    const { bevId, bev, venue, distanceMeters, saved, friendLoves, caffeine } = listing;
    if (
      bev.id !== bevId ||
      seen.has(bevId) ||
      !allowed.has(bev.categoryId) ||
      (!adult && (venue.placeType === 'liquor' || venue.placeType === 'bar')) ||
      !Number.isFinite(distanceMeters) ||
      distanceMeters < 0 ||
      distanceMeters > 2000
    )
      continue;
    if (
      (filter === 'saved' && !saved) ||
      (filter === 'friends' && friendLoves === 0) ||
      (filter === 'noCaffeine' && caffeine !== 0)
    )
      continue;
    const rec = predictions.get(bevId);
    if (rec && !allowed.has(rec.prediction.bev.categoryId)) continue;
    seen.add(bevId);
    rows.push({
      kind: 'pick',
      item: bev,
      saved,
      listing,
      prediction: rec?.prediction,
      view: rec && recs?.requestId ? { requestId: recs.requestId, bevId, position: rec.position } : undefined,
    });
  }
  return rows.sort(
    (a, b) =>
      Number(b.saved) - Number(a.saved) ||
      (lateInDay(hour) ? Number(b.listing.caffeine === 0) - Number(a.listing.caffeine === 0) : 0),
  );
}
