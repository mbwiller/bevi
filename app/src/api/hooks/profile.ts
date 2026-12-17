import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, type CategoryId, type Profile, type Session, type UpdateMeInput } from '@bevi/shared';

import { api } from '../client';
import { keys } from '../keys';
import { cursorPaging } from './util';

interface QueryOpts {
  enabled?: boolean;
}

/** The signed-in user's profile; the root gate reads this one query. */
export function useMe(opts: QueryOpts = {}) {
  return useQuery({ queryKey: keys.me(), queryFn: () => api.profile.getMe(), enabled: opts.enabled });
}

/** Another user's profile row (with `isFollowing`). */
export function useUser(id: string | undefined) {
  return useQuery({ queryKey: keys.users.detail(id ?? ''), queryFn: () => api.profile.getUser(id!), enabled: !!id });
}

/** People search (the Search tab's People group). Debounce `q` in the screen. */
export function useUserSearch(q: string, opts: QueryOpts & { limit?: number } = {}) {
  return useInfiniteQuery({
    queryKey: keys.users.search(q),
    queryFn: ({ pageParam }) => api.profile.searchUsers({ q, cursor: pageParam, limit: opts.limit ?? 25 }),
    ...cursorPaging,
    enabled: opts.enabled ?? q.trim().length > 0,
    placeholderData: keepPreviousData,
  });
}

/** Handle availability for the sign-up / edit-profile field. Callable signed out; debounce in the screen. */
export function useCheckHandle(handle: string, opts: QueryOpts = {}) {
  return useQuery({
    queryKey: keys.checkHandle(handle),
    queryFn: () => api.profile.checkHandle(handle),
    enabled: (opts.enabled ?? true) && handle.length > 0,
    staleTime: 10_000,
  });
}

/** `useStats()` = mine; `useStats(id)` = that user's. */
export function useStats(userId?: string) {
  return useQuery({
    queryKey: userId ? keys.stats.user(userId) : keys.stats.mine(),
    queryFn: () => (userId ? api.stats.getUser(userId) : api.stats.getMine()),
  });
}

/** The caller's ranked and total count per category they can see (Bev'd's progress strip). */
export function useCategoryProgress() {
  return useQuery({ queryKey: keys.stats.categoryProgress(), queryFn: () => api.stats.getCategoryProgress() });
}

/** One person's Taste Profile rows (mean per category, highest first); the Taste Profile tab. */
export function useTasteProfile(userId: string | undefined) {
  return useQuery({
    queryKey: keys.stats.tasteProfile(userId ?? ''),
    queryFn: () => api.stats.getTasteProfile(userId!),
    enabled: !!userId,
  });
}

function onProfileSaved(qc: ReturnType<typeof useQueryClient>, profile: Profile) {
  qc.setQueryData(keys.me(), profile);
  qc.setQueryData<Session | null>(keys.session(), (s) => (s ? { ...s, handle: profile.handle } : s));
}

/** Fresh on focus and periodically while visible, so either person's changes are picked up. */
export function useTasteComparison(userId: string) {
  return useInfiniteQuery({
    queryKey: keys.stats.comparison(userId),
    queryFn: ({ pageParam }) => {
      if (!api.stats.compareTastes) throw new ApiError('unknown', 'Taste comparison is unavailable. Try again after updating Bevi.');
      return api.stats.compareTastes(userId, { cursor: pageParam });
    },
    ...cursorPaging, enabled: !!userId, staleTime: 0, refetchInterval: 60_000,
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: UpdateMeInput) => api.profile.updateMe(patch),
    onSuccess: (profile) => {
      onProfileSaved(qc, profile);
      // The profile is embedded in every surface that draws the person (posts, comment authors,
      // people rows, follow lists, the leaderboard), so a new name or photo refreshes them all.
      void qc.invalidateQueries({ queryKey: keys.users.all });
      void qc.invalidateQueries({ queryKey: keys.feed() });
      void qc.invalidateQueries({ queryKey: keys.commentsAll });
      void qc.invalidateQueries({ queryKey: keys.follows.all });
      void qc.invalidateQueries({ queryKey: keys.leaderboard.users() });
      void qc.invalidateQueries({ queryKey: keys.leaderboard.friends() });
    },
  });
}

/** Sets the birthdate once; `canSeeAlcohol` may flip, so every age-filtered read refetches. */
export function useSetBirthDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (date: string) => api.profile.setBirthDate(date),
    onSuccess: (profile) => {
      onProfileSaved(qc, profile);
      void qc.invalidateQueries({ queryKey: keys.categories() });
      void qc.invalidateQueries({ queryKey: keys.stats.all });
      void qc.invalidateQueries({ queryKey: keys.bevs.all });
      void qc.invalidateQueries({ queryKey: keys.bevOfPeriod() });
      void qc.invalidateQueries({ queryKey: keys.leaderboard.all });
      void qc.invalidateQueries({ queryKey: keys.recommendationsAll });
      void qc.resetQueries({ queryKey: keys.venues.highlightsAll });
      void qc.resetQueries({ queryKey: keys.usuals.all });
      // Server-filtered by age too: the feed (and every Activity under it) and Explore.
      void qc.invalidateQueries({ queryKey: keys.feed() });
      void qc.invalidateQueries({ queryKey: keys.explore() });
    },
  });
}

/** The caller's go-to categories (onboarding's quick step), favourite first; `[]` until set. */
export function useCategoryPicks(opts: QueryOpts = {}) {
  return useQuery({ queryKey: keys.categoryPicks(), queryFn: () => api.profile.getCategoryPicks(), enabled: opts.enabled });
}

/** Replaces the go-to categories (0 to `MAX_CATEGORY_PICKS`, favourite first); the saved list becomes the cache. */
export function useSetCategoryPicks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (categoryIds: CategoryId[]) => api.profile.setCategoryPicks(categoryIds),
    onSuccess: (picks) => {
      qc.setQueryData(keys.categoryPicks(), picks);
      void qc.invalidateQueries({ queryKey: keys.recommendationsAll });
      void qc.invalidateQueries({ queryKey: keys.bevs.all });
    },
  });
}
