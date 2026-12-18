import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Notification, ProfileRow, ProfileStats } from '@bevi/shared';

import { api } from '../client';
import { keys } from '../keys';
import { cursorPaging, mapCachedItems, resetSocialPlaces, rollback, snapshot } from './util';

export function useFollowers(userId: string | undefined) {
  return useInfiniteQuery({
    queryKey: keys.follows.followers(userId ?? ''),
    queryFn: ({ pageParam }) => api.follows.listFollowers(userId!, { cursor: pageParam }),
    ...cursorPaging,
    enabled: !!userId,
  });
}

export function useFollowing(userId: string | undefined) {
  return useInfiniteQuery({
    queryKey: keys.follows.following(userId ?? ''),
    queryFn: ({ pageParam }) => api.follows.listFollowing(userId!, { cursor: pageParam }),
    ...cursorPaging,
    enabled: !!userId,
  });
}

/** Users with the most rankings the caller doesn't follow. */
export function useSuggested() {
  return useQuery({ queryKey: keys.follows.suggested(), queryFn: () => api.follows.suggested() });
}

const ROW_PREFIXES = [keys.users.all, keys.follows.all, keys.stats.mine(), keys.notifications.list()];

function applyFollow(qc: QueryClient, userId: string, isFollowing: boolean) {
  const patch = (row: ProfileRow) => (row.id === userId ? { ...row, isFollowing } : row);
  qc.setQueryData<ProfileRow>(keys.users.detail(userId), (row) => row && patch(row));
  for (const prefix of [keys.users.all, keys.follows.all]) {
    qc.setQueriesData({ queryKey: prefix }, (data: unknown) => mapCachedItems<ProfileRow>(data, patch));
  }
  // The person in every notification row (T-31): a follow row's pill reads "Following" at once.
  qc.setQueryData(keys.notifications.list(), (data: unknown) =>
    mapCachedItems<Notification>(data, (n) => (n.actors.some((a) => a.id === userId) ? { ...n, actors: n.actors.map(patch) } : n)),
  );
  qc.setQueryData<ProfileStats>(keys.stats.mine(), (s) => s && { ...s, following: Math.max(0, s.following + (isFollowing ? 1 : -1)) });
  qc.setQueryData<ProfileStats>(keys.stats.user(userId), (s) => s && { ...s, followers: Math.max(0, s.followers + (isFollowing ? 1 : -1)) });
}

function settleFollow(qc: QueryClient, userId: string) {
  resetSocialPlaces(qc);
  void qc.invalidateQueries({ queryKey: keys.users.detail(userId) });
  // Suggested keeps the row (now "Following") until the screen refetches on its own.
  void qc.invalidateQueries({ queryKey: keys.follows.all, predicate: (q) => q.queryKey[2] !== 'suggested' });
  void qc.invalidateQueries({ queryKey: keys.stats.all });
  void qc.invalidateQueries({ queryKey: keys.feed() });
  // Explore never shows someone you follow, and an unfollowed person may join it. Stale only: it
  // isn't refetched under the reader (the followed author's posts would jump out mid-scroll); the
  // next fresh sequence (pull to refresh, opening Explore again) drops or adds them.
  void qc.invalidateQueries({ queryKey: keys.explore(), refetchType: 'none' });
  // The inbox is patched above (applyFollow); stale only, like Explore: a refetch now would take
  // the unread tint off rows the person is reading on the Notifications screen. It is read again
  // when that screen is next opened.
  void qc.invalidateQueries({ queryKey: keys.notifications.all, refetchType: 'none' });
  void qc.invalidateQueries({ queryKey: keys.bevs.all }); // Bev detail "friends who've had it"
  // Who is on the Friends board. Only after the server has the follow, never optimistically, so a
  // press doesn't reorder the ranking under the reader; the People board holds its rows still after
  // a press on one of them (`usePointsRanking`). The Everyone board doesn't depend on follows.
  void qc.invalidateQueries({ queryKey: keys.leaderboard.friends() });
}

/** Both follow and unfollow share this key; the variable is the user id. */
export const FOLLOW_MUTATION = ['bevi', 'follow'] as const;

function useFollowMutation(isFollowing: boolean) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: FOLLOW_MUTATION,
    mutationFn: (userId: string) => (isFollowing ? api.follows.follow(userId) : api.follows.unfollow(userId)),
    onMutate: async (userId) => {
      const snap = await snapshot(qc, [...ROW_PREFIXES, keys.stats.user(userId)]);
      applyFollow(qc, userId, isFollowing);
      return { snap };
    },
    onError: (_e, _userId, ctx) => rollback(qc, ctx?.snap),
    onSettled: (_d, _e, userId) => settleFollow(qc, userId),
  });
}

/** Optimistic: `isFollowing` and the counts flip immediately and roll back on error. */
export function useFollow() {
  return useFollowMutation(true);
}

/** Optimistic, like `useFollow`. */
export function useUnfollow() {
  return useFollowMutation(false);
}
