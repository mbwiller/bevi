import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { BevSummary, CategoryId, CreateBevInput, FindDuplicatesInput, IconStatus, UploadMediaInput } from '@bevi/shared';

import { api } from '../client';
import { keys } from '../keys';
import { cursorPaging } from './util';

/** Bev detail. Pass `refetchInterval` to poll while `photoStatus === 'processing'`. */
export function useBev(id: string | undefined, opts: { refetchInterval?: number | false; staleTime?: number } = {}) {
  return useQuery({
    queryKey: keys.bevs.detail(id ?? ''),
    queryFn: () => api.bevs.get(id!),
    enabled: !!id,
    refetchInterval: opts.refetchInterval,
    // Only when asked: an explicit `undefined` would override the client's default.
    ...(opts.staleTime != null && { staleTime: opts.staleTime }),
  });
}

export const BEV_ICON_POLL_INTERVAL_MS = 4_000;
export const BEV_ICON_POLL_WINDOW_MS = 60_000;

/**
 * Keep unsettled work fresh for one minute; the next visit/focus will retry after that.
 *
 * `errored` counts as unsettled. A lookup that failed has no `iconStatus` at all, so
 * keying only on the status would stop the clock on exactly the case that needs another
 * try -- the screen would hold an empty answer until it was opened again.
 */
export function bevIconRefetchInterval(
  state: { status: IconStatus | undefined; errored?: boolean },
  elapsedMs: number,
): number | false {
  const waiting = !!state.errored || state.status === 'pending' || state.status === 'processing';
  return waiting && elapsedMs < BEV_ICON_POLL_WINDOW_MS ? BEV_ICON_POLL_INTERVAL_MS : false;
}

/**
 * A custom Bev's generated illustration; polls unsettled work for at most one minute.
 *
 * `enabled` is the caller's: only a user-created Bev can have one, so the Bev detail
 * screen waits for `createdBy` rather than spending this lookup on every catalog Bev.
 */
export function useBevIcon(id: string | undefined, opts: { enabled?: boolean } = {}) {
  const qc = useQueryClient();
  const pollingStartedAt = useRef<number | null>(null);
  const enabled = !!id && (opts.enabled ?? true);
  const query = useQuery({
    queryKey: keys.bevs.icon(id ?? ''),
    queryFn: async () => (await api.bevs.icons([id!])).find((icon) => icon.bevId === id) ?? null,
    enabled,
    refetchInterval: (query) => {
      const state = { status: query.state.data?.iconStatus, errored: query.state.status === 'error' };
      // The clock survives the deadline so a re-evaluation cannot restart the window;
      // only settling clears it, and a remount gets a fresh ref either way.
      if (bevIconRefetchInterval(state, 0) === false) {
        pollingStartedAt.current = null;
        return false;
      }
      pollingStartedAt.current ??= Date.now();
      return bevIconRefetchInterval(state, Date.now() - pollingStartedAt.current);
    },
  });
  const status = query.data?.iconStatus;
  const url = query.data?.generatedIconUrl;
  useEffect(() => {
    if (!enabled || status !== 'completed' || !url) return;
    const detailKey = keys.bevs.detail(id!);
    const detail = qc.getQueryData<BevSummary>(detailKey);
    // The hero reads the detail, not the polling query. Refresh it once when the
    // illustration arrives; the API still owns decorating summaries with icons.
    if (detail && detail.iconUrl !== url) {
      void qc.invalidateQueries({ queryKey: detailKey, exact: true });
    }
  }, [enabled, id, status, url, qc]);
  return query;
}

/**
 * Finite search for small pickers (ReportSheet uses nine). Kept separate from
 * the catalog's infinite pages; both the shape and page size belong in the key.
 */
export function useBevSearch(q: string, categoryId?: CategoryId, opts: { enabled?: boolean; limit?: number } = {}) {
  return useQuery({
    queryKey: keys.bevs.search(q, categoryId, opts.limit ?? 25),
    queryFn: ({ signal }) => api.bevs.search({ q, categoryId, limit: opts.limit ?? 25, signal }),
    enabled: opts.enabled,
    placeholderData: keepPreviousData,
  });
}

/** Keep prior results visible until the next debounced query resolves. */
export function useCatalogSearch(q: string, categoryId?: CategoryId, opts: { enabled?: boolean; limit?: number } = {}) {
  const query = q.trim().replace(/\s+/g, ' ').toLowerCase();
  const limit = opts.limit ?? 25;
  return useInfiniteQuery({
    queryKey: keys.bevs.catalog(query, categoryId, limit),
    queryFn: ({ pageParam, signal }) => api.bevs.search({ q: query, categoryId, limit, cursor: pageParam, signal }),
    ...cursorPaging,
    enabled: (opts.enabled ?? true) && query.length > 0,
    placeholderData: keepPreviousData,
  });
}

/** Lightweight flags for summary-only surfaces, at most 50 IDs per request. */
export function useBevViewerStates(bevIds: readonly string[], opts: { enabled?: boolean } = {}) {
  const ids = [...new Set(bevIds)].sort();
  return useQuery({
    queryKey: keys.bevs.viewerStates(ids),
    queryFn: async ({ signal }) => {
      const read = api.bevs.getViewerStates;
      if (!read) return [];
      const chunks = [];
      for (let i = 0; i < ids.length; i += 50) chunks.push(read.call(api.bevs, ids.slice(i, i + 50), signal));
      return (await Promise.all(chunks)).flat();
    },
    enabled: (opts.enabled ?? true) && ids.length > 0 && !!api.bevs.getViewerStates,
  });
}

/**
 * "Did you mean…" in the create wizard (up to 5).
 *
 * `keepPrevious` holds the last answer while the next lookup runs, as `useBevSearch` does. The wizard
 * sets it while the person is still typing: every keystroke is a new query key, and without it `data`
 * falls to `undefined` between lookups, so the hints that depend on it flicker and move the fields
 * under the keyboard (BEV-7). Leave it off where an answer must be the answer to what was asked --
 * the duplicates step, which would otherwise show the previous name's matches instead of "Checking
 * Bevi…" while it waits.
 */
export function useLikelyDuplicates(
  input: FindDuplicatesInput,
  opts: { enabled?: boolean; keepPrevious?: boolean } = {},
) {
  const enabled = (opts.enabled ?? true) && input.name.trim().length >= 3;
  return useQuery({
    queryKey: keys.bevs.duplicates(input),
    queryFn: () => api.bevs.findLikelyDuplicates(input),
    enabled,
    // Only while a lookup is coming. A name too short to look up has no next answer to wait for, and a
    // disabled query would hold the last one for good: "4 Bevs like this" under an emptied Name field.
    ...(opts.keepPrevious && enabled ? { placeholderData: keepPreviousData } : {}),
  });
}

/** ≥ 30 age-filtered starter Bevs; the screen picks 10 with a seeded selection. */
export function useStarterCandidates() {
  return useQuery({ queryKey: keys.bevs.starterCandidates(), queryFn: () => api.bevs.getStarterCandidates(), staleTime: Infinity });
}

/** How many neighbours "Bevs like this" shows on Bev detail. */
export const SIMILAR_BEVS_COUNT = 5;

/**
 * "Bevs like this": the heaviest `bev_edges` neighbours of a Bev, most similar first, age-filtered and active
 * only. Empty (not an error) when the Bev has no edges, so the caller renders the row only when non-empty.
 */
export function useSimilarBevs(bevId: string | undefined, n: number = SIMILAR_BEVS_COUNT) {
  return useQuery({
    queryKey: keys.bevs.similar(bevId ?? '', n),
    queryFn: () => api.bevs.similar(bevId!, n),
    enabled: !!bevId,
  });
}

/** Age-filtered categories. */
export function useCategories() {
  return useQuery({ queryKey: keys.categories(), queryFn: () => api.categories.list(), staleTime: Infinity });
}

export function useCreateBev() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBevInput) => api.bevs.create(input),
    onSuccess: (bev) => {
      qc.setQueryData(keys.bevs.detail(bev.id), bev);
      void qc.invalidateQueries({ queryKey: keys.bevs.all, predicate: (q) => q.queryKey[2] !== 'detail' });
    },
  });
}

export function useUploadMedia() {
  return useMutation({ mutationFn: (input: UploadMediaInput) => api.media.upload(input) });
}

export function useReportBev() {
  return useMutation({
    mutationFn: ({ bevId, reason, duplicateOfId }: { bevId: string; reason: string; duplicateOfId?: string }) =>
      api.bevs.report(bevId, reason, duplicateOfId ? { duplicateOfId } : undefined),
  });
}
