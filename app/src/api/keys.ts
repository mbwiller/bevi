// TanStack Query keys for every BeviApi read, in one place (DEVELOPMENT-MATT §3). Keys are
// hierarchical so a prefix invalidates a whole family: `keys.rankings.all` covers listMine,
// listUser and listBucket; `keys.bevs.all` covers detail, search, duplicates and starters.

import type { BevdScope, Bucket, CategoryId, FindDuplicatesInput, LatLng, LatLngBounds, RankingSort, VenueFilters } from '@bevi/shared';

const root = ['bevi'] as const;

export interface MyRankingsParams {
  bucket?: Bucket;
  categoryId?: CategoryId;
  sort?: RankingSort;
  query?: string;
  /** Page size; the cursor is managed by the infinite query. */
  limit?: number;
}

export const keys = {
  all: root,
  quickLog: (ownerId: string, bevId: string, variation = '') => [...root, 'quickLog', ownerId, bevId, variation] as const,
  usuals: {
    all: [...root, 'usuals'] as const,
    mine: (ownerId: string) => [...root, 'usuals', ownerId] as const,
  },
  tastings: { all: [...root, 'tastings'] as const, bev: (id: string, ownerId?: string) => [...root, 'tastings', id, ownerId] as const },

  session: () => [...root, 'session'] as const,
  appConfig: () => [...root, 'appConfig'] as const,
  checkHandle: (handle: string) => [...root, 'checkHandle', handle] as const,
  /** `bugs.canReport()`: whether this account may file internal bug reports. */
  canReportBug: () => [...root, 'canReportBug'] as const,
  /** `bugs.canRank()`: whether this account may rank its tickets (a founder; not a tester). */
  canRankBug: () => [...root, 'canRankBug'] as const,
  /** `bugs.listMine()`: the caller's own tickets with their live tracker state. */
  myBugReports: () => [...root, 'myBugReports'] as const,

  me: () => [...root, 'me'] as const,
  /** `profile.getCategoryPicks()`: the caller's go-to categories from onboarding, favourite first. */
  categoryPicks: () => [...root, 'categoryPicks'] as const,

  users: {
    all: [...root, 'users'] as const,
    detail: (id: string) => [...root, 'users', 'detail', id] as const,
    search: (q: string) => [...root, 'users', 'search', q] as const,
  },

  stats: {
    all: [...root, 'stats'] as const,
    mine: () => [...root, 'stats', 'me'] as const,
    user: (id: string) => [...root, 'stats', 'user', id] as const,
    /** Under `stats.all`, so `invalidateAfterRankingChange` refreshes it. */
    categoryProgress: () => [...root, 'stats', 'categoryProgress'] as const,
    /** `stats.getTasteProfile(userId)`; also under `stats.all`. */
    tasteProfile: (userId: string) => [...root, 'stats', 'tasteProfile', userId] as const,
    comparison: (userId: string) => [...root, 'stats', 'comparison', userId] as const,
  },

  follows: {
    all: [...root, 'follows'] as const,
    followers: (id: string) => [...root, 'follows', 'followers', id] as const,
    following: (id: string) => [...root, 'follows', 'following', id] as const,
    suggested: () => [...root, 'follows', 'suggested'] as const,
  },

  /** `blocks.list`: the people the caller has blocked (Settings > Blocked accounts). */
  blocks: {
    all: [...root, 'blocks'] as const,
    list: () => [...root, 'blocks', 'list'] as const,
  },

  categories: () => [...root, 'categories'] as const,

  bevs: {
    all: [...root, 'bevs'] as const,
    detail: (id: string) => [...root, 'bevs', 'detail', id] as const,
    icon: (id: string) => [...root, 'bevs', 'icon', id] as const,
    searchAll: [...root, 'bevs', 'search'] as const,
    search: (q: string, categoryId?: CategoryId, limit = 25) => [...root, 'bevs', 'search', 'finite', q, categoryId ?? null, limit] as const,
    catalog: (q: string, categoryId?: CategoryId, limit = 25) => [...root, 'bevs', 'search', 'infinite', q, categoryId ?? null, limit] as const,
    viewerStatesAll: [...root, 'bevs', 'viewerStates'] as const,
    viewerStates: (ids: readonly string[]) => [...root, 'bevs', 'viewerStates', [...new Set(ids)].sort()] as const,
    duplicates: (input: FindDuplicatesInput) => [...root, 'bevs', 'duplicates', input] as const,
    starterCandidates: () => [...root, 'bevs', 'starterCandidates'] as const,
    similar: (bevId: string, n: number) => [...root, 'bevs', 'similar', bevId, n] as const,
  },

  rankings: {
    all: [...root, 'rankings'] as const,
    mine: (params: MyRankingsParams = {}) => [...root, 'rankings', 'mine', params] as const,
    user: (id: string) => [...root, 'rankings', 'user', id] as const,
    bucket: (bucket: Bucket | undefined) => [...root, 'rankings', 'bucket', bucket ?? null] as const,
    /** The ranking flow's list for one Bev (`loadPlacementList`): the bucket plus its tiers. */
    placement: (bucket: Bucket | undefined, bevId: string | undefined) =>
      [...root, 'rankings', 'placement', bucket ?? null, bevId ?? null] as const,
    /** `rankings.getVenue`: where the caller had one Bev (the re-rank flow). */
    venue: (bevId: string) => [...root, 'rankings', 'venue', bevId] as const,
    /** `rankings.locationSummary`: how much of the Bev'd list has a place (the Map tab's nudge). */
    locationSummary: () => [...root, 'rankings', 'locationSummary'] as const,
    /** The caller's Bevs with no place, newest first: what the Map tab's "Add them" walks through. */
    unplaced: () => [...root, 'rankings', 'unplaced'] as const,
  },

  wantToTry: (params?: { query?: string; categoryId?: CategoryId }) =>
    params ? [...root, 'wantToTry', params] as const : [...root, 'wantToTry'] as const,

  feed: () => [...root, 'feed'] as const,
  /** `feed.listUser` for one person; nested under `feed()` so every FeedItem cache operation on that prefix covers it. */
  feedUser: (userId: string) => [...root, 'feed', 'user', userId] as const,
  /**
   * `feed.getPost`: the one post a notification opens (T-31). Under `feed()` too, and cached as a
   * one-item `Page` (`usePost`), so every FeedItem patch (like, comment, Want to Try, block) reaches it.
   */
  post: (id: string) => [...root, 'feed', 'post', id] as const,
  /** Every post's thread: a profile change (name, photo) invalidates them all, since each Comment carries its author. */
  commentsAll: [...root, 'comments'] as const,
  /** A post's thread (`comments.list`, newest-first pages). */
  comments: (eventId: string) => [...root, 'comments', eventId] as const,
  /** Every post's top-level threads (`comments.threads`, 3.30.0): the like and reply patches walk them all. */
  commentThreadsAll: [...root, 'comments', 'threads'] as const,
  /** A post's top-level comments (`comments.threads`, newest-first pages). */
  commentThreads: (eventId: string) => [...root, 'comments', 'threads', eventId] as const,
  /** Every expanded thread's replies. */
  commentRepliesAll: [...root, 'comments', 'replies'] as const,
  /** One top-level comment's replies (`comments.replies`), oldest first, whole. */
  commentReplies: (commentId: string) => [...root, 'comments', 'replies', commentId] as const,
  /**
   * `feed.getExplore` (M-04). Not under `feed()`: an ExplorePost is not a FeedItem (no likes or
   * comments to patch), and a follow marks it stale rather than refetching it under the reader.
   */
  explore: () => [...root, 'explore'] as const,
  /** `feed.getBevOfPeriod` (M-05). */
  bevOfPeriod: () => [...root, 'bevOfPeriod'] as const,

  leaderboard: {
    all: [...root, 'leaderboard'] as const,
    bevs: (categoryId?: CategoryId) => [...root, 'leaderboard', 'bevs', categoryId ?? null] as const,
    users: () => [...root, 'leaderboard', 'users'] as const,
    /** `leaderboard.friends`: you and the people you follow. A follow or unfollow invalidates it (`settleFollow`). */
    friends: () => [...root, 'leaderboard', 'friends'] as const,
  },

  venues: {
    all: [...root, 'venues'] as const,
    highlightsAll: [...root, 'venues', 'highlights'] as const,
    nearbySaved: (viewer: string, screen: string, request: number | null) =>
      [...root, 'venues', 'highlights', viewer, 'nearbySaved', screen, request] as const,
    highlights: (viewer: string, ids: readonly string[]) => [...root, 'venues', 'highlights', viewer, ids] as const,
    /**
     * `venues.inView` for one viewport. Pass `inViewParams` output (rounded bounds, floored zoom,
     * canonical filters), never raw map numbers, so a 1px pan reuses the cached pins.
     */
    inView: (p: { bounds: LatLngBounds; zoom: number; filters: VenueFilters }) =>
      [...root, 'venues', 'inView', p.bounds.south, p.bounds.west, p.bounds.north, p.bounds.east, p.zoom, p.filters] as const,
    /** `venues.get`: one venue and the Bevs it carries (the VenueSheet). */
    detail: (venueId: string) => [...root, 'venues', 'detail', venueId] as const,
    /** `venues.neighborhoods`: the Neighborhood filter's vocabulary. */
    neighborhoods: () => [...root, 'venues', 'neighborhoods'] as const,
    /**
     * `venues.search` (the place picker). Pass `searchPosition` output, never a raw fix, so standing
     * still does not ask again every time the GPS wobbles.
     */
    search: (query: string, near: LatLng | null) => [...root, 'venues', 'search', query, near?.lat ?? null, near?.lng ?? null] as const,
    /** `venues.searchMore`: the outside directory, asked only when the user reaches for it. */
    searchMore: (query: string, near: LatLng | null) =>
      [...root, 'venues', 'searchMore', query, near?.lat ?? null, near?.lng ?? null] as const,
    /** Everything about where Bevs were had: the map's pins and what is behind each. */
    bevd: [...root, 'venues', 'bevd'] as const,
    /** `venues.recent`: the picker's recently used places. Under `bevd`, so a changed place refreshes it. */
    recent: (limit: number) => [...root, 'venues', 'bevd', 'recent', limit] as const,
    /** `venues.bevdMap` for one scope. */
    bevdMap: (scope: BevdScope) => [...root, 'venues', 'bevd', 'map', scope] as const,
    /** `venues.bevdAt`: what was had at one venue. */
    bevdAt: (venueId: string, scope: BevdScope) => [...root, 'venues', 'bevd', 'at', venueId, scope] as const,
  },

  /** The notifications inbox (T-31): `notifications.list` and the bell's `notifications.unreadCount`. */
  notifications: {
    all: [...root, 'notifications'] as const,
    list: () => [...root, 'notifications', 'list'] as const,
    unreadCount: () => [...root, 'notifications', 'unreadCount'] as const,
    /** T-31 Release 2: the push settings (`notifications.getSettings`). */
    settings: () => [...root, 'notifications', 'settings'] as const,
    /** Post notifications' people (`notifications.listPostNotificationPeople`), per search. */
    postPeopleAll: [...root, 'notifications', 'postPeople'] as const,
    postPeople: (q: string) => [...root, 'notifications', 'postPeople', q] as const,
    /** How many people are chosen, for Settings' "Choose people" row. */
    chosenCount: () => [...root, 'notifications', 'chosenCount'] as const,
  },

  recommendations: (limit?: number, categoryId?: CategoryId) => [...root, 'recommendations', limit ?? null, categoryId ?? null] as const,
  recommendationsAll: [...root, 'recommendations'] as const,
} as const;
