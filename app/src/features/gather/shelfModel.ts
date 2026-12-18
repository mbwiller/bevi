import type { BevSummary, CategoryId, NamedBevList, NamedBevListDetail, RankedBev, WantToTryItem } from '@bevi/shared';

import { categoryById } from '@/lib/categories';

export type Shelf = { id: string; label: string; list?: NamedBevList };
export type ShelfEntry = {
  bev: BevSummary;
  ranking?: RankedBev;
  saved: boolean;
  ranked?: boolean;
};

const builtIn = [
  { id: 'alcohol', label: 'Alcohol' },
  { id: 'soda', label: 'Soda' },
  { id: 'cafe', label: 'Café' },
  { id: 'more', label: 'More drinks' },
];

export function shelfDirectory(canSeeAlcohol: boolean, lists: NamedBevList[]): Shelf[] {
  return [
    ...builtIn.filter((s) => canSeeAlcohol || s.id !== 'alcohol'),
    ...lists.filter((l) => l.canEdit).map((list) => ({ id: 'list-' + list.id, label: list.name, list })),
  ];
}

/** Unknown categories stay hidden until we know their age rules. */
export function shelfCategory(id: CategoryId, canSeeAlcohol: boolean) {
  const category = categoryById(id);
  if (!category) return null;
  if (category.isAlcoholic) return canSeeAlcohol ? 'alcohol' : null;
  if (id === 'soda' || id === 'diet_soda') return 'soda';
  if (id === 'tea' || id === 'coffee') return 'cafe';
  return 'more';
}

/** A current score wins over the same Bev on another page. Never count a saved Bev twice. */
export function groupDrinks(ranked: RankedBev[], saved: WantToTryItem[], canSeeAlcohol: boolean) {
  const groups = new Map<string, ShelfEntry[]>();
  const seen = new Map<string, ShelfEntry>();
  function add(entry: ShelfEntry) {
    const id = shelfCategory(entry.bev.categoryId, canSeeAlcohol);
    if (!id) return;
    const known = seen.get(entry.bev.id);
    if (known) {
      if (entry.saved) known.saved = true;
      return;
    }
    seen.set(entry.bev.id, entry);
    const rows = groups.get(id) ?? [];
    rows.push(entry);
    groups.set(id, rows);
  }
  for (const ranking of ranked) add({ ranking, bev: ranking.bev, saved: false });
  for (const { bev } of saved) add({ bev, saved: true });
  return groups;
}

export function namedEntries(
  detail: NamedBevListDetail | undefined,
  ranked: RankedBev[],
  saved: WantToTryItem[],
  canSeeAlcohol: boolean,
): ShelfEntry[] {
  if (!detail?.list.canEdit) return [];
  const score = new Map(ranked.map((r) => [r.bev.id, r]));
  const bookmarks = new Set(saved.map((w) => w.bev.id));
  return detail.items.filter(({ bev }) => shelfCategory(bev.categoryId, canSeeAlcohol))
    .map(({ bev, saved, ranked }) => ({
      bev, ranking: score.get(bev.id), ranked, saved: bookmarks.has(bev.id) || saved === true,
    }));
}

/** Filter in server order. Position is local to a bucket, so it cannot order all three together. */
export function rankingsOnShelf(
  rankings: RankedBev[], canSeeAlcohol: boolean, shelf?: Shelf, detail?: NamedBevListDetail,
) {
  const ids = new Set(detail?.list.canEdit ? detail.items.map(({ bev }) => bev.id) : []);
  const seen = new Set<string>();
  return rankings.filter(({ bev }) => {
    const group = shelfCategory(bev.categoryId, canSeeAlcohol);
    if (!group || seen.has(bev.id)) return false;
    seen.add(bev.id);
    return !shelf || (shelf.list ? ids.has(bev.id) : shelf.id === group);
  });
}

export const CHART_GROUP = 6;

export function chartWindow(rows: RankedBev[], selectedId?: string) {
  const index = Math.max(0, rows.findIndex((row) => row.bev.id === selectedId));
  const start = Math.floor(index / CHART_GROUP) * CHART_GROUP;
  return { start, selected: rows[index], bars: rows.slice(start, start + CHART_GROUP) };
}
