import type { NamedBevListDetail, RankedBev } from '@bevi/shared';

import { api } from '@/api/client';
import { CATEGORIES } from '@/lib/categories';
import { controls } from '@/testing/fakeApi';
import { chartWindow, groupDrinks, namedEntries, rankingsOnShelf, shelfCategory, shelfDirectory } from '../shelfModel';

let rankings: RankedBev[];
beforeEach(async () => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
  rankings = (await api.rankings.listMine({ sort: 'score', page: { limit: 50 } })).items;
});

it('covers every category and never folds a restricted category into More drinks', () => {
  expect(shelfDirectory(false, []).map((s) => s.id)).toEqual(['soda', 'cafe', 'more']);
  for (const category of CATEGORIES) {
    const group = shelfCategory(category.id, true);
    expect(group).toBeTruthy();
    expect(shelfCategory(category.id, false)).toBe(category.isAlcoholic ? null : group);
    if (category.isAlcoholic) expect(group).toBe('alcohol');
  }
  expect(shelfCategory('diet_soda', false)).toBe('soda');
  expect(shelfCategory('tea', false)).toBe('cafe');
  expect(shelfCategory('coffee', false)).toBe('cafe');
  expect(shelfCategory('milk', false)).toBe('more');
});

it('keeps the authoritative score including zero, deduplicates pages and distinguishes a bookmark', () => {
  const row = { ...rankings[0]!, score: 0 };
  const saved = [row.bev, rankings[1]!.bev].map((bev) => ({ bev, savedAt: row.createdAt, via: null }));
  const grouped = [...groupDrinks([row, row], saved, true).values()].flat();
  expect(grouped).toHaveLength(2);
  expect(grouped.find((e) => e.bev.id === row.bev.id)).toMatchObject({ ranking: { score: 0 }, saved: true });
  expect(grouped.find((e) => e.bev.id !== row.bev.id)?.ranking).toBeUndefined();
  expect(rankingsOnShelf([row, row], true)).toEqual([row]);
});

it('keeps list membership order separate from score order, with privacy and missing items', async () => {
  const list = await api.lists!.create('Study drinks');
  const entries = rankings.slice(0, 3).reverse();
  const detail: NamedBevListDetail = {
    list, items: entries.map(({ bev }, position) => ({ bev, position, ranked: true })),
  };
  const shelf = shelfDirectory(true, [list]).find((s) => s.list)!;
  expect(namedEntries(detail, rankings, [], true).map((r) => r.ranking)).toEqual(entries);
  expect(rankingsOnShelf(rankings, true, shelf, detail)).toEqual(rankings.slice(0, 3));
  expect(namedEntries(detail, [], [], true)[0]?.ranking).toBeUndefined();
  expect(rankingsOnShelf(rankings, true, shelf)).toEqual([]);
  const readOnly = { ...detail, list: { ...list, canEdit: false } };
  expect(namedEntries(readOnly, rankings, [], true)).toEqual([]);
  expect(rankingsOnShelf(rankings, true, shelf, readOnly)).toEqual([]);
  expect(shelfDirectory(true, [readOnly.list]).some((s) => s.list)).toBe(false);
});

it('preserves server order when scores tie and follows a selection past six or after a removal', () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({
    ...rankings[0]!, score: 7, bev: { ...rankings[0]!.bev, id: String(i) },
  }));
  expect(rankingsOnShelf(rows, true)).toEqual(rows);
  expect(chartWindow(rows, '6')).toEqual({ start: 6, selected: rows[6], bars: rows.slice(6) });
  expect(chartWindow(rows, 'deleted')).toEqual({ start: 0, selected: rows[0], bars: rows.slice(0, 6) });
  expect(chartWindow([])).toEqual({ start: 0, selected: undefined, bars: [] });
});
