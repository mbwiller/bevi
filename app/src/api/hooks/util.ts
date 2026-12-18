import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { Page } from '@bevi/shared';

import { usePointsScope } from '@/features/leaderboard/pointsScope';

import { keys } from '../keys';

/** Shared options for every cursor-paginated `useInfiniteQuery`. */
export const cursorPaging = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (last: Page<unknown>) => last.nextCursor ?? undefined,
};

/** Flattens an infinite query's pages for a list component. */
export function flattenPages<T>(data: InfiniteData<Page<T>> | undefined): T[] {
  return data ? data.pages.flatMap((p) => p.items) : [];
}

/** Refresh a live paged search from the beginning, discarding old offsets. */
export async function restartPagedQuery(qc: QueryClient, queryKey: QueryKey): Promise<void> {
  await qc.cancelQueries({ queryKey, exact: true });
  qc.setQueryData<InfiniteData<Page<unknown>>>(queryKey, data => data && {
    pages: data.pages.slice(0, 1), pageParams: [undefined],
  });
  await qc.refetchQueries({ queryKey, exact: true, type: 'active' });
}

type Snapshot = [QueryKey, unknown][];

/** Cancels in-flight reads under each prefix and snapshots them, for optimistic rollback. */
export async function snapshot(qc: QueryClient, prefixes: QueryKey[]): Promise<Snapshot> {
  await Promise.all(prefixes.map((queryKey) => qc.cancelQueries({ queryKey })));
  return prefixes.flatMap((queryKey) => qc.getQueriesData({ queryKey }));
}

export function rollback(qc: QueryClient, snap: Snapshot | undefined): void {
  for (const [key, data] of snap ?? []) qc.setQueryData(key, data);
}

/**
 * Applies `fn` to every item of a cached value that is a list, a `Page`, or an infinite query's
 * `InfiniteData<Page>`; other shapes are returned untouched.
 */
export function mapCachedItems<T>(data: unknown, fn: (item: T) => T): unknown {
  if (Array.isArray(data)) return data.map(fn);
  if (data && typeof data === 'object') {
    const d = data as { items?: T[]; pages?: Page<T>[] };
    if (Array.isArray(d.pages)) return { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map(fn) })) };
    if (Array.isArray(d.items)) return { ...d, items: d.items.map(fn) };
  }
  return data;
}

/** The `mapCachedItems` shapes, dropping the items `keep` refuses. */
export function filterCachedItems<T>(data: unknown, keep: (item: T) => boolean): unknown {
  if (Array.isArray(data)) return data.filter(keep);
  if (data && typeof data === 'object') {
    const d = data as { items?: T[]; pages?: Page<T>[] };
    if (Array.isArray(d.pages)) return { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.filter(keep) })) };
    if (Array.isArray(d.items)) return { ...d, items: d.items.filter(keep) };
  }
  return data;
}

const ANONYMOUS = new Set(['session', 'appConfig', 'checkHandle']);
const isUserQuery = (q: { queryKey: QueryKey }) => !ANONYMOUS.has(String(q.queryKey[1]));

/**
 * Signed out: drop everything that belonged to the previous user, including the People screen's
 * Friends | Everyone choice, so the next account on this tab opens on Friends.
 */
export function clearUserQueries(qc: QueryClient): void {
  qc.removeQueries({ predicate: isUserQuery });
  usePointsScope.getState().reset();
}

/** Signed in (maybe as someone else): reset user data and refetch whatever is on screen. */
export function resetUserQueries(qc: QueryClient): Promise<void> {
  return qc.resetQueries({ predicate: isUserQuery });
}

/** A private answer, hide or removed post can change predictions without changing scores. */
export function invalidateAfterTasteChange(qc: QueryClient): Promise<unknown> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: keys.recommendationsAll }),
    qc.invalidateQueries({ queryKey: keys.bevs.all, predicate: ({ queryKey }) => queryKey[2] === 'detail' }),
    qc.resetQueries({ queryKey: keys.venues.highlightsAll }),
  ]);
}

/** §3: after submitRanking (and rerank/remove) refresh my rankings, the Bev, stats, feed,
 * leaderboard, recommendations, Want to Try (ranking a Bev removes it from there), and the map of
 * where Bevs were had (a ranking can bring a place, and removing one takes its place with it). */
export function invalidateAfterRankingChange(qc: QueryClient): Promise<unknown> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: keys.rankings.all }),
    qc.invalidateQueries({ queryKey: keys.bevs.all }),
    qc.invalidateQueries({ queryKey: keys.stats.all }),
    qc.invalidateQueries({ queryKey: keys.feed() }),
    qc.invalidateQueries({ queryKey: keys.tastings.all }),
    qc.invalidateQueries({ queryKey: keys.usuals.all }),
    qc.resetQueries({ queryKey: keys.venues.highlightsAll }),
    // A ranking can change today's and this week's winner.
    qc.invalidateQueries({ queryKey: keys.bevOfPeriod() }),
    qc.invalidateQueries({ queryKey: keys.leaderboard.all }),
    qc.invalidateQueries({ queryKey: keys.recommendationsAll }),
    qc.invalidateQueries({ queryKey: keys.wantToTry() }),
    qc.invalidateQueries({ queryKey: keys.venues.bevd }),
  ]);
}

/**
 * After `rankings.setVenue`: the place shows on the Bev'd row, on every post about that Bev (the
 * caller's feed, their Activity and Explore) and on the map. No score moved, so nothing else does.
 */
export function invalidateAfterVenueChange(qc: QueryClient): Promise<unknown> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: keys.rankings.all }),
    qc.invalidateQueries({ queryKey: keys.feed() }),
    qc.invalidateQueries({ queryKey: keys.explore() }),
    qc.invalidateQueries({ queryKey: keys.venues.bevd }),
  ]);
}

/** Drop social place results immediately when the set of visible people changes.
 * A refresh alone leaves the last person's avatar and orders visible while offline. */
export function resetSocialPlaces(qc: QueryClient) {
  void qc.resetQueries({ queryKey: keys.venues.highlightsAll });
  void qc.resetQueries({
    queryKey: keys.venues.bevd,
    predicate: ({ queryKey }) => queryKey.at(-1) === 'friends' || queryKey.at(-1) === 'all',
  });
}
