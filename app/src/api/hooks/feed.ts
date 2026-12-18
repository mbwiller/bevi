import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { isApiError, type CategoryId, type ExplorePost, type FeedItem, type Page } from '@bevi/shared';

import { api } from '../client';
import { keys } from '../keys';
import { cursorPaging, mapCachedItems } from './util';

/** The caller's and followed users' posts, newest first, 20 per page. */
export function useFeed() {
  return useInfiniteQuery({
    queryKey: keys.feed(),
    queryFn: ({ pageParam }) => api.feed.getFeed({ cursor: pageParam, limit: 20 }),
    ...cursorPaging,
  });
}

/** A person's posts (Profile › Activity), newest first, 20 per page. Empty unless it's you or someone you follow. */
export function useUserFeed(userId: string | undefined) {
  return useInfiniteQuery({
    queryKey: keys.feedUser(userId ?? ''),
    queryFn: ({ pageParam }) => api.feed.listUser(userId!, { cursor: pageParam, limit: 20 }),
    ...cursorPaging,
    enabled: !!userId,
  });
}

/**
 * Explore (M-04): read-only posts by people the caller doesn't follow, most popular first, 20 per
 * page; fetched only while `enabled` (the Explore segment is open). The server's cursor freezes the
 * order for the rest of a sequence, so the list never reshuffles under the reader: no refetch on
 * window focus or on reconnect, and a follow only marks it stale (`settleFollow`). `restartExplore`
 * starts over.
 */
export function useExplore({ enabled = true }: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: keys.explore(),
    queryFn: ({ pageParam }) => api.feed.getExplore({ cursor: pageParam, limit: 20 }),
    ...cursorPaging,
    enabled,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * Pull to refresh on Explore: a fresh sequence. Every page but the first is dropped, then the first
 * is fetched again with no cursor, so new posts and the latest order come in and no page from the
 * old sequence (whose cursor froze the old order) is kept or merged.
 */
export function restartExplore(qc: QueryClient): Promise<void> {
  qc.setQueryData<InfiniteData<Page<ExplorePost>, string | undefined>>(keys.explore(), (d) =>
    d && d.pages.length > 1 ? { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) } : d,
  );
  return qc.refetchQueries({ queryKey: keys.explore(), exact: true });
}

/**
 * Every cache that holds FeedItems, by key prefix. `keys.feedUser` sits under `keys.feed()`, so the
 * one prefix covers the feed and every person's Activity. Explore (`keys.explore()`) is not here:
 * its posts are read-only ExplorePosts, with nothing to like or comment on (D-15).
 */
export const FEED_ITEM_PREFIXES = [keys.feed()];

export interface LikeVars {
  /** The FeedItem's id. */
  id: string;
  /** true likes, false unlikes. */
  like: boolean;
}

/**
 * Per post, while taps are in flight: the sequence number of the latest tap, and the like state the
 * server last confirmed (or the cached one before the first tap). Per QueryClient, so each test's
 * client starts clean.
 */
interface LikeChain {
  latest: number;
  confirmed: boolean;
}
const chainsByClient = new WeakMap<QueryClient, Map<string, LikeChain>>();

function chainsFor(qc: QueryClient): Map<string, LikeChain> {
  let chains = chainsByClient.get(qc);
  if (!chains) chainsByClient.set(qc, (chains = new Map()));
  return chains;
}

/** The post's like state as the caches show it, if any cache holds it. */
function cachedLiked(qc: QueryClient, id: string): boolean | undefined {
  let liked: boolean | undefined;
  for (const queryKey of FEED_ITEM_PREFIXES) {
    for (const [, data] of qc.getQueriesData({ queryKey })) {
      mapCachedItems<FeedItem>(data, (item) => {
        if (item.id === id) liked = item.likedByMe;
        return item;
      });
    }
  }
  return liked;
}

/** Sets `likedByMe` on the post in every FeedItem cache, moving `likeCount` by one when it changes. */
function setLiked(qc: QueryClient, id: string, liked: boolean): void {
  for (const queryKey of FEED_ITEM_PREFIXES) {
    qc.setQueriesData({ queryKey }, (data: unknown) =>
      mapCachedItems<FeedItem>(data, (item) =>
        item.id === id && item.likedByMe !== liked
          ? { ...item, likedByMe: liked, likeCount: Math.max(0, item.likeCount + (liked ? 1 : -1)) }
          : item,
      ),
    );
  }
}

/**
 * Like or unlike a post, optimistically: the heart and count change in every FeedItem cache the
 * moment it's tapped. `like` / `unlike` are idempotent and run one at a time in tap order (the
 * mutation `scope`), so rapid taps leave the server in the state of the last tap. Offline, nothing
 * is held for later (mutations run with networkMode 'always', src/api/queryClient.ts): the tap fails
 * at once with 'network' and the heart goes back.
 *
 * Only the latest tap on a post settles it, by writing back the state the server last confirmed:
 * on success that is the tap's own state (re-applied over any refetch that landed meanwhile); when
 * it fails ('network', 'rate_limited', 'not_found', …) the post goes back to the last confirmed one. A per-item restore
 * rather than `snapshot` / `rollback`, so a rollback never undoes another post's like, or a later
 * tap on this one. 'not_found' means the post is gone: the feed refetches.
 *
 * `onFailed` hears about every post whose latest tap failed, as it settles, whichever post was tapped
 * last: the mutation's own `error` (and a callback passed to `mutate`) only ever describes the most
 * recent call, so liking post A, then B, would lose A's failure. The screen keeps one message per
 * post from it (see `likeErrorMessage`).
 */
export function useToggleLike({ onFailed }: { onFailed?: (vars: LikeVars, error: unknown) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, like }: LikeVars) => (like ? api.feed.like(id) : api.feed.unlike(id)),
    scope: { id: 'feed.like' },
    onMutate: async ({ id, like }) => {
      await Promise.all(FEED_ITEM_PREFIXES.map((queryKey) => qc.cancelQueries({ queryKey })));
      const chains = chainsFor(qc);
      const chain = chains.get(id) ?? { latest: 0, confirmed: cachedLiked(qc, id) ?? !like };
      chain.latest += 1;
      chains.set(id, chain);
      setLiked(qc, id, like);
      return { seq: chain.latest };
    },
    onSuccess: (_data, { id, like }) => {
      const chain = chainsFor(qc).get(id);
      if (chain) chain.confirmed = like;
    },
    onSettled: (_data, error, vars, ctx) => {
      const { id } = vars;
      const chains = chainsFor(qc);
      const chain = chains.get(id);
      // A newer tap on this post is queued behind this one: it decides.
      if (!chain || ctx?.seq !== chain.latest) return;
      chains.delete(id);
      // On success too: a feed refetch that started after onMutate's cancel (pull-to-refresh, focus,
      // a Want to Try toggle) can land with the pre-tap state; the confirmed state wins.
      setLiked(qc, id, chain.confirmed);
      if (isApiError(error) && error.code === 'not_found') {
        void Promise.all(FEED_ITEM_PREFIXES.map((queryKey) => qc.invalidateQueries({ queryKey })));
      }
      if (error) onFailed?.(vars, error);
    },
  });
}

/** Bev of the day and Bev of the week (M-05), at the top of the Feed. */
export function useBevOfPeriod() {
  return useQuery({ queryKey: keys.bevOfPeriod(), queryFn: () => api.feed.getBevOfPeriod() });
}

/**
 * Bev leaderboard, 50 per page. Display `row.bayesScore` (the score on this board: per-category
 * boards use the category's prior); `row.bev.bayesScore` carries the same value.
 */
export function useLeaderboardBevs(categoryId?: CategoryId, enabled = true) {
  return useInfiniteQuery({
    enabled,
    queryKey: keys.leaderboard.bevs(categoryId),
    queryFn: ({ pageParam }) => api.leaderboard.bevs({ categoryId, page: { cursor: pageParam, limit: 50 } }),
    ...cursorPaging,
  });
}

/** The points board among everyone on Bevi, 50 per page. `enabled: false` keeps it cached but idle. */
export function useLeaderboardUsers({ enabled = true }: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: keys.leaderboard.users(),
    queryFn: ({ pageParam }) => api.leaderboard.users({ cursor: pageParam, limit: 50 }),
    ...cursorPaging,
    enabled,
  });
}

/**
 * The same board among you and the people you follow (`leaderboard.friends`, contract 2.12.0), 50 per
 * page; `rank` counts within that set. Empty until one of you has ranked a Bev.
 */
export function useLeaderboardFriends({ enabled = true }: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: keys.leaderboard.friends(),
    queryFn: ({ pageParam }) => api.leaderboard.friends({ cursor: pageParam, limit: 50 }),
    ...cursorPaging,
    enabled,
  });
}

/** How often the app config is read again while the app is in front, normally and during maintenance. */
export const APP_CONFIG_POLL_MS = 5 * 60_000;
export const APP_CONFIG_MAINTENANCE_POLL_MS = 60_000;

/**
 * Minimum version and maintenance flag (callable signed out). The version gate (IM-9) reads it.
 *
 * `retry: false`: the poll below is the retry, so a backend outage costs one request per interval,
 * never a burst of backed-off retries. The gate fails open on a failed read. The interval is slow
 * normally (a flipped flag shows within five minutes without a relaunch), a minute while the
 * maintenance screen is up, and React Query pauses it while the app is in the background or offline.
 */
export function useAppConfig() {
  return useQuery({
    queryKey: keys.appConfig(),
    queryFn: () => api.meta.getAppConfig(),
    staleTime: 5 * 60_000,
    retry: false,
    refetchInterval: (query) => (query.state.data?.maintenance ? APP_CONFIG_MAINTENANCE_POLL_MS : APP_CONFIG_POLL_MS),
  });
}
