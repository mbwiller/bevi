// Contract v1: the `BeviApi` surface the app builds against. Implemented by
// `packages/api` (Supabase, Arjun) and `app/src/api/mock.ts` (Matt). Types only.
//
// Each method lists the `ApiError.code` values (./errors) it can throw beyond
// `network` / `unknown`, which any method can throw. Every method other than
// `signUp`, `signIn`, `getSession`, `onAuthChange`, `profile.checkHandle` and
// `meta.getAppConfig` and the read-only `nutrition` lookups throw 'unauthorized' when signed out.

import type { Bucket, CategoryId, PriceTier, ReportContentKind, ReportReason } from './enums';
import type {
  AppConfig,
  BarcodeProduct,
  Bev,
  BevdAtVenue,
  BevdPin,
  BevdScope,
  BevIcon,
  BevLeaf,
  BevLocationSummary,
  BevOfPeriod,
  BevSimilarity,
  BevSearchResult,
  BevSummary,
  BevViewerState,
  BlockedUser,
  BucketBev,
  Category,
  CategoryNode,
  CategoryProgress,
  Comment,
  Comparison,
  ExplorePost,
  ExternalPlace,
  FeaturedBev,
  FeedItem,
  LatLng,
  LatLngBounds,
  LeaderboardRow,
  Notification,
  NotificationSettings,
  NutritionPreview,
  Page,
  PostNotificationPerson,
  Profile,
  ProfileRow,
  ProfileStats,
  RankedBev,
  Ranking,
  RecommendationsResult,
  Session,
  SuggestedProfile,
  TasteProfileRow,
  TasteComparison,
  NamedBevList,
  NamedBevListDetail,
  UserLeaderboardRow,
  Venue,
  VenueDetail,
  VenueFilters,
  VenueMatch,
  VenuePin,
  WantToTryItem,
} from './types';

export interface PageParams {
  cursor?: string;
  limit?: number;
}

// ---------------------------------------------------------------------------
// Auth: username + password (decided 2026-10-11). Sign-up is open: the shared
// invite code that once gated it was retired in 3.12.0.
// No OAuth, no emails. `packages/api` maps the username to an internal
// synthetic email and keeps the session (tokens) in the `authStorage` adapter
// (localStorage on web). Exposed at the top level of `BeviApi` (`api.signIn`).
// ---------------------------------------------------------------------------

export interface SignUpInput {
  /** Becomes the profile handle; must match `HANDLE_PATTERN` and not be reserved. */
  username: string;
  password: string;
  /**
   * @deprecated Since 3.12.0 sign-up is open and the code is ignored. Kept
   * optional so a caller written against an earlier contract still compiles.
   */
  inviteCode?: string;
}

export interface SignInInput {
  username: string;
  password: string;
}

export interface AuthApi {
  /** Saved-code recovery, with usernames and no email. Older implementations may lack it. */
  recovery?: {
    /** Requires a signed-in account and its current password. Replaces the previous code. */
    createCode(currentPassword: string): Promise<import('./types').RecoveryCode>;
    /** Single-use code; preserve the same requestId/password for a five-minute safe retry. */
    resetPassword(input: import('./types').RecoverAccountInput): Promise<void>;
  };
  /**
   * Creates the account and its profile (`handle = username`) and signs in.
   * @throws 'validation' — malformed or reserved username (`detail.field = 'username'`),
   *   weak password (`'password'`);
   *   'conflict' — username taken; 'rate_limited'.
   */
  signUp(input: SignUpInput): Promise<Session>;

  /**
   * @throws 'unauthorized' — wrong username or password; 'rate_limited'.
   */
  signIn(input: SignInInput): Promise<Session>;

  /** The persisted session, or null when signed out. Never throws 'unauthorized'. */
  getSession(): Promise<Session | null>;

  /** Fires on sign-in, sign-out, token expiry and account deletion. Returns unsubscribe. */
  onAuthChange(cb: (session: Session | null) => void): () => void;

  signOut(): Promise<void>;

  /**
   * Deletes rankings, comparisons, follows, Want to Try and the profile; Bevs the
   * user created stay with `createdBy = null`. Signs out.
   * @throws 'unauthorized'.
   */
  deleteAccount(): Promise<void>;
}

// ---------------------------------------------------------------------------

export interface UpdateMeInput {
  displayName?: string;
  /** Also changes the sign-in username. */
  handle?: string;
  timezone?: string;
  onboarded?: boolean;
  /**
   * The profile photo: an `assetId` from `media.upload({ kind: 'avatar' })`, or
   * null to remove the photo (the Avatar falls back to initials). Omitted =
   * unchanged. Shows as `Profile.avatarUrl` everywhere a profile appears.
   */
  avatarAssetId?: string | null;
}

export interface CheckHandleResult {
  available: boolean;
  /** Why it's unavailable, for the field message. */
  reason?: 'taken' | 'invalid' | 'reserved';
}

export interface ProfileApi {
  /** @throws 'unauthorized'. */
  getMe(): Promise<Profile>;

  /**
   * Birthdate is not patchable here (see `setBirthDate`).
   * @throws 'unauthorized'; 'validation' (`detail.field`) — malformed handle,
   *   empty display name, unknown timezone, or an `avatarAssetId` that isn't
   *   the caller's own avatar upload (`detail.reason: 'unknown_asset'`);
   *   'conflict' — handle taken.
   */
  updateMe(patch: UpdateMeInput): Promise<Profile>;

  /**
   * Sets the birthdate once (ISO date, YYYY-MM-DD) and returns the profile with
   * `canSeeAlcohol` recomputed. Under 21 is allowed. Only an admin can change it
   * afterwards.
   * @throws 'unauthorized'; 'validation' — already set, malformed or future date.
   */
  setBirthDate(date: string): Promise<Profile>;

  /** Callable signed out (sign-up form). Never throws 'unauthorized'. */
  checkHandle(handle: string): Promise<CheckHandleResult>;

  /** @throws 'unauthorized', 'not_found'. */
  getUser(id: string): Promise<ProfileRow>;

  /** Matches display name or handle. @throws 'unauthorized'. */
  searchUsers(params: { q: string; limit?: number; cursor?: string }): Promise<Page<ProfileRow>>;

  /**
   * The caller's go-to categories from onboarding, favourite first; `[]` until set. Only ever
   * the caller's own: nobody else can read them (a pick of an alcoholic category would say the
   * person is 21+).
   * @throws 'unauthorized'.
   */
  getCategoryPicks(): Promise<CategoryId[]>;

  /**
   * Replaces the caller's go-to categories with `categoryIds`, favourite first, and returns what
   * was saved (same order). 0 to `MAX_CATEGORY_PICKS` top-level categories, no repeats; `[]`
   * clears them. Nothing is saved when it throws.
   * @throws 'unauthorized'; 'validation' (`detail.field: 'categoryIds'`) — too many, a repeat,
   *   or an id that is not a top-level category; 'age_restricted' — an alcoholic category when
   *   the caller cannot see alcohol (`canSeeAlcohol` false).
   */
  setCategoryPicks(categoryIds: CategoryId[]): Promise<CategoryId[]>;
}

export interface StatsApi {
  /** Actual eligible common rankings, shared Loved drinks first, then Loved/Disliked disagreements.
   * No probabilistic match score. Optional on older implementations.
   * @throws 'unauthorized', 'not_found' (missing or blocked profile). */
  compareTastes?(userId: string, page?: PageParams): Promise<TasteComparison>;
  /** @throws 'unauthorized'. */
  getMine(): Promise<ProfileStats>;

  /** @throws 'unauthorized', 'not_found'. */
  getUser(id: string): Promise<ProfileStats>;

  /**
   * The caller's ranked count per category, one row per category they can see
   * (ranked 0 included; alcoholic categories only for 21+), in `sortOrder`.
   * @throws 'unauthorized'.
   */
  getCategoryProgress(): Promise<CategoryProgress[]>;

  /**
   * Any user's average score per category they've ranked, highest mean first.
   * Means aren't private, so any signed-in caller may read anyone's. Alcoholic
   * categories are left out for a caller under 21 (and for an owner under 21).
   * @throws 'unauthorized', 'not_found' (no such user).
   */
  getTasteProfile(userId: string): Promise<TasteProfileRow[]>;
}

export interface FollowsApi {
  /**
   * Idempotent: following someone already followed resolves without error.
   * @throws 'unauthorized', 'not_found', 'validation' (following yourself), 'rate_limited'.
   */
  follow(id: string): Promise<void>;

  /** Idempotent. @throws 'unauthorized', 'not_found'. */
  unfollow(id: string): Promise<void>;

  /** @throws 'unauthorized', 'not_found'. */
  listFollowers(id: string, page?: PageParams): Promise<Page<ProfileRow>>;

  /** @throws 'unauthorized', 'not_found'. */
  listFollowing(id: string, page?: PageParams): Promise<Page<ProfileRow>>;

  /**
   * Users with the most rankings the caller doesn't follow. Each row carries
   * who among the people the caller follows already follows that user
   * (`followedBy`, at most two, and `followedByCount`, the total).
   * @throws 'unauthorized'.
   */
  suggested(): Promise<SuggestedProfile[]>;
}

export interface CategoriesApi {
  /**
   * The 15 top-level categories with their Bev counts, already age-filtered for
   * the caller. Never returns a leaf of the finer taxonomy — use `tree()` for
   * that. @throws 'unauthorized'.
   */
  list(): Promise<Category[]>;

  /**
   * The whole two-level taxonomy (A-13/D-04): the 15 roots and the 60 leaves,
   * age-filtered by the root's `isAlcoholic`, ordered root-then-leaf in sibling
   * order so one pass builds the tree. No Bev counts — `list()` has those.
   *
   * The result is catalog structure: it changes only when a migration changes
   * it, so cache it for the session rather than per screen.
   * @throws 'unauthorized'.
   */
  tree(): Promise<CategoryNode[]>;
}

export interface CreateBevInput {
  name: string;
  brand?: string;
  flavor?: string;
  categoryId: CategoryId;
  /** null with `priceEstimated: true` = "Not sure, estimate it" (server fills the tier). */
  priceTier: PriceTier | null;
  priceEstimated: boolean;
  /**
   * Optional verified creation photo. With a photo the Bev is active and eligible
   * for automatic icon generation. Without one it is pending_photo, creator-only,
   * and ineligible. Later edits/ranking photos do not establish eligibility.
   */
  photoAssetId?: string;
  /** From `media.upload({ kind: 'label' })`. */
  labelAssetId?: string;
  /** User-confirmed barcode result; saved atomically with this new Bev. */
  nutrition?: NutritionPreview;
  /** Retail barcode from catalog scanning, retained even when external metadata is unavailable. */
  barcode?: string;
}

export interface FindDuplicatesInput {
  name: string;
  brand?: string;
  flavor?: string;
  /**
   * The category the creator picked. A ranking preference, never a filter: matches in this
   * category sort first, and a matching Bev in any other category is still returned, so a
   * miscategorised new Bev still finds its duplicate.
   */
  categoryId?: CategoryId;
}

export interface BevsApi {
  /**
   * Catalog matches for a retail barcode, canonicalized across UPC-A / leading-zero EAN-13.
   * Follows merges, deduplicates surviving ids and returns only visible, age-eligible Bevs.
   * Empty means no visible match; a product provider's match is never a catalog identity.
   * Optional capability for older implementations. @throws 'validation', 'unauthorized'.
   */
  lookupBarcode?(barcode: string, signal?: AbortSignal): Promise<BevSummary[]>;
  /**
   * Catalog matches in relevance order, filtered for visibility/age before paging.
   * Query is trimmed, whitespace-collapsed and case-insensitive (max 200 characters).
   * Pages default to 20, at most 50. A nonempty cursor is versioned and bound to
   * the query, category and page size; invalid/mismatched cursors throw validation.
   * Refresh starts a new search: catalog edits/ratings can reorder live pages,
   * so callers deduplicate IDs rather than treating the cursor as a frozen snapshot.
   * New implementations include isRanked/inWantToTry without full detail reads.
   * @throws 'validation', 'unauthorized'.
   */
  search(params: { q: string; categoryId?: CategoryId; limit?: number; cursor?: string; signal?: AbortSignal }): Promise<Page<BevSearchResult>>;

  /**
   * Lightweight state for up to 50 distinct catalog IDs. Hidden, merged, unknown
   * and age-ineligible IDs are omitted. Results belong only to the caller.
   * Optional on older implementations. @throws 'validation', 'unauthorized'.
   */
  getViewerStates?(bevIds: readonly string[], signal?: AbortSignal): Promise<BevViewerState[]>;

  /**
   * A Bev that was merged into another (a duplicate, resolved by hand) resolves to
   * the surviving Bev: the returned `id` is then the survivor's, not `id`, which is
   * how a caller can tell it followed a merge (an old link or a cached id).
   * @throws 'unauthorized', 'not_found', 'age_restricted' (judged on the Bev returned).
   */
  get(id: string): Promise<Bev>;

  /**
   * Up to 5 likely matches across every category (age-filtered server-side). `categoryId`
   * ranks same-category matches first and never excludes another category.
   * @throws 'unauthorized'.
   */
  findLikelyDuplicates(input: FindDuplicatesInput): Promise<BevSummary[]>;

  /**
   * The wizard has already run `findLikelyDuplicates` and the user chose "No, mine
   * is different", so likely (fuzzy) duplicates never fail. Only an exact match
   * on (name, brand, flavor, category), case-insensitive, is a 'conflict', with
   * `detail = { existingBevId }` so the app can jump to ranking that Bev.
   * @throws 'unauthorized'; 'validation' (`detail.field`), incl. an unknown or
   *   unready asset id (an asset that doesn't exist or isn't the caller's upload has
   *   `detail.reason: 'unknown_asset'`, which retrying can't fix); 'age_restricted' — alcoholic category and the caller
   *   can't see alcohol; 'conflict' — exact duplicate; 'rate_limited'.
   */
  create(input: CreateBevInput): Promise<Bev>;

  /**
   * Reports a Bev for moderation. `opts.duplicateOfId` names the Bev this one
   * duplicates: meant for `reason = 'duplicate'`, accepted with any reason, and
   * optional even then (an operator reads the reports and merges by hand; a
   * duplicate report without it is still a valid report).
   * @throws 'unauthorized'; 'not_found' (no Bev `id`); 'validation' — an unknown
   *   reason, or `detail.field = 'duplicateOfId'` when it equals `id` or names a Bev
   *   the caller cannot see (unknown, not active, or alcoholic for a caller under
   *   21 — one error for all three, so it reveals nothing); 'rate_limited'.
   */
  report(id: string, reason: string, opts?: { duplicateOfId?: string }): Promise<void>;

  /**
   * Age-filtered `isStarter` Bevs, at least 30, each with `ratingCount`. The app
   * picks 10 with `selectStarterSet(candidates, { seed: userId })`.
   * @throws 'unauthorized'.
   */
  getStarterCandidates(): Promise<BevSummary[]>;

  /**
   * Bev-graph edge weights between `bevId` and each of `otherIds` — for
   * anchored placement (compare a new mocha with mochas first) and for the
   * content term of a recommendation.
   *
   * Reads the **`bev_edges` mirror** in Postgres, which the nightly graph sync
   * writes (A-16); Neo4j is never on a request path. **The mirror is empty
   * until that sync job lands, so this returns `[]` today** — and it stays
   * sparse afterwards, because only pairs above `EDGE_MIN_WEIGHT` that made one
   * of the two Bevs' top-`EDGE_TOP_K` cut are stored. Callers MUST handle a
   * result shorter than `otherIds`, including empty, and fall back to
   * `treeSimilarity` / `contentSimilarity` from `@bevi/ranking` for the pairs
   * that are missing.
   *
   * Order is unspecified; match on `bevId`. Ids the caller may not see (an
   * alcoholic Bev while under 21, or a Bev that is not active) are simply
   * absent rather than an error.
   * @throws 'unauthorized'; 'validation' (`detail.field = 'otherIds'`) — more
   *   than 500 ids in one call.
   */
  similarities(bevId: string, otherIds: readonly string[]): Promise<BevSimilarity[]>;

  /**
   * "Bevs like this": the heaviest `bev_edges` neighbours of `bevId`, most
   * similar first, age-filtered and active only. `n` defaults to 10 and is
   * clamped server-side to 50.
   *
   * Same mirror as `similarities`, so the same caveat: **empty until the graph
   * sync job lands**, and a Bev with no edges returns `[]`. Render the row only
   * when it is non-empty; there is no error for "no neighbours".
   * @throws 'unauthorized'.
   */
  similar(bevId: string, n?: number): Promise<BevSummary[]>;

  /**
   * Each Bev's leaf in the finer taxonomy (A-13/D-04), for M-21's two-phase
   * placement: phase 1 narrows to the Bevs sharing a leaf, phase 2 searches
   * within.
   *
   * Same bulk shape and the same caveats as `similarities`, deliberately — call
   * it once per bucket, not once per Bev. `leafCategoryId` is **null** when a
   * Bev sits directly on its category, which is correct for the two unsplit
   * roots (`water`, `sports`) and for every user-created Bev until something
   * relabels it; fall back to `BevSummary.categoryId`, still one of the 15.
   *
   * Ids the caller may not see (age-gated, or not `active`) are **omitted**, so
   * a short result is normal. A visible Bev with no leaf is present with
   * `leafCategoryId: null`, which is how "no finer placement" differs from "not
   * visible". Order is by `bevId`; at most 500 ids.
   * @throws 'unauthorized', 'validation' (`detail.field = 'bevIds'`, over 500).
   */
  leaves(bevIds: readonly string[]): Promise<BevLeaf[]>;

  /**
   * The generated icon of each of a caller-supplied set of Bevs: the same bulk
   * shape as `leaves`, for the same reason -- a feed page, a search result list
   * or the profile collection gains one call, not one per Bev.
   *
   * Ids the caller may not see are **omitted**, so a short result is normal.
   * A Bev with no generated icon is present with `iconUrl: null` and an
   * `iconStatus` that says why: `'none'` for one that was never eligible (a
   * catalog Bev, or a custom Bev created with no photo), `'pending'` or
   * `'processing'` while the pipeline runs, `'failed'` when it gave up. Order
   * is by `bevId`; at most 500 ids.
   *
   * READ-ONLY. Calling this -- on a feed, a profile or a Bev screen -- never
   * schedules a generation job and never reaches the image-generation
   * provider.
   * @throws 'unauthorized', 'validation' (`detail.field = 'bevIds'`, over 500).
   */
  icons(bevIds: readonly string[]): Promise<BevIcon[]>;

}

/**
 * What an upload's bytes may be (contract 2.15.0; it was `Blob` alone before).
 *
 * On the web this is a `File`/`Blob` from the image picker or camera input.
 * On React Native, pass `ArrayBuffer` or `Uint8Array`: RN's `Blob` is a
 * different object with no byte backing supabase-js Storage can read, and
 * uploading one commonly stores a 0-byte object **without raising an
 * error** — the photo simply comes back blank. An implementation running off
 * the web therefore rejects a `Blob` with `'validation'` rather than
 * uploading nothing.
 */
export type UploadPayload = Blob | ArrayBuffer | Uint8Array;

export interface UploadMediaInput {
  /** 'avatar' is the caller's profile photo, applied with `profile.updateMe({ avatarAssetId })`. */
  kind: 'bev-photo' | 'label' | 'avatar';
  /** The bytes to upload. See `UploadPayload` for what each platform sends. */
  file: UploadPayload;
  mimeType: string;
}

export interface UploadMediaResult {
  assetId: string;
  /** Raw upload URL, displayable immediately. */
  url: string;
  /** 'processing' while background removal runs. */
  status: 'processing' | 'ready';
}

export interface MediaApi {
  /** @throws 'unauthorized', 'validation' — unsupported mimeType or too large; 'rate_limited'. */
  upload(input: UploadMediaInput): Promise<UploadMediaResult>;
}

/** What the placement flow produces (`@bevi/ranking` `PlacementResult`) plus an optional note. */
export interface SubmitRankingInput {
  /** Onboarded users only. Stored atomically on this post, never on the catalog Bev. */
  order?: import('./orders').DrinkOrder;
  bevId: string;
  bucket: Bucket;
  /** 0 = best; `expectedBucketSize` = append at the bottom. */
  insertIndex: number;
  /**
   * Size of the bucket list the placement searched (`listBucket(bucket).length`).
   * For `rerankBev` it excludes the Bev being moved.
   */
  expectedBucketSize: number;
  /** Every comparison answered, in order. */
  comparisons: Comparison[];
  /** Up to 140 chars. */
  note?: string;
  /**
   * Where the Bev was had (contract 3.5.0): a `Venue` id from `venues.search`
   * or `venues.addPlace`. Saved with the ranking in one write, so a failure
   * here fails the whole submit.
   *
   * Left out, `submitRanking` saves no place and `rerankBev` KEEPS the one the
   * Bev already has. `null` on `rerankBev` removes it; on `submitRanking` it
   * is the same as leaving it out.
   */
  venueId?: string | null;
  /**
   * Up to three distinct personal photo asset ids returned by `media.upload`
   * with kind `bev-photo`, owned by the caller. Saved on this ranking's post
   * in the same transaction as the ranking and optional venue; a failure saves
   * neither. Works whether the Bev already has an icon or photo. Never changes
   * the Bev's catalog media or icon-generation source. Omitted/empty means no
   * photos on the new post. Re-ranking leaves previous posts' photos intact.
   * Photos require an onboarded profile (starter rankings do not create posts).
   * @since 3.26.0
   */
  photoAssetIds?: string[];
}

export interface SubmitRankingResult {
  ranking: Ranking;
  /** Size of `ranking.bucket` after the write ("#4 of 31 in Loved"). */
  bucketSize: number;
}

export type RankingSort = 'score' | 'recent' | 'name';

export interface RankingsApi {
  /**
   * The caller's rankings. Default sort 'score' = (bucket LOVED→DISLIKED, position).
   * @throws 'unauthorized'.
   */
  listMine(params?: {
    bucket?: Bucket;
    categoryId?: CategoryId;
    sort?: RankingSort;
    /** Literal, case-insensitive substring of name, brand or flavor; applied before pagination. */
    query?: string;
    signal?: AbortSignal;
    page?: PageParams;
  }): Promise<Page<RankedBev>>;

  /** Another user's (or the caller's) rankings, newest first. @throws 'unauthorized', 'not_found'. */
  listUser(id: string, page?: PageParams): Promise<Page<RankedBev>>;

  /**
   * The caller's whole bucket as Bev ids, best first, unpaginated: the list the
   * placement flow searches. Its length is `expectedBucketSize`.
   * @throws 'unauthorized'.
   */
  listBucket(bucket: Bucket): Promise<string[]>;

  /**
   * The same bucket as `listBucket`, same order, but each id carried with the
   * `categoryId` and `brandKey` the similarity formulas need — so anchored
   * placement can rank the bucket against a new Bev without a `bevs.get` per
   * row.
   *
   * It pairs with `bevs.similarities`: ask for the weights over these ids, and
   * use `treeSimilarity(categoryId, …)` / `contentSimilarity` from
   * `@bevi/ranking` for the pairs `bev_edges` has no row for — which, until the
   * graph sync job lands, is all of them.
   * @throws 'unauthorized'.
   */
  listBucketBevs(bucket: Bucket): Promise<BucketBev[]>;

  /**
   * Inserts a new ranking at `insertIndex`, re-spaces the bucket's scores, stores
   * the comparisons, and posts a feed item, atomically. Removes the Bev from Want
   * to Try. No feed item while the caller's `onboarded` is false: the starter
   * rankings stay in their list, stats and streak, but are never posts.
   * @throws 'unauthorized'; 'not_found' — no such Bev; 'age_restricted';
   *   'conflict' — the server's bucket size ≠ `expectedBucketSize`, or the Bev is
   *   already ranked (use `rerankBev`); 'validation' — `insertIndex` outside
   *   [0, expectedBucketSize], note too long; 'rate_limited'.
   */
  submitRanking(input: SubmitRankingInput): Promise<SubmitRankingResult>;

  /**
   * Moves an existing ranking (bucket may change), atomically; `expectedBucketSize`
   * excludes the Bev being moved. `note` replaces the note when given, else it
   * carries over.
   * @throws 'unauthorized'; 'not_found' — the caller hasn't ranked this Bev;
   *   'conflict' — bucket size (excluding this Bev) ≠ `expectedBucketSize`;
   *   'validation' — `insertIndex` outside [0, expectedBucketSize]; 'rate_limited'.
   */
  rerankBev(input: SubmitRankingInput): Promise<SubmitRankingResult>;

  /** @throws 'unauthorized', 'not_found' — not ranked; 'validation' — too long. */
  updateNote(bevId: string, note: string): Promise<void>;

  /**
   * Other scores in that bucket shift, and the Bev's place (`setVenue`) goes
   * with it. @throws 'unauthorized', 'not_found'.
   */
  removeRanking(bevId: string): Promise<void>;

  /**
   * Sets, replaces or (`null`) removes where the caller had a Bev they have
   * already ranked (contract 3.5.0). Returns the venue, or null when removed.
   * No feed post is written: the posts about that Bev simply show the place.
   * @throws 'unauthorized'; 'not_found' — the caller has not ranked this Bev,
   *   or there is no such venue.
   */
  setVenue(bevId: string, venueId: string | null): Promise<Venue | null>;

  /**
   * Where the caller had one Bev, or null: they did not say, or have not
   * ranked it. For the re-rank flow, which shows the place it will keep.
   * @throws 'unauthorized'.
   */
  getVenue(bevId: string): Promise<Venue | null>;

  /** How many of the caller's rankings have a place. @throws 'unauthorized'. */
  locationSummary(): Promise<BevLocationSummary>;
}

export interface WantToTryListParams extends PageParams {
  /** Literal, case-insensitive substring of name, brand or flavor. */
  query?: string;
  categoryId?: CategoryId;
  signal?: AbortSignal;
}

export interface WantToTryApi {
  /** Newest first; text/category filters precede pagination. @throws 'unauthorized'. */
  list(params?: WantToTryListParams): Promise<Page<WantToTryItem>>;

  /**
   * Idempotent: saving an already-saved Bev resolves without error. A save is
   * never a feed post; the only public signal is the filled bookmark on a Bev
   * the caller has saved.
   * @throws 'unauthorized', 'not_found', 'age_restricted'.
   */
  add(bevId: string, viaUserId?: string): Promise<void>;

  /** Idempotent. @throws 'unauthorized'. */
  remove(bevId: string): Promise<void>;
}

export interface FeedApi {
  /** The caller's and followed users' RANKING posts, newest first. @throws 'unauthorized'. */
  getFeed(page?: PageParams): Promise<Page<FeedItem>>;

  /**
   * One user's RANKING posts, newest first, in the same shape as `getFeed`
   * (likes, the first seven comments inline, and `alsoBevdBy`, which is
   * always relative to the caller, not to `userId`). Only posts the caller may
   * see: their own and followed users'; empty for anyone else, whose Activity
   * uses `rankings.listUser`.
   * @throws 'unauthorized'; 'not_found' — no such user.
   */
  listUser(userId: string, page?: PageParams): Promise<Page<FeedItem>>;

  /**
   * Explore: RANKING posts by users up to two follows away whom the caller
   * does NOT follow (never their own, never someone they already follow, so
   * no post is ever in both the feed and Explore). Age-filtered.
   *
   * **Ordered by popularity, not by time** — a time-decayed like count,
   * `(likes + 1) / (ageHours + 2)^1.5` (docs/bevi-ranking-math.tex §10.4) —
   * so `items` is NOT newest-first and a post can move up as it is liked.
   *
   * **Read-only (D-15):** an `ExplorePost` is a `FeedItem` without
   * `likeCount`, `likedByMe`, `commentCount` and `comments`. The server does
   * not return them, and `feed.like` / `comments.add` on an Explore post
   * throw 'not_found' — likes and comments stay follower-only. Render it as a
   * plain post with no heart, no counts and no comments.
   *
   * While Bevi has fewer than 20 users the two-hop scope widens to everyone
   * (minus the caller and the people they follow), so the tab is never empty
   * (D-01).
   *
   * Paging is by `nextCursor` as everywhere else; the cursor freezes the
   * ordering for the rest of the sequence, so pages do not reshuffle as
   * scores decay. Start a fresh sequence (no cursor) to pick up new posts.
   * @throws 'unauthorized'.
   */
  getExplore(page?: PageParams): Promise<Page<ExplorePost>>;

  /** Age-filtered. @throws 'unauthorized'. */
  getFeatured(): Promise<FeaturedBev[]>;

  /**
   * Bev of the day and Bev of the week (`PeriodWinner`), age-filtered. A period with no
   * rankings falls back to the latest one that had some, with `isCurrent: false`.
   * @throws 'unauthorized'.
   */
  getBevOfPeriod(): Promise<BevOfPeriod>;

  /**
   * Idempotent: liking an already-liked post resolves without error.
   * @throws 'unauthorized'; 'not_found' — no such post, or one the caller
   *   cannot see (a stranger's, or an alcoholic Bev's while under 21);
   *   'rate_limited'.
   */
  like(id: string): Promise<void>;

  /** Idempotent. @throws 'unauthorized', 'not_found', 'rate_limited'. */
  unlike(id: string): Promise<void>;

  /**
   * One post, in the same shape as `getFeed` (likes, the first seven comments
   * inline, `alsoBevdBy`, the venue): what a notification opens
   * (`Notification.postId`). Only a post the caller may see, by the feed's
   * rule: their own or a followed user's, no block between them and its
   * author, and an alcoholic Bev only from 21 (contract 3.7.0).
   * @throws 'unauthorized'; 'not_found' — no such post (a removed or
   *   re-ranked ranking takes its post with it), or one the caller cannot
   *   see, which reads exactly the same.
   */
  getPost(id: string): Promise<FeedItem>;
}

export interface CommentsApi {
  /** Newest first. @throws 'unauthorized', 'not_found' — post not visible. */
  list(eventId: string, page?: PageParams): Promise<Page<Comment>>;

  /**
   * @throws 'unauthorized'; 'not_found' — post not visible; 'validation' —
   *   empty or over 280 characters; 'rate_limited'.
   */
  add(eventId: string, body: string): Promise<Comment>;

  /**
   * Own comments only. Idempotent. Deleting a top-level comment deletes its replies too (3.30.0).
   * @throws 'unauthorized', 'not_found'.
   */
  remove(id: string): Promise<void>;

  /**
   * 3.30.0: a post's top-level comments, newest first, each with its `replyCount`. Unlike `list`,
   * which returns every comment flat (kept for older builds), replies are left out: page them per
   * thread with `replies`.
   * @throws 'unauthorized', 'not_found' — post not visible.
   */
  threads(eventId: string, page?: PageParams): Promise<Page<Comment>>;

  /**
   * 3.30.0: one top-level comment's replies, OLDEST first (the reading order under it); the next
   * page is newer.
   * @throws 'unauthorized'; 'not_found' — the comment is gone, hidden, or is itself a reply.
   */
  replies(commentId: string, page?: PageParams): Promise<Page<Comment>>;

  /**
   * 3.30.0: replies to any comment. The reply joins the top-level comment's thread (`parentId`) and
   * answers the author of the comment replied to (`replyTo`), unless that is the caller. Counts
   * against the same hourly budget as `add`.
   * @throws 'unauthorized'; 'not_found' — the comment is gone or hidden; 'validation' — empty or
   *   over 280 characters; 'rate_limited'.
   */
  reply(commentId: string, body: string): Promise<Comment>;

  /** 3.30.0: idempotent. Your own comments can be liked. @throws 'unauthorized', 'not_found', 'rate_limited'. */
  like(commentId: string): Promise<void>;

  /** 3.30.0: idempotent, and succeeds on a comment that has since gone. @throws 'unauthorized', 'rate_limited'. */
  unlike(commentId: string): Promise<void>;
}

export interface LeaderboardApi {
  /** @throws 'unauthorized'. */
  bevs(params?: { categoryId?: CategoryId; page?: PageParams }): Promise<Page<LeaderboardRow>>;

  /** @throws 'unauthorized'. */
  users(page?: PageParams): Promise<Page<UserLeaderboardRow>>;

  /**
   * The same board among friends: the caller plus the people the caller
   * follows, ranked among themselves by exactly the `points` `users()` ranks
   * by. `rank` is the competition rank within that set, from 1, and the rows
   * come in the global board's order (points, then Bevs ranked, then the
   * older account, then id), so a tie is broken the same way on both boards.
   *
   * As on `users()`, someone with no rankings is Unranked and has no row —
   * that includes the caller, so the page is empty until the caller or
   * someone they follow has ranked a Bev. With no follows it is the caller
   * alone, at rank 1.
   *
   * Paged by `nextCursor`; `rank` is the rank in the whole set, not the
   * position on the page.
   * @throws 'unauthorized'.
   */
  friends(page?: PageParams): Promise<Page<UserLeaderboardRow>>;
}

export interface RecsApi {
  /**
   * Replace or clear the viewer's private reason on an existing hide or Disliked ranking,
   * or answer whether to repeat a customized Loved/Fine order. Never changes the ranking or post.
   * @throws 'unsupported', 'unauthorized', 'not_found', 'conflict', 'validation', 'rate_limited'.
   */
  setTasteFeedback?(input: import('./taste').TasteFeedback): Promise<void>;
  /** Hide until Undo/reset; never writes a ranking or a dislike. Optional on older implementations. */
  dismiss?(bevId: string): Promise<void>;
  /** Idempotent, including merged/unavailable own entries. */
  restore?(bevId: string): Promise<void>;
  resetHidden?(): Promise<void>;
  /** Actual viewable rows, separate from a served list; duplicate observations are idempotent.
   * Instrumentation failure must not block a product action. Optional on older implementations. */
  recordImpressions?(requestId: string, rows: readonly { bevId: string; position: number }[]): Promise<void>;
  /**
   * Empty `items` below 3 rankings. Optional root-category scope is applied to
   * eligible candidates before scoring/top-N and exploration, not to a global
   * limited result. Omitted scope keeps all eligible categories. A scope with no
   * untried visible candidates returns an empty list; age restrictions still apply.
   * `basedOnCount` remains the viewer's total ranking count, not this category's.
   * @throws 'unauthorized'.
   */
  getRecommendations(params?: { limit?: number; categoryId?: CategoryId }): Promise<RecommendationsResult>;

  /** @throws 'unauthorized', 'rate_limited'. */
  refresh(): Promise<void>;
}

export interface VenuesApi {
  /** Up to MAX_HIGHLIGHT_VENUES ids. Sparse, viewer-specific. Empty on an older backend. */
  highlights?(venueIds: string[]): Promise<import('./orders').VenueHighlight[]>;
  /**
   * Up to 50 nearby cafes and stores carrying a saved drink within 2.1 km, nearest first.
   * Omits known closures by default. Only region registration can opt in to watching branches
   * that will reopen later. Recheck eligibility before delivery and on tap.
   * The client supplies a rounded position and verifies distance locally.
   * No prediction snapshot, social data or third-party lookup. Empty on an older backend.
   */
  nearbySaved?(near: LatLng, options?: { forMonitoring?: boolean }): Promise<import('./orders').NearbySavedVenue[]>;
  /**
   * The pins inside a viewport (S-10, trimmed). Venues with no assortment are
   * never returned (D-13), so every pin has at least one Bev behind it.
   *
   * `zoom` caps how many come back -- about 60 at zoom 11 up to 300 at zoom 15
   * -- because a city-wide view would otherwise return everything. The cap is
   * applied after the filters and keeps the highest-scoring venues, so zooming
   * out thins the map rather than changing which end of it you see. A
   * fractional zoom (Google's vector maps report e.g. 12.5) is floored.
   *
   * Every filter is optional, and an EMPTY array is the same as leaving it
   * out (no filter), not "match nothing": a multi-select with nothing ticked
   * means "any".
   *
   * `bounds` is clamped to `NYC_BOUNDS` server-side, so a viewport that spills
   * past the city returns only what is inside it. @throws 'unauthorized'.
   */
  inView(params: { bounds: LatLngBounds; zoom: number; filters?: VenueFilters }): Promise<VenuePin[]>;

  /**
   * One venue and its assortment. A hidden venue, an unknown id, an id that is
   * not a venue id at all, and a venue whose whole assortment the caller may
   * not see are all the same 'not_found'. @throws 'unauthorized', 'not_found'.
   */
  get(venueId: string): Promise<VenueDetail>;

  /**
   * The distinct neighbourhoods that have at least one pinned venue, for the
   * "Neighborhood" filter (decision 36 turns the city filter into it).
   *
   * EXPECT THIS TO BE EMPTY for now. OSM has no neighbourhood for any venue in
   * the starting area -- `addr:suburb` is unused in New York -- so the column
   * is ours to fill and nothing has filled it yet. An empty list means "no
   * vocabulary yet", so hide the filter rather than showing it with no
   * options. @throws 'unauthorized'.
   */
  neighborhoods(): Promise<string[]>;

  /**
   * The place picker (contract 3.5.0). Every venue Bevi has is searchable,
   * with or without an assortment, so this is wider than `inView`.
   *
   * With an empty `query` it answers "what is near me": the venues nearest
   * `near`, and an empty list when there is no `near` either. With a query it
   * matches names (accents and case folded; also the address and the
   * neighbourhood for a second word, as in "starbucks main"), best match
   * first and, within equally good matches, the nearest first.
   *
   * `near` is used to order this one answer and is not stored. `limit` is 20
   * by default and at most 50.
   * @throws 'unauthorized'; 'validation' — a query over 80 characters, or a
   *   position that is not on the Earth.
   */
  search(params: { query: string; near?: LatLng | null; limit?: number }): Promise<VenueMatch[]>;

  /**
   * Places Bevi does not have, from an outside directory: the fallback when
   * `search` misses, and the way a place outside New York gets in. Results
   * are not venues until one is passed to `addPlace`.
   * @throws 'unauthorized'; 'validation' — an empty query, or over 80
   *   characters; 'rate_limited'; 'unknown' — the directory is not configured
   *   or did not answer.
   */
  searchMore(params: { query: string; near?: LatLng | null }): Promise<ExternalPlace[]>;

  /**
   * Makes a venue of an `ExternalPlace` and returns it; a place Bevi already
   * has under that id, or under the same name at the same spot, comes back as
   * the existing venue.
   * @throws 'unauthorized'; 'not_found' — no such place; 'rate_limited';
   *   'unknown' — as `searchMore`.
   */
  addPlace(placeId: string): Promise<Venue>;

  /**
   * The venues the caller set on a Bev most recently, newest first, each once:
   * the picker's "Recent" rows. Ordered by when the place was set, not by when
   * the Bev was ranked, so tagging an old Bev brings its place to the top.
   * `limit` is 5 by default and at most 20.
   * @throws 'unauthorized'.
   */
  recent(params?: { limit?: number }): Promise<Venue[]>;

  /**
   * The map of where Bevs were had: one pin per venue where someone in
   * `scope` (default 'all') had a Bev the caller may see. Not a viewport
   * query: the whole answer comes back, most recent first, capped at 1000.
   * @throws 'unauthorized'.
   */
  bevdMap(params?: { scope?: BevdScope }): Promise<BevdPin[]>;

  /**
   * What was had at one venue, by the people in `scope` (default 'all'), the
   * most recent first. 'not_found' for an unknown or hidden venue, and for
   * one where nothing in scope is visible to the caller: there was no pin.
   * @throws 'unauthorized', 'not_found'.
   */
  bevdAt(venueId: string, params?: { scope?: BevdScope }): Promise<BevdAtVenue>;
}

export interface MetaApi {
  /**
   * The version gate and the maintenance flag (`AppConfig`). Callable signed
   * out: a client has to be able to read the gate before it can sign in.
   * Only a successful read may block the app; on any error, leave it open.
   */
  getAppConfig(): Promise<AppConfig>;
}

// ---------------------------------------------------------------------------
// Bugs: the internal bug reporter (docs/bug-workflow.md). Internal-only —
// every method is refused for an ordinary account, server-side, whatever the
// client chooses to show. The tracker (the founders' board) owns the ticket:
// nothing here edits it after create beyond the two writes below, and the app
// never holds a tracker credential. Both writes are to the caller's own
// tickets: `markVerified`, which moves a ticket the reporter has checked on
// the device to Done (only once it is in review), and `place`, which puts a
// ticket in the reporter's ranked list (the board's shared order, and the
// priority that position implies). Ranking is a founder's act: an internal
// reporter who is a tester files and confirms but does not rank (`canRank`).
// ---------------------------------------------------------------------------

/** What the reporter says it is. The server files each kind as the ticket's type on the board. */
export type BugReportKind = 'bug' | 'fix' | 'idea' | 'design';

/**
 * How bad the reporter says it is: blocker = cannot use the app or data is
 * wrong; bad = a core flow is broken; annoying = works with a workaround;
 * polish = cosmetic. The server records it with the report in its ledger.
 */
export type BugReportSeverity = 'blocker' | 'bad' | 'annoying' | 'polish';

/** Safe, allow-listed context about the build, the device and the screen. The reporter can see it before sending. */
export interface BugReportEnvironment {
  /** The route the reporter was on, e.g. '/bev/[id]'. Never a URL with a query string. */
  route?: string;
  /** The feature area, which the ticket names as where in the app the report is about. */
  component?: string;
  platform?: string;
  osVersion?: string;
  appVersion?: string;
  /** The deploy's git SHA (short), as the build inlined it. */
  build?: string;
  /** 'production' | 'preview' | 'development', as the build knows itself. */
  stage?: string;
  /** The colour scheme the app rendered in. */
  theme?: 'light' | 'dark';
  /** `navigator.onLine` when the form opened. */
  online?: boolean;
  /** e.g. '390x844'. */
  viewport?: string;
  /** ISO-8601. */
  occurredAt?: string;
  reproducibility?: 'always' | 'intermittent' | 'unknown';
  /** The concrete path the reporter was on, e.g. '/bev/8f3a…'. Never a query string or a fragment. */
  path?: string;
  /** 'home screen' when the app runs as an installed web app, 'browser' in a tab. */
  display?: 'home screen' | 'browser';
  /** `window.devicePixelRatio`. */
  pixelRatio?: number;
  /** The safe-area insets in CSS px as 'top,right,bottom,left', e.g. '59,0,34,0'. */
  safeArea?: string;
  /** Whether the device asks for reduced motion. */
  reducedMotion?: boolean;
}

/**
 * A component the reporter pointed at, as the app read it off the screen at
 * that moment: which component, where its source is, what it showed and how
 * it was drawn. Collected only for internal reporters; the server caps and
 * redacts every string and drops anything this shape does not name.
 */
export interface BugReportTarget {
  /** The component's name as the app's source writes it, e.g. 'TabBar'. */
  component: string;
  /** Its ancestry, outermost first and ending with `component`, e.g. ['FeedScreen', 'TabBar']. At most 8. */
  path?: string[];
  /** The repo-relative source file, when the app's component manifest knows it. */
  file?: string;
  /** Its accessible label, e.g. 'Add Bev'. */
  label?: string;
  /** Its ARIA role, e.g. 'button'. */
  role?: string;
  /** Its visible text, trimmed. At most 160 characters. */
  text?: string;
  /** Its props that are strings, numbers or booleans. At most 12. */
  props?: Record<string, string | number | boolean>;
  /** Where it sat in the viewport, in CSS px. */
  rect?: { x: number; y: number; width: number; height: number };
  /**
   * How it was drawn, as design-token names where one matches and the raw
   * value where none does, e.g. { backgroundColor: 'colors.primary',
   * borderRadius: '13px (no token)' }. At most 12.
   */
  styles?: Record<string, string>;
  /** The route pattern of the screen it was on. */
  route?: string;
  /** Which entry of `evidence` shows it (0-based). */
  evidenceIndex?: number;
  /** The number drawn on it in that screenshot (1-based). */
  mark?: number;
}

/**
 * One entry of the trail the app keeps in memory: a navigation (the route
 * pattern, never ids or a query string), a failed API call (the method
 * name, the error code, the status, the duration), a tap (the component and
 * its label) or an uncaught error (its message). Never arguments, never
 * responses, never anything a user typed. The server keeps the most recent
 * 40 and redacts every string.
 */
export interface BugBreadcrumb {
  /** ISO-8601. */
  at: string;
  kind: 'nav' | 'api' | 'tap' | 'error';
  /** `tap`: what was tapped, e.g. 'TabBar › Add Bev'. */
  target?: string;
  /** `error`: the error's message. */
  message?: string;
  /** `nav`: the route pattern, e.g. '/bev/[id]'. */
  route?: string;
  /** `api`: the BeviApi method, e.g. 'rankings.submit'. */
  method?: string;
  /** `api`: the ApiError code. */
  code?: string;
  /** `api`: the HTTP status when known. */
  status?: number;
  /** `api`: how long the call took. */
  ms?: number;
}

export interface BugReportInput {
  kind: BugReportKind;
  severity: BugReportSeverity;
  /** The observable symptom; becomes the ticket title. Required. */
  title: string;
  /** What happened. */
  description?: string;
  reproductionSteps?: string[];
  /**
   * Who wrote `reproductionSteps`: the reporter ('typed', the default) or the
   * app, from the taps and screens it recorded ('recorded'). The ticket says
   * which, so nobody reads a recorded trail as a person's account.
   */
  stepsSource?: 'typed' | 'recorded';
  expected?: string;
  actual?: string;
  environment?: BugReportEnvironment;
  breadcrumbs?: BugBreadcrumb[];
  /** The components the reporter pointed at, in the order they were marked. At most 6. */
  targets?: BugReportTarget[];
  /**
   * The screenshots, at most 3, uploaded to private storage as part of this
   * call and never before it — nothing leaves the device until the reporter
   * submits. `caption` says what one shows, e.g. 'Feed, with 1 marked'.
   *
   * `file` is an `UploadPayload` (contract 3.3.0; it was `Blob` alone before),
   * the same union `media.upload` takes: a `Blob` on the web, bytes
   * (`Uint8Array` or `ArrayBuffer`) on React Native, where a `Blob` is
   * refused with `'validation'` rather than stored as an empty file.
   */
  evidence?: { file: UploadPayload; mimeType: string; caption?: string }[];
  /**
   * A UUID the client generates once per draft and reuses on every retry of
   * that draft. The same key never creates a second ticket.
   */
  idempotencyKey: string;
}

export interface BugReportResult {
  /** The tracker's own identifier, e.g. 'T-19' (tickets filed before 2026-11-17 keep names like 'BEV-7'). Never invented client-side. */
  ticketId: string;
  ticketUrl: string;
  /** 'duplicate' = this idempotency key had already produced that ticket. */
  status: 'created' | 'duplicate';
}

/**
 * Where a ticket is in the workflow (docs/bug-workflow.md), mapped from the
 * board's stage (New is 'triage', Ready is 'todo'); 'unknown' when the
 * tracker could not be asked.
 */
export type BugTicketState = 'triage' | 'todo' | 'in_progress' | 'in_review' | 'done' | 'canceled' | 'unknown';

/** One of the caller's own tickets, as My reports lists it. */
export interface BugReportSummary {
  ticketId: string;
  ticketUrl: string;
  /** The title as filed. */
  title: string;
  kind: BugReportKind;
  severity: BugReportSeverity;
  /** ISO-8601, when it was filed. */
  createdAt: string;
  state: BugTicketState;
  /** The tracker's own name for the stage, e.g. 'In review'; null when `state` is 'unknown'. */
  stateLabel: string | null;
  /** The tracker's priority on the 0–4 scale (2 High, 3 Normal, 4 Low on the board); null when unknown. */
  priority: number | null;
  /** ISO-8601, the tracker's last change; null when unknown. */
  updatedAt: string | null;
  /**
   * Where this ticket sits among the caller's own open tickets (triage, todo
   * and in progress), 1 being the one that bothers them most. It is the
   * board's shared order read back, so it follows a drag on the board too. Null for a
   * ticket that is in review, closed or unknown, and when the tracker could
   * not be asked. Null on every ticket for an account that may not rank
   * (`canRank()` is false): the board's shared order is not theirs to see.
   */
  rank: number | null;
}

export interface BugsApi {
  /**
   * Whether this account may file internal bug reports. Drives whether the
   * Report a bug entry point is shown; it is not the access check, which runs
   * server-side on every call. Never throws 'unauthorized' for a signed-in
   * ordinary user — it answers false.
   */
  canReport(): Promise<boolean>;

  /**
   * Whether this account may rank its tickets against each other: a
   * founder's act, since it sets the ticket's priority and its place in the
   * board's one shared order. Drives whether Place is shown; it is not the
   * access check, which runs server-side on every `place`. Never throws
   * 'unauthorized' for a signed-in account that may not rank — it answers
   * false.
   */
  canRank(): Promise<boolean>;

  /**
   * Files one report: uploads the evidence (if any), then creates the tracker
   * ticket server-side and returns the identifier the tracker assigned.
   *
   * @throws 'unauthorized' — signed out, or not an internal reporter;
   *   'validation' — missing title (`detail.field = 'title'`), unknown kind or
   *   severity (`'kind'`, `'severity'`), unsupported, oversized or too many
   *   attachments (`'evidence'`), malformed key (`'idempotencyKey'`);
   *   'conflict' — a submission for this key is already in flight;
   *   'rate_limited'; 'unknown' — the tracker is unreachable or unconfigured
   *   (the draft is still intact and the same key may be retried).
   */
  report(input: BugReportInput): Promise<BugReportResult>;

  /**
   * The caller's own filed tickets, newest first, with their live tracker
   * state. When the tracker cannot be asked the rows still come back with
   * `state: 'unknown'`, so the list never disappears with the tracker.
   *
   * @throws 'unauthorized' — signed out, or not an internal reporter;
   *   'unknown' — the ledger could not be read.
   */
  listMine(): Promise<BugReportSummary[]>;

  /**
   * Moves one of the caller's own tickets to Done, once they have checked the
   * fix on the device where they saw the bug (the one state change the
   * workflow reserves for a human). Returns the ticket as the tracker now
   * reports it.
   *
   * Only a ticket that is in review can be verified, for every caller: before
   * then there is no fix to have checked.
   *
   * @throws 'unauthorized' — signed out, or not an internal reporter;
   *   'not_found' — not one of the caller's tickets; 'conflict' — one of the
   *   caller's tickets, but not in review (`detail.reason = 'not_in_review'`):
   *   refetch the list; 'validation' —
   *   not a ticket identifier; 'unknown' — the tracker refused, could not be
   *   asked, or is unconfigured.
   */
  markVerified(ticketId: string): Promise<BugReportSummary>;

  /**
   * Places one of the caller's own open tickets in their ranked list:
   * directly below `afterTicketId` (another of their open tickets), or at the
   * top when it is null. The server writes the position to the tracker as its
   * manual order and sets the priority from where the ticket landed (the top
   * quarter High, the middle half Medium, the rest Low; a ticket already
   * Urgent stays Urgent). Returns the caller's tickets as `listMine` does,
   * with the new ranks.
   *
   * @throws 'unauthorized' — signed out, not an internal reporter, or an
   *   internal reporter who may not rank (`canRank()` is false);
   *   'not_found' — either ticket is not one of the caller's;
   *   'conflict' — one of them is the caller's but is no longer open
   *   (`detail.reason = 'not_open'`): refetch the list;
   *   'validation' — not a ticket identifier, or a ticket placed after itself;
   *   'unknown' — the tracker refused, is unconfigured, or the server
   *   predates ranking.
   */
  place(ticketId: string, afterTicketId: string | null): Promise<BugReportSummary[]>;
}

export interface BlocksApi {
  /**
   * The caller blocks this person (IS-7, App Store Guideline 1.2). The intent
   * is one-directional -- they are never told, and their own block list does
   * not change -- but the effect is mutual: from then on neither sees the
   * other's profile, posts, comments, rankings or follow edges, and each gets
   * 'not_found' for the other (`profile.getUser`, `feed.listUser`,
   * `follows.follow`, ...). Blocking also removes the follow edges between the
   * two, both ways; unblocking does not restore them.
   *
   * Idempotent: blocking someone already blocked resolves without error.
   * @throws 'unauthorized'; 'not_found' — no such user; 'validation' —
   *   blocking yourself; 'rate_limited'.
   */
  block(userId: string): Promise<void>;

  /**
   * Lifts the caller's own block. Idempotent: unblocking someone who was never
   * blocked resolves without error. A block someone else made against the
   * caller can neither be lifted nor detected from here.
   * @throws 'unauthorized'.
   */
  unblock(userId: string): Promise<void>;

  /**
   * The people the caller has blocked, most recently blocked first: the
   * Blocked accounts screen. Only the caller's own blocks: there is
   * deliberately no way to ask who has blocked the caller, or whether a given
   * person has.
   * @throws 'unauthorized'.
   */
  list(page?: PageParams): Promise<Page<BlockedUser>>;
}

export interface ReportContentInput {
  kind: ReportContentKind;
  /** `FeedItem.id` / `ExplorePost.id` for 'post', `Comment.id` for 'comment', `Profile.id` for 'profile'. */
  id: string;
  reason: ReportReason;
  /** The reporter's own words, at most `REPORT_NOTE_MAX` characters after trimming. Blank means none. */
  note?: string;
}

export interface ReportContentResult {
  /** The report's id: the existing one when the caller had already reported this content. */
  reportId: string;
}

export interface ReportsApi {
  /**
   * Files a report about one post, comment or person for the operators to
   * review (IS-7, App Store Guideline 1.2). It does not hide, block or notify
   * anything; offer `blocks.block` beside it for that.
   *
   * Idempotent per (caller, content): reporting the same thing again returns
   * the first report's id and changes nothing, whatever the new reason or note.
   *
   * Anything the caller can be shown is reportable: a post from the feed, a
   * profile or Explore (`ExplorePost.id`), a comment from a thread, a profile.
   * Content by someone the caller has blocked stays reportable, so Block then
   * Report works. A comment on an Explore post is not, since Explore never
   * shows comments (D-15).
   * @throws 'unauthorized'; 'not_found' — no such content, or content the
   *   caller cannot be shown (including any by someone who has blocked the
   *   caller, which reads exactly like content that does not exist);
   *   'validation' — reporting your own content or profile, an
   *   unknown reason (`detail.field = 'reason'`), or a note over
   *   `REPORT_NOTE_MAX` (`'note'`); 'rate_limited'.
   */
  report(input: ReportContentInput): Promise<ReportContentResult>;
}

export interface NotificationsApi {
  /**
   * The caller's notifications inbox (T-31, contract 3.7.0), newest first:
   * who followed them, and who liked or commented on their posts. Nobody is
   * notified about their own like or comment.
   *
   * **Grouping.** A follow and a comment are a row each. All the likes on one
   * post are ONE row: `actors` holds the two most recent likers, `actorCount`
   * all of them, and the row's `id` and `createdAt` are its newest like's, so
   * a new like on an old post moves that row back to the top. Following,
   * unfollowing and following again (or liking, unliking, liking again) never
   * makes a second notification: the first one comes back, with its old date.
   *
   * **Checked at read time.** A row is shown only while it is still true: an
   * unfollow hides that follow, an unlike that like (and shrinks its row), a
   * deleted comment that comment, and a post that is gone (a removed or
   * re-ranked ranking) its likes and comments. A block in either direction
   * hides everything from that person, and unblocking brings back whatever is
   * still true then (a block removes the follows both ways, so a follow row
   * comes back only if they follow again). A post about
   * an alcoholic Bev is hidden while the caller is under 21. `unreadCount` and
   * `markRead` apply the same rules, so the three never disagree.
   *
   * Paged by `nextCursor` (keyset on the row's `id`): a row is on exactly one
   * page, and a row that moves to the top while paging is not shown twice.
   *
   * A backend older than 3.7.0 has no inbox: it answers an empty page.
   * @throws 'unauthorized'.
   */
  list(page?: PageParams): Promise<Page<Notification>>;

  /**
   * How many rows of `list` are unread (a row of likes counts once), for the
   * badge. 0 from a backend older than 3.7.0.
   * @throws 'unauthorized'.
   */
  unreadCount(): Promise<number>;

  /**
   * Marks the caller's notifications read: every one up to and including
   * `upToId` (a `Notification.id`, normally the first row on screen), or all
   * of them when it is left out. Idempotent. Resolves without doing anything
   * on a backend older than 3.7.0.
   * @throws 'unauthorized'; 'validation' — `upToId` is not a notification id.
   */
  markRead(upToId?: string): Promise<void>;

  /**
   * The caller's push settings (T-31 Release 2, contract 3.8.0). A push is
   * sent only when `paused` is false AND that kind's switch is on: `follows`,
   * `likes` and `comments` for the three inbox kinds, `posts` for "someone I
   * chose posted a Bev" (see `setPostNotification`). Someone who never saved
   * settings gets the defaults: not paused; `follows`, `likes` and `comments`
   * on; `posts` off. Reading never saves anything.
   *
   * A backend older than 3.8.0 has no settings: it answers the defaults.
   * @throws 'unauthorized'.
   */
  getSettings(): Promise<NotificationSettings>;

  /**
   * Saves all five switches at once and answers them as stored. The backend
   * keeps exactly what it is given: what one switch does to another (turning
   * on `posts` when the first person is chosen, say) is the app's rule, not
   * the server's. Pausing never changes the four kind switches, so un-pausing
   * restores exactly what was on.
   *
   * A backend older than 3.8.0 cannot save them, and this THROWS rather than
   * pretend it did.
   * @throws 'unauthorized'; 'validation' — a switch that is not a boolean
   *   (`detail.field` names it); 'unknown' — an older backend.
   */
  updateSettings(settings: NotificationSettings): Promise<NotificationSettings>;

  /**
   * The people the caller follows, for choosing whose posts to be pushed
   * about: never anyone across a block in either direction. Those already
   * chosen (`subscribed`) come first, then by handle. `q` filters by a
   * case-insensitive substring of the handle or the display name (a leading
   * '@' is ignored; at most 80 characters). Paged by `nextCursor`.
   *
   * Every row is someone the caller follows, so `isFollowing` is always true.
   *
   * A backend older than 3.8.0 answers an empty page.
   * @throws 'unauthorized'; 'validation' — `q` is over 80 characters.
   */
  listPostNotificationPeople(params?: PageParams & { q?: string }): Promise<Page<PostNotificationPerson>>;

  /**
   * Turns "push me when this person posts a Bev" on or off. Only for someone
   * the caller follows; the choice is removed when the caller stops following
   * them (an unfollow, or a block either way, which removes the follow), and
   * a re-follow starts with it off. A post push is sent for a NEW ranking
   * only, never a re-rank, and never for the likes or comments that person
   * receives; it goes to the phone only and adds nothing to `list`. It is
   * sent only while `posts` is on and the caller is not paused
   * (`getSettings`). Idempotent both ways; turning off never fails (it is
   * not rate-limited), whether the person exists or not.
   *
   * Turning on for anyone the caller does not follow is 'validation'
   * (`detail.field` 'not following'), whoever they are: someone who does not
   * exist, the caller themselves, and someone across a block (a block removes
   * the follow) all read the same, so the answer never reveals a block.
   *
   * A backend older than 3.8.0 cannot save it, and this THROWS rather than
   * pretend it did.
   * @throws 'unauthorized'; 'validation' — turning on for someone the caller
   *   does not follow; 'rate_limited' — turning on, too often; 'not_found' —
   *   only for a follow standing beside a block, which no client path
   *   creates; 'unknown' — an older backend.
   */
  setPostNotification(userId: string, on: boolean): Promise<void>;

  /**
   * Records this device's Expo push token (`ExponentPushToken[...]` or
   * `ExpoPushToken[...]`, at most 200 characters) for the caller, so pushes
   * reach it. Call it after every sign-in and at launch: a token another
   * account registered moves to the caller (one device, one signed-in
   * account), and the server keeps each user's 10 most recently seen devices.
   * A device Expo reports as no longer registered is forgotten by the server.
   *
   * Resolves without doing anything on a backend older than 3.8.0.
   * @throws 'unauthorized'; 'validation' — not an Expo push token; 'rate_limited'.
   */
  registerPushToken(token: string): Promise<void>;

  /**
   * Forgets this device's token, so it receives no more pushes for the
   * caller: call it BEFORE signing out (it needs the session). Only the
   * caller's own token is removed; anything else, or a token already gone, is
   * a no-op. Idempotent. Resolves without doing anything on a backend older
   * than 3.8.0.
   * @throws 'unauthorized'.
   */
  unregisterPushToken(token: string): Promise<void>;
}

export interface NutritionApi {
  /** UPC-A, EAN-8 or EAN-13. null means no usable nutrition data. */
  lookupBarcode(barcode: string, signal?: AbortSignal): Promise<NutritionPreview | null>;
  /**
   * The product behind a barcode (UPC-A, EAN-8 or EAN-13): its name, brand and
   * category for filling in a new Bev, with the same nutrition `lookupBarcode`
   * returns, in one request. null means the provider has no such product, or
   * lists nothing usable about it. It does not say whether a Bev with this
   * barcode already exists: `bevs.create` still answers that with 'conflict'.
   * @throws 'validation' (not a retail barcode), 'rate_limited'.
   */
  lookupProduct(barcode: string, signal?: AbortSignal): Promise<BarcodeProduct | null>;
}

/** Private by default; shared links require sign-in, obey blocks and age eligibility.
 * At most 20 lists per account and 200 drinks per list. Writes are owner-only.
 * Membership is independent of rankings, Want to Try and tasting posts. */
export interface NamedListsApi {
  listMine(): Promise<NamedBevList[]>;
  create(name: string): Promise<NamedBevList>;
  rename(id: string, name: string): Promise<NamedBevList>;
  remove(id: string): Promise<void>;
  get(id: string, shareToken?: string): Promise<NamedBevListDetail>;
  addBev(id: string, bevId: string): Promise<void>;
  removeBev(id: string, bevId: string): Promise<void>;
  /** Insert before another drink, or append with null. No stale absolute index from the app. */
  moveBev(id: string, bevId: string, beforeBevId: string | null): Promise<void>;
  /** Disabling revokes the link; re-enabling creates a new token. */
  setSharing(id: string, shared: boolean): Promise<NamedBevList>;
}

export interface BeviApi extends AuthApi {
  /** Private, account-scoped preparations for repeat logging. */
  usuals?: import('./orders').UsualsApi;
  /** Optional authenticated usage collection and founder-only aggregate reporting (#393). */
  analytics?: import('./analytics').AnalyticsApi;
  /** Log only after ranking once. Logs never change preferences, maps, streaks or points. */
  tastings?: {
    list(bevId: string, page?: PageParams): Promise<Page<import('./types').TastingRecord>>;
    log(input: import('./types').LogTastingInput): Promise<import('./types').TastingRecord>;
    /** Changes this post's caption only, preserving all other occasions and the ranking. */
    updateNote(id: string, note: string): Promise<void>;
    /**
     * Adds, replaces, reorders or removes personal photos on this caller-owned post.
     * Keeps its id, caption, score, venue, timestamp, engagement and other posts unchanged.
     * Retrying an already-applied replacement succeeds without creating another post.
     * Optional on older implementations. Requires photoAssetIds from the current snapshot.
     * @throws 'unauthorized', 'not_found', 'validation', 'conflict', 'rate_limited'.
     */
    updatePhotos?(id: string, input: import('./types').UpdateTastingPhotosInput): Promise<void>;
    /** Removes the post/engagement and its unreferenced media; keeps the preference ranking. */
    remove(id: string): Promise<void>;
  };
  /** Authenticated first-party reporting; optional on older implementations. */
  diagnostics?: { record(report: import('./types').AppErrorReport): Promise<string> };
  lists?: NamedListsApi;
  /** Optional capability for compatibility with older API implementations. */
  nutrition?: NutritionApi;
  profile: ProfileApi;
  stats: StatsApi;
  follows: FollowsApi;
  categories: CategoriesApi;
  bevs: BevsApi;
  media: MediaApi;
  rankings: RankingsApi;
  wantToTry: WantToTryApi;
  feed: FeedApi;
  comments: CommentsApi;
  leaderboard: LeaderboardApi;
  recs: RecsApi;
  venues: VenuesApi;
  meta: MetaApi;
  bugs: BugsApi;
  blocks: BlocksApi;
  reports: ReportsApi;
  notifications: NotificationsApi;
}
