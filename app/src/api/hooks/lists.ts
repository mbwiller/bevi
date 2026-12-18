import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, type Bev, type BevSearchResult, type BevViewerState, type CategoryId, type FeedItem, type Page, type Profile, type ProfileStats, type Session, type WantToTryItem } from '@bevi/shared';

import { refreshSavedNearby } from '@/features/notifications/nearby/reminders';
import { api } from '../client';
import { keys } from '../keys';
import { cursorPaging, filterCachedItems, mapCachedItems, snapshot } from './util';

/** The caller's Want to Try, newest first. */
export function useWantToTry(params?: { query?: string; categoryId?: CategoryId }, enabled = true) {
  return useInfiniteQuery({
    enabled,
    queryKey: keys.wantToTry(params),
    queryFn: ({ pageParam, signal }) => api.wantToTry.list({ ...params, cursor: pageParam, signal }),
    ...cursorPaging,
  });
}

/** Empty `items` below 3 rankings. */
export function useRecommendations(limit = 20, categoryId?: CategoryId, enabled = true) {
  return useQuery({ enabled, queryKey: keys.recommendations(limit, categoryId), queryFn: () => api.recs.getRecommendations({ limit, categoryId }) });
}

export function useRefreshRecommendations() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.recs.refresh(),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.recommendationsAll }),
  });
}

function cachedItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data;
  const value = data as { items?: T[]; pages?: Page<T>[] } | undefined;
  return value?.pages?.flatMap(p => p.items) ?? value?.items ?? [];
}

/** Rendering a search row no longer primes a full-detail cache. */
function cachedSaved(qc: QueryClient, bevId: string): boolean | undefined {
  const detail = qc.getQueryData<Bev>(keys.bevs.detail(bevId));
  if (detail) return detail.inWantToTry;
  for (const [, data] of qc.getQueriesData({ queryKey: keys.bevs.searchAll })) {
    const row = cachedItems<BevSearchResult>(data).find(b => b.id === bevId && b.inWantToTry !== undefined);
    if (row) return row.inWantToTry;
  }
  for (const [, data] of qc.getQueriesData<BevViewerState[]>({ queryKey: keys.bevs.viewerStatesAll })) {
    const state = data?.find(s => s.bevId === bevId);
    if (state) return state.inWantToTry;
  }
  for (const [, data] of qc.getQueriesData({ queryKey: keys.feed() })) {
    const row = cachedItems<FeedItem>(data).find(item => item.bev.id === bevId);
    if (row) return row.inMyWantToTry;
  }
  for (const [, data] of qc.getQueriesData({ queryKey: keys.wantToTry() })) {
    if (cachedItems<WantToTryItem>(data).some(item => item.bev.id === bevId)) return true;
  }
  return undefined;
}

function applySaved(qc: QueryClient, bevId: string, saved: boolean) {
  const wasSaved = cachedSaved(qc, bevId);
  qc.setQueryData<Bev>(keys.bevs.detail(bevId), (b) => b && { ...b, inWantToTry: saved });
  qc.setQueriesData({ queryKey: keys.bevs.searchAll }, (data: unknown) =>
    mapCachedItems<BevSearchResult>(data, b => b.id === bevId ? { ...b, inWantToTry: saved } : b),
  );
  qc.setQueriesData<BevViewerState[]>({ queryKey: keys.bevs.viewerStatesAll }, data =>
    data?.map(s => s.bevId === bevId ? { ...s, inWantToTry: saved } : s),
  );
  // The feed and every person's Activity (keys.feedUser sits under keys.feed()).
  qc.setQueriesData({ queryKey: keys.feed() }, (data: unknown) =>
    mapCachedItems<FeedItem>(data, (item) => (item.bev.id === bevId ? { ...item, inMyWantToTry: saved } : item)),
  );
  if (!saved) qc.setQueriesData({ queryKey: keys.wantToTry() }, (data: unknown) => filterCachedItems<WantToTryItem>(data, (w) => w.bev.id !== bevId));
  let countDelta = 0;
  if (wasSaved !== undefined && wasSaved !== saved) {
    qc.setQueryData<ProfileStats>(keys.stats.mine(), s => {
      if (!s) return s;
      const count = Math.max(0, s.wantToTryCount + (saved ? 1 : -1));
      countDelta = count - s.wantToTryCount;
      return { ...s, wantToTryCount: count };
    });
  }
  return countDelta;
}

const SAVED_MUTATION = ['bevi', 'wantToTry', 'write'] as const;
const SAVED_PREFIXES = [keys.wantToTry(), keys.feed(), keys.stats.mine(), keys.bevs.searchAll, keys.bevs.viewerStatesAll];
interface SavedContext {
  snap: Awaited<ReturnType<typeof snapshot>>;
  countDelta: number;
  accountId: string | undefined;
}
const savedAccount = (qc: QueryClient) => qc.getQueryData<Session | null>(keys.session())?.userId ?? qc.getQueryData<Profile>(keys.me())?.id;

async function beginSaved(qc: QueryClient, bevId: string, saved: boolean): Promise<SavedContext> {
  const accountId = savedAccount(qc);
  const snap = await snapshot(qc, [...SAVED_PREFIXES, keys.bevs.detail(bevId)]);
  if (accountId !== savedAccount(qc)) throw new ApiError('unauthorized', 'Your account changed. Try again.');
  return { snap, countDelta: applySaved(qc, bevId, saved), accountId };
}

/** Reinsert just the removed Bev, keeping any other concurrent list edits. */
function restoreRemovedWant(data: unknown, previous: unknown, bevId: string): unknown {
  if (!data || cachedItems<WantToTryItem>(data).some(w => w.bev.id === bevId)) return data;
  const row = cachedItems<WantToTryItem>(previous).find(w => w.bev.id === bevId);
  if (!row) return data;
  const insert = (items: WantToTryItem[], before: WantToTryItem[]) => {
    const rows = [...items];
    rows.splice(Math.min(Math.max(0, before.findIndex(w => w.bev.id === bevId)), rows.length), 0, row);
    return rows;
  };
  if (Array.isArray(data)) return insert(data, cachedItems(previous));
  const current = data as { items?: WantToTryItem[]; pages?: Page<WantToTryItem>[] };
  const before = previous as typeof current;
  if (current.pages?.length) {
    const page = Math.max(0, Math.min(before.pages?.findIndex(p => p.items.some(w => w.bev.id === bevId)) ?? 0, current.pages.length - 1));
    return { ...current, pages: current.pages.map((p, i) => i === page ? { ...p, items: insert(p.items, before.pages?.[page]?.items ?? []) } : p) };
  }
  return current.items ? { ...current, items: insert(current.items, before.items ?? []) } : data;
}

/** A whole-cache rollback would erase a different Bev saved in the meantime. */
function rollbackSaved(qc: QueryClient, bevId: string, ctx: SavedContext | undefined) {
  if (!ctx || ctx.accountId !== savedAccount(qc)) return;
  for (const [key, previous] of ctx.snap) {
    if (key[1] === 'wantToTry') qc.setQueryData(key, (data: unknown) => restoreRemovedWant(data, previous, bevId));
    else if (key[1] === 'feed') {
      const before = new Map(cachedItems<FeedItem>(previous).filter(item => item.bev.id === bevId).map(item => [item.id, item.inMyWantToTry]));
      qc.setQueryData(key, (data: unknown) => mapCachedItems<FeedItem>(data, item => before.has(item.id) ? { ...item, inMyWantToTry: before.get(item.id)! } : item));
    } else if (key[1] === 'bevs' && key[2] === 'detail' && previous) {
      qc.setQueryData<Bev>(key, b => b && { ...b, inWantToTry: (previous as Bev).inWantToTry });
    } else if (key[1] === 'bevs' && key[2] === 'search') {
      const before = cachedItems<BevSearchResult>(previous).find(b => b.id === bevId);
      if (before) qc.setQueryData(key, (data: unknown) => mapCachedItems<BevSearchResult>(data, b => b.id === bevId ? { ...b, inWantToTry: before.inWantToTry } : b));
    } else if (key[1] === 'bevs' && key[2] === 'viewerStates') {
      const before = (previous as BevViewerState[] | undefined)?.find(s => s.bevId === bevId);
      if (before) qc.setQueryData<BevViewerState[]>(key, data => data?.map(s => s.bevId === bevId ? { ...s, inWantToTry: before.inWantToTry } : s));
    }
  }
  qc.setQueryData<ProfileStats>(keys.stats.mine(), s => s && { ...s, wantToTryCount: Math.max(0, s.wantToTryCount - ctx.countDelta) });
}

function settleSaved(qc: QueryClient, bevId: string, ctx: SavedContext | undefined) {
  if (!ctx || ctx.accountId !== savedAccount(qc)) return;
  void qc.invalidateQueries({ queryKey: keys.bevs.detail(bevId) });
  // Refetch shared lists/counts after the last related write, so another pending
  // optimistic bookmark isn't replaced by a partially committed server answer.
  if (qc.isMutating({ mutationKey: SAVED_MUTATION, predicate: m => (m.state.context as SavedContext | undefined)?.accountId === ctx.accountId }) > 1) return;
  void qc.invalidateQueries({ queryKey: keys.wantToTry() });
  void qc.resetQueries({ queryKey: keys.venues.highlightsAll });
  void refreshSavedNearby();
  void qc.invalidateQueries({ queryKey: keys.stats.mine() });
  void qc.invalidateQueries({ queryKey: keys.feed() });
  void qc.invalidateQueries({ queryKey: keys.bevs.searchAll });
  void qc.invalidateQueries({ queryKey: keys.bevs.viewerStatesAll });
}

/** Optimistic: the bookmark fills immediately and rolls back on error. Idempotent server-side. */
export function useAddWantToTry() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: SAVED_MUTATION,
    mutationFn: ({ bevId, viaUserId }: { bevId: string; viaUserId?: string }) => api.wantToTry.add(bevId, viaUserId),
    onMutate: ({ bevId }) => beginSaved(qc, bevId, true),
    onError: (_e, { bevId }, ctx) => rollbackSaved(qc, bevId, ctx),
    onSettled: (_d, _e, { bevId }, ctx) => settleSaved(qc, bevId, ctx),
  });
}

/** Optimistic, like `useAddWantToTry`; the row leaves the Want to Try list immediately. */
export function useRemoveWantToTry() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: SAVED_MUTATION,
    mutationFn: (bevId: string) => api.wantToTry.remove(bevId),
    onMutate: (bevId) => beginSaved(qc, bevId, false),
    onError: (_e, bevId, ctx) => rollbackSaved(qc, bevId, ctx),
    onSettled: (_d, _e, bevId, ctx) => settleSaved(qc, bevId, ctx),
  });
}
