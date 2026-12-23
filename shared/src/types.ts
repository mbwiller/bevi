// Contract v1 domain types. Field names follow DEVELOPMENT-MATT.md §6/§13 and
// the design system's component props (design/system/project/components/index.d.ts).
// All timestamps are ISO 8601 strings; all scores are 0–10 with 2 dp.

import type {
  BevStatus,
  Bucket,
  CategoryId,
  FeedEventKind,
  FlavorBase,
  FlavorProfileSource,
  FlavorServe,
  IconStatus,
  NotificationKind,
  PhotoStatus,
  PriceTier,
} from './enums';
import type { TasteHints } from './taste';

/** The signed-in user as the app sees it. Tokens stay inside `packages/api`. */
export interface Session {
  userId: string;
  /** = username (the sign-in name). */
  handle: string;
}
export interface RecoveryCode { code: string; expiresAt: string }
export interface RecoverAccountInput {
  username: string;
  code: string;
  newPassword: string;
  /** Keep across retries of this same password reset. Never reuse for a different password. */
  requestId: string;
}

/** First-party JavaScript diagnostics. No user input, request payloads, URLs or breadcrumbs. */
export interface AppErrorReport {
  id: string;
  capturedAt: string;
  name: string;
  message: string;
  stack?: string;
  source: 'query' | 'mutation' | 'render' | 'unhandled' | 'rejection' | 'test';
  appVersion: string;
  build: string;
  runtimeVersion: string;
  platform: 'ios' | 'web';
}

/** An occasion/post snapshot; never a second personal preference ranking. */
export interface TastingRecord {
  /** Visible to the same audience as this post. Absent on older or plain posts. */
  order?: import('./orders').DrinkOrder;
  id: string;
  bevId: string;
  kind: 'ranking' | 'occasion';
  occurredAt: string;
  note: string | null;
  score: number;
  bucket: Bucket;
  venue: Venue | null;
  photoUrls: string[];
  /** Asset ids in the same order as photoUrls; absent on older API implementations. */
  photoAssetIds?: string[];
  /** Old posts freeze only the state available at migration; their historical details are unknown. */
  legacySnapshot: boolean;
}
/** Replace one post's personal photos without changing its ranking or other content. */
export interface UpdateTastingPhotosInput {
  /** Up to three distinct, caller-owned bev-photo uploads. Empty removes all photos. */
  photoAssetIds: string[];
  /** The ids read when editing began. A changed post fails with conflict instead of losing edits. */
  expectedPhotoAssetIds: string[];
}
export interface LogTastingInput {
  /** Stored on this post only. A nonempty order requires drinkOrdersEnabled. */
  order?: import('./orders').DrinkOrder;
  bevId: string;
  /** Stable across retries; a log never creates twice after an uncertain response. */
  requestId: string;
  note?: string;
  venueId?: string | null;
  photoAssetIds?: string[];
  occurredAt?: string;
}

/** Evidence counts, never an unvalidated taste-match percentage. */
export const TASTE_COMPARISON_MIN_OVERLAP = 3;
export interface TasteComparisonItem {
  bev: BevSummary;
  mine: { bucket: Bucket; score: number };
  theirs: { bucket: Bucket; score: number };
  kind: 'shared_favourite' | 'disagreement' | 'other';
}
export interface TasteComparison extends Page<TasteComparisonItem> {
  /** All eligible common rankings, including matches outside this page. */
  overlap: number;
}

export interface NamedBevList {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  /** Only the owner receives the token. Shared viewers use the token from their link. */
  shareToken: string | null;
  shared: boolean;
}
export interface NamedBevListDetail {
  list: NamedBevList;
  items: { bev: BevSummary; position: number; ranked?: boolean; saved?: boolean }[];
}

export interface Profile {
  id: string;
  /** = username; lowercase, `HANDLE_PATTERN`. */
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  timezone: string;
  createdAt: string;
  /** ISO date (YYYY-MM-DD). Only on the caller's own profile; null for other users and before it is set. */
  birthdate: string | null;
  /**
   * age ≥ 21, computed server-side from birthdate. Only meaningful on the caller's own profile:
   * for other users it is always false, so it never reveals whether someone else is over 21.
   */
  canSeeAlcohol: boolean;
  /** Set by the starter screen via `updateMe({ onboarded: true })`. */
  onboarded: boolean;
}

/** A person in a list (followers, following, search, suggested) or on their profile. */
export type ProfileRow = Profile & {
  /** Whether the caller follows this user. Always false for the caller's own row. */
  isFollowing: boolean;
};

/**
 * A suggested person with the social proof for the suggestion ("Followed by
 * ana and 3 others"), from `follows.suggested`. The people behind `followedBy`
 * are the ones the caller follows who follow this person, so neither the
 * caller nor the suggested person is ever among them.
 */
export type SuggestedProfile = ProfileRow & {
  /**
   * At most two of them, the one who followed this person most recently
   * first. Empty when nobody the caller follows does.
   */
  followedBy: Profile[];
  /** How many there are in all, so `followedByCount - followedBy.length` is the "and N others". */
  followedByCount: number;
};

/**
 * Someone the caller has blocked, from `blocks.list` (IS-7). Never the caller,
 * so `birthdate` is null and `canSeeAlcohol` false, as for any other person.
 */
export type BlockedUser = Profile & {
  /** When the caller blocked them. */
  blockedAt: string;
};

export interface ProfileStats {
  followers: number;
  following: number;
  bevdCount: number;
  wantToTryCount: number;
  rankOnBevi: number | null;
  rankPoints: number;
  currentStreak: number;
  longestStreak: number;
  streakAliveToday: boolean;
}

/**
 * One of the 15 top-level categories. Category → icon is mapped client-side by
 * the design system, so there is no icon field.
 *
 * `categories.list()` returns only these, never a leaf of the finer taxonomy
 * (A-13/D-04) — `CategoryId` stays a closed union of 15 and the app's
 * `Record<CategoryId, …>` maps stay exhaustive. The leaves are
 * {@link CategoryNode}, from `categories.tree()`.
 */
export interface Category {
  id: CategoryId;
  name: string;
  sortOrder: number;
  isAlcoholic: boolean;
  /** Active Bevs in the category (always age-filtered for the caller: an alcoholic category is absent, not 0). */
  bevCount: number;
}

/**
 * One node of the two-level category taxonomy (A-13, from D-04's
 * `design/taxonomy.md`): the 15 roots and the 60 leaves under them.
 *
 * `parentId` is null on a root and a root's id on a leaf. The tree is exactly
 * two levels, so `parentId ?? id` is always the root — there is no walking to
 * do, and the database enforces the depth.
 *
 * A leaf id is a plain `string`, not a `CategoryId`: the 15 are a closed union
 * the app switches on exhaustively, while the leaves are data that D-04 expects
 * to grow. `sortOrder` is the order among siblings (1–15 across the roots, 1–n
 * within one root's leaves), and `emoji` belongs to the root, so it is null on
 * every leaf — render a leaf with its root's emoji and icon.
 */
export interface CategoryNode {
  /** A root is one of the 15 `CategoryId`s; a leaf is its own slug. */
  id: string;
  name: string;
  /** null on a root; the root's id on a leaf. */
  parentId: CategoryId | null;
  sortOrder: number;
  /** Inherited from the root, so a leaf of an alcoholic root is also true. */
  isAlcoholic: boolean;
  /** Only a root carries one. */
  emoji: string | null;
}

/**
 * A Bev's position in the finer taxonomy (`bevs.leaves()`), for M-21's
 * category-aware placement.
 *
 * `leafCategoryId` is null when the Bev sits directly on its category — which
 * is correct for the two unsplit roots (`water`, `sports`) and for a
 * user-created Bev until something relabels it, so treat null as "no finer
 * placement known" and fall back to `BevSummary.categoryId`. That field is
 * unaffected by A-13: it is still one of the 15.
 */
export interface BevLeaf {
  bevId: string;
  leafCategoryId: string | null;
}

/**
 * A Bev's generated icon (`bevs.icons()`), the illustrated Bevi-style asset for
 * a custom Bev someone created with a photograph.
 *
 * No RPC returning a `BevSummary` carries any of this: a summary arrives from
 * about a dozen of them and only some could, so a column there would be null
 * for reasons that have nothing to do with whether the icon exists. This one
 * batch call answers for a whole list instead, exactly as `leaves()` does, and
 * `@bevi/api` uses it to fill `BevSummary.iconUrl` for every list it returns,
 * so a caller that only wants to DRAW the icon needs nothing from here.
 *
 * Call it directly for what a URL cannot say: whether a generation is pending,
 * processing or failed, which of the two kinds of icon the Bev ended up with,
 * and the catalogue icon it may borrow until its own arrives.
 *
 * `generatedIconUrl` is set only when `iconStatus` is `'completed'`. An id the caller
 * cannot see is OMITTED from the result, so a short result is normal; a Bev
 * that exists with no icon comes back with `'none'` (never eligible) or
 * `'pending'`/`'processing'`/`'failed'`. In every case but `'completed'` the
 * caller draws the authored catalog icon, then the category art.
 *
 * Fetching this never starts a generation job.
 */
export interface BevIcon {
  bevId: string;
  /**
   * The AI illustration generated for a custom Bev, or null unless
   * `iconStatus` is 'completed'.
   *
   * NOT `BevSummary.iconUrl`, which is a different thing that arrived in
   * 2.13.0: that one is the AUTHORED catalogue icon, an SVG published from
   * `design/beverage-icons/manifest.json` into `public.bev_icons`. This is a
   * raster PNG matted from a user's photograph, in `bev-generated-icons`. A
   * Bev can have either, both or neither, so they are separate fields in
   * separate buckets and the names say which is which.
   */
  generatedIconUrl: string | null;
  iconStatus: IconStatus;
  /**
   * The one authored catalogue icon this Bev may borrow, or null — so a custom
   * drink with no generated icon of its own shows a real Bevi illustration
   * instead of a generic category silhouette.
   *
   * Null when `generatedIconUrl` is set (it needs none), and null when nothing
   * in the Bev's category is drawn yet. The second case is normal and not an
   * error: fall through to the category art.
   *
   * The SERVER chooses it, having joined `public.bev_icons` so that an undrawn
   * candidate is never offered. Earlier drafts of this same unreleased field
   * were `fallbackBevIds`, a ranked list of ids the client walked against a
   * bundled map of which Bevs were drawn; #201 retired that map, so the
   * database answers it instead. Nothing shipped the list shape.
   */
  fallbackIconUrl: string | null;
  /**
   * Where the drink's label sits on `generatedIconUrl`, normalised 0-1, so the app can
   * draw the wordmark across it from the Bev's own `brand` / `name`.
   *
   * The lettering is deliberately NOT part of the generated image: the image
   * model rejects a recognisable brand mark outright, so asking for one fails
   * the whole generation. Drawing it here is also crisper -- vector type at
   * every size, and omittable at icon sizes where it would only be a smudge.
   *
   * Null when the drink has no label band at all (a cafe latte, a homemade
   * smoothie), which is the correct answer for those: draw no wordmark.
   */
  labelBand: BevIconLabelBand | null;
}

/** All normalised 0-1 against the icon, so they survive any resize. */
export interface BevIconLabelBand {
  x: number;
  y: number;
  width: number;
  height: number;
  /** True when the band is dark enough that white type reads on it. */
  dark: boolean;
}

/**
 * The caller's progress through one category ("Soda · 4 of 61 tried"). `total`
 * is the same count as `Category.bevCount`; `ranked` counts only rankings of
 * active Bevs, so `ranked <= total`.
 */
export interface CategoryProgress {
  categoryId: CategoryId;
  ranked: number;
  total: number;
}

/**
 * One category of a user's Taste Profile ("Coffee 8.1 · 9 ranked"): their own
 * ratings there. `affinity` is the recommendation engine's category affinity,
 * Σz / (n + 2) with z against the user's overall stats (LaTeX §4.3,
 * `categoryAffinity` in @bevi/ranking): above 0 they rate the category above
 * their own average.
 */
export interface TasteProfileRow {
  categoryId: CategoryId;
  rankingCount: number;
  /** Mean of the user's scores in the category, 0–10. */
  mean: number;
  affinity: number;
}

/** What `BevRow`, `BevImage`, `PriceTier`, `CompareCard` and `FeedPost` render. */
export interface BevSummary {
  id: string;
  name: string;
  brand: string | null;
  flavor: string | null;
  categoryId: CategoryId;
  /**
   * The Bev's photo; null until one exists. A Bev's image is icon > photo >
   * category art, so with no `iconUrl`, draw this, and with neither, `BevArt`.
   *
   * The icon comes first because an icon is what a Bev looks like on Bevi. A
   * seeded Bev has no photo at all, so this only decides the image for a Bev
   * someone created from a photograph, and there the generated icon is the
   * point: the photograph is what made it.
   */
  photoUrl: string | null;
  /**
   * The Bev's own icon (drawn art, not a photo), or null when it has none:
   *
   * - the **generated** illustration when the Bev has one, a raster PNG in the
   *   public `bev-generated-icons` bucket, made from its creator's photograph;
   * - otherwise the **authored** catalogue icon, an SVG in `bev-icons`
   *   published from `design/beverage-icons/manifest.json`.
   *
   * Which kind it is does not change how it is drawn, which is the point: a
   * created icon takes the same slot as a catalogue one, everywhere. When it
   * matters, `bevs.icons()` still answers with the two apart, plus the
   * generation's status.
   *
   * A catalogue icon this Bev merely *borrows* (`BevIcon.fallbackIconUrl`) is
   * NOT folded in here: a Bev whose icon is still being made shows its
   * creator's photograph, not another drink's art.
   */
  iconUrl: string | null;
  /**
   * Where the drink's label sits on `iconUrl`, normalised 0-1, so the caller
   * can draw the wordmark across it from this Bev's own `brand` / `name`.
   *
   * Set only for a generated icon that has a label band; null for an authored
   * catalogue icon, whose lettering is already drawn into the SVG, and null
   * for a drink with no label band at all (a cafe latte, a homemade smoothie).
   * See `BevIcon.labelBand` for why the lettering is not in the image.
   */
  iconLabelBand: BevIconLabelBand | null;
  photoStatus: PhotoStatus;
  /** Always set on reads: when the creator chose "not sure" the server estimates it. */
  priceTier: PriceTier;
  /** true when `priceTier` was estimated (rendered with `~`). */
  priceEstimated: boolean;
  /** Global number of rankings. */
  ratingCount: number;
  /**
   * Bayesian average with the board's prior: the global prior everywhere (it is what `bev_stats`
   * stores), except on a category leaderboard's rows, which use the category prior. Set from the
   * first rating (`ratingCount >= 1`) and null with none, so not gated on `MIN_RATERS`. Rounded to
   * 2 dp everywhere.
   */
  bayesScore: number | null;
}

/** Lightweight caller-specific state; absent IDs in a batch are unavailable to the caller. */
export interface BevViewerState {
  bevId: string;
  isRanked: boolean;
  inWantToTry: boolean;
}

/**
 * A catalog search row. New implementations populate both viewer fields.
 * Optional for source compatibility with older implementations; missing means
 * unknown, never an unsaved/unranked drink.
 */
export interface BevSearchResult extends BevSummary {
  isRanked?: boolean;
  inWantToTry?: boolean;
}

/**
 * A Bev's taste profile: the hand-labelled signal behind the `profile` term of
 * the Bev-graph edge weight (`profileSimilarity` in `@bevi/ranking`, LaTeX
 * §10.1 eq. 17). Field names are the contract between that formula (M-24) and
 * the catalog CSV plus `bev_flavor_profiles` table (A-17); renaming one means
 * relabelling 378 rows, so they are fixed here first.
 */
export interface FlavorProfile {
  base: FlavorBase;
  carbonated: boolean;
  /** 0 none, 1 low, 2 medium, 3 high. */
  caffeine: 0 | 1 | 2 | 3;
  /** 0 unsweetened, 1 low, 2 medium, 3 high. */
  sweetness: 0 | 1 | 2 | 3;
  dairy: boolean;
  alcohol: boolean;
  serve: FlavorServe;
  source: FlavorProfileSource;
}

/** The caller's ranking of a Bev, embedded in `Bev`. */
export interface MyRanking {
  bucket: Bucket;
  /** 0 = best in the bucket. */
  position: number;
  bucketSize: number;
  score: number;
  note: string | null;
}

export interface BevPrediction extends TasteHints {
  score: number;
  /** 0–1; below 0.25 the UI shows a locked bubble. */
  confidence: number;
  generatedAt: string;
  /** `RANKING_VERSION` of the @bevi/ranking bundle that produced it. */
  rankingVersion: string;
}

/** Someone the caller follows and their ranking of a Bev (`Bev.friends`, `FeedItem.alsoBevdBy`). */
export interface FriendScore {
  profile: Profile;
  score: number;
  bucket: Bucket;
}

/** Bev detail (`bevs.get`). */
export interface Bev extends BevSummary {
  status: BevStatus;
  nutritionLabelUrl: string | null;
  /** Absent on older API versions; null when no barcode nutrition was added. */
  nutrition?: NutritionPreview | null;
  avgScore: number | null;
  scoreStddev: number | null;
  createdBy: { id: string; handle: string } | null;
  createdAt: string;
  myRanking: MyRanking | null;
  /** null when the caller has ranked it, or has < 3 rankings. */
  prediction: BevPrediction | null;
  inWantToTry: boolean;
  /** Followed users who ranked it. */
  friends: FriendScore[];
  isStarter: boolean;
  /** null until the Bev is labelled (A-17 covers the 378 seeds). */
  flavorProfile: FlavorProfile | null;
}

export interface Ranking {
  id: string;
  userId: string;
  bevId: string;
  bucket: Bucket;
  /** 0 = best in the bucket. */
  position: number;
  score: number;
  note: string | null;
  /**
   * When this ranking was last placed ("Ranked Oct 3"). A re-rank re-dates it: `rerank_bev` deletes
   * the row and re-inserts it, which is what the Recent sort, the Bev'd row's date and Activity's
   * post time all want. There is no record of when a Bev was first ranked.
   */
  createdAt: string;
  /** Last written, which includes a re-space of the bucket by someone else's placement. */
  updatedAt: string;
}

/**
 * A ranking with the Bev it ranks: Bev'd list rows and profile Activity posts.
 *
 * `venue` (contract 3.5.0) is where the user had it, or null when they did
 * not say. It belongs to the user's ranking of the Bev rather than to this
 * row, so it survives a re-rank untouched.
 */
export type RankedBev = Ranking & { bev: BevSummary; venue: Venue | null };

/**
 * One answer from the placement flow, structurally identical to
 * `@bevi/ranking`'s `RankingComparison`. Every comparison is sent.
 */
export interface Comparison {
  winnerBevId: string;
  loserBevId: string;
  /** "Too close to call". */
  tie: boolean;
}

export interface FeedItem {
  tasting?: TastingRecord;
  id: string;
  type: FeedEventKind;
  actor: Profile;
  bev: BevSummary;
  /** The actor's score for this Bev. */
  score: number;
  /** The actor's bucket for this Bev. */
  bucket: Bucket;
  /** The actor's ranking note, if they wrote one. */
  note: string | null;
  createdAt: string;
  inMyWantToTry: boolean;
  /** Total likes on this post. */
  likeCount: number;
  /** Whether the caller has liked it. */
  likedByMe: boolean;
  /** Total comments on this post, excluding deleted ones. */
  commentCount: number;
  /**
   * The first seven comments (at most), oldest first. With `commentCount` of
   * seven or fewer this is the whole thread, so the post shows every comment
   * inline without a second call; above seven the app collapses to "View all
   * N comments" (previewing some of these if it likes) and fetches the thread
   * with `comments.list`.
   *
   * Since 3.30.0 these are top-level comments only (replies stay in their
   * thread), while `commentCount` still counts replies. So when it is larger
   * than this list, some comments are replies the post does not show.
   */
  comments: Comment[];
  /**
   * People the caller follows who have also ranked this post's Bev, each with
   * their own score and bucket for it ("Also Bev'd by ana 8.4"). Never the
   * post's actor and never the caller. At most three, the most recently
   * ranked first; `alsoBevdCount` is how many there are in all. Empty on a
   * Bev nobody else the caller follows has ranked.
   */
  alsoBevdBy: FriendScore[];
  /** The total behind `alsoBevdBy`, so it is never less than `alsoBevdBy.length`. */
  alsoBevdCount: number;
  /**
   * Where the actor had this Bev (contract 3.5.0), or null when they did not
   * say. Anyone who may see the post may see this, so an `ExplorePost` has it
   * too. It is the place on the actor's ranking today, not a snapshot from
   * when the post was written: changing it changes every post about that Bev.
   */
  venue: Venue | null;
}

/**
 * A comment on a post. Since contract 3.30.0 comments thread one level deep, as on Instagram: a
 * top-level comment (`parentId` null) can have replies, and a reply to a reply joins the same
 * thread rather than nesting further.
 */
export interface Comment {
  id: string;
  author: Profile;
  /** The text as written. A reply's "@handle" is not in it: draw it from `replyTo`. */
  body: string;
  createdAt: string;
  /** 3.30.0: the top-level comment this reply sits under; null on a top-level comment. */
  parentId: string | null;
  /**
   * 3.30.0: whom a reply answers, drawn as "@handle" before its body. Null on a top-level comment
   * and on a reply to the author's own comment. The handle is read live, so it follows a rename.
   */
  replyTo: CommentReplyTo | null;
  /** 3.30.0: likes on this comment. */
  likeCount: number;
  /** 3.30.0: whether the caller has liked it. */
  likedByMe: boolean;
  /**
   * 3.30.0: the replies the caller can see under a top-level comment ("View 3 replies"); always 0
   * on a reply.
   */
  replyCount: number;
}

/** 3.30.0: the person a reply answers (`Comment.replyTo`). */
export interface CommentReplyTo {
  /** `Profile.id`. */
  id: string;
  handle: string;
}

export interface FeaturedBev {
  bev: BevSummary;
  heroImageUrl: string;
  tagline: string | null;
  startsAt: string;
  endsAt: string | null;
}

/**
 * One period's winner (LaTeX §10.3): among the Bevs ranked at least once in the period, the one
 * with the highest current Bayesian score; ties go to more rankings in the period, then more
 * raters overall, then name (code points), then id. Periods are America/New_York calendar days
 * and ISO weeks (Monday start). `bev.bayesScore` is the score the winner was picked by, so it
 * is set even for a Bev with a single rating.
 */
export interface PeriodWinner {
  bev: BevSummary;
  /** First day of the period, `YYYY-MM-DD` in New York: the day itself, or the week's Monday. */
  periodStart: string;
  /** Rankings of `bev` created in the period. */
  rankingsInPeriod: number;
  /** false when nothing was ranked in the current period and this is the latest one that had rankings. */
  isCurrent: boolean;
}

/** Both cards at the top of the feed; a side is null only when nothing the caller may see was ever ranked. */
export interface BevOfPeriod {
  day: PeriodWinner | null;
  week: PeriodWinner | null;
}

export interface LeaderboardRow {
  rank: number;
  bev: BevSummary;
  bayesScore: number;
  ratingCount: number;
  /** The caller's own score, if ranked. */
  myScore: number | null;
}

export interface UserLeaderboardRow {
  /**
   * Competition rank by `points`: ties share a rank and the next rank skips
   * (1, 2, 2, 4). On `leaderboard.users` it is the rank on Bevi; on
   * `leaderboard.friends` it is the rank among the caller and the people they
   * follow, starting again from 1.
   */
  rank: number;
  profile: Profile;
  points: number;
  bevsRanked: number;
  currentStreak: number;
}

export interface Recommendation extends TasteHints {
  bev: BevSummary;
  predictedScore: number;
  /** Evidence heuristic in [0, 1], not a calibrated probability of liking this Bev. */
  confidence: number;
  /** DISCOVER makes no personal, social, or popularity claim when no term contributes positively. */
  reason: 'CATEGORY' | 'SIMILAR' | 'NEIGHBOURS' | 'POPULAR' | 'DISCOVER';
  isExploration: boolean;
  generatedAt: string;
}

export interface RecommendationsResult {
  /** Served-list identity; absent when best-effort instrumentation was unavailable. */
  requestId?: string;
  /** Hidden suggestions, until individually restored or reset. Not rankings or dislikes. */
  hiddenCount?: number;
  items: Recommendation[];
  generatedAt: string;
  /** Number of the caller's rankings the run used ("Based on N Bevs you've ranked"). */
  basedOnCount: number;
  rankingVersion: string;
}

export interface WantToTryItem {
  bev: BevSummary;
  savedAt: string;
  /** "Saved from @arjun" when saved from someone's post. */
  via: Profile | null;
}

/**
 * An Explore post: a `FeedItem` by someone the caller does NOT follow, so it
 * carries no engagement at all (D-15). It is deliberately a `FeedItem` minus
 * `likeCount`, `likedByMe`, `commentCount` and `comments` rather than those
 * fields nulled, so a screen cannot render a heart or a count by accident —
 * `get_explore` does not return them either.
 *
 * It also leaves out `alsoBevdBy` and `alsoBevdCount` (contract 2.12.0):
 * those are computed for the feed and a user's activity only, and
 * `get_explore` is unchanged.
 */
export type ExplorePost = Omit<
  FeedItem,
  'likeCount' | 'likedByMe' | 'commentCount' | 'comments' | 'alsoBevdBy' | 'alsoBevdCount'
>;

/**
 * One Bev-graph edge weight, as `bevs.similarities` returns it: how similar
 * `bevId` is to the Bev that was asked about, in [0, 1].
 *
 * Read from the `bev_edges` mirror in Postgres (A-16), which the nightly graph
 * sync writes. **The mirror is empty until that sync job lands**, and even once
 * it runs a pair only has a row when its weight cleared `EDGE_MIN_WEIGHT` and
 * it survived one of the two Bevs' top-`EDGE_TOP_K` cut. So a missing pair is
 * the normal case, not an error: fall back to `treeSimilarity` /
 * `contentSimilarity` from `@bevi/ranking` when there is no weight.
 */
export interface BevSimilarity {
  bevId: string;
  /** `edgeWeight()` from `@bevi/ranking`, LaTeX §10.1 eq. (18). 0–1. */
  weight: number;
}

/**
 * A Bev in one of the caller's buckets, with just the catalog fields the
 * similarity formulas need (`rankings.listBucketBevs`). The id list is exactly
 * `rankings.listBucket`'s, in the same order.
 */
export interface BucketBev {
  id: string;
  categoryId: CategoryId;
  /** `normaliseBrand(brand)` from `@bevi/ranking`; null when the Bev has no brand. */
  brandKey: string | null;
}

/**
 * The backend's version gate and maintenance flag, as `meta.getAppConfig`
 * returns it: the single `app_config` row (IA-2), which only an operator can
 * write. It is how the backend tells a binary it cannot redeploy "update" or
 * "we are down on purpose", so it is readable signed out.
 *
 * Both versions are plain `x.y.z` semver strings (three non-negative integers,
 * no prefix, no pre-release tag). Compare them part by part as numbers, never
 * as strings: '0.10.0' is above '0.9.0'. A floor of '0.0.0' gates nobody, and
 * is what both are seeded with.
 */
export interface AppConfig {
  /** Private negative feedback and repeat-order questions. Missing means off. */
  tasteFeedbackEnabled?: boolean;
  /** Post preparations and private usuals. Missing means off. */
  drinkOrdersEnabled?: boolean;
  /** Personal venue highlights and nearby saved menu reads. Missing means off. */
  venueHighlightsEnabled?: boolean;
  /** Backend-confirmed photo support. Missing/false keeps upload controls hidden. */
  rankingPhotosEnabled?: boolean;
  /** Existing-post editing is deployed separately. Missing/false hides its editor. */
  postPhotoEditingEnabled?: boolean;
  /**
   * The lowest app version still allowed to use this backend, `x.y.z`. Compare
   * it with the INSTALLED binary's version; a build below it must update.
   */
  minAppVersion: string;
  /**
   * The lowest `CONTRACT_VERSION` the backend still serves, `x.y.z`. Compare it
   * with the `CONTRACT_VERSION` the client was built against; a client below
   * it would be handed responses it cannot parse, so it must update too.
   */
  minContractVersion: string;
  /** Planned downtime: true means show the maintenance screen instead of the app. */
  maintenance: boolean;
  /**
   * What to show while `maintenance` is true: one sentence, at most 280
   * characters, e.g. "Back by 9pm ET." Null when there is none, and the client
   * uses its own wording. Carries no meaning while `maintenance` is false.
   */
  maintenanceMessage: string | null;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// ---------------------------------------------------------------------------
// Notifications (T-31, contract 3.7.0)
// ---------------------------------------------------------------------------

/** The comment a 'comment' notification is about, as it reads now. */
export interface NotificationComment {
  /** `Comment.id`. */
  id: string;
  body: string;
}

/**
 * One row of the notifications inbox, from `notifications.list`: someone
 * followed the caller, or liked or commented on one of the caller's posts.
 *
 * Likes on one post share a row ("ana and 2 others liked your Coke"); a
 * follow and a comment are a row each. Every row is checked against what is
 * true NOW, not when it happened: an unfollow, an unlike, a deleted comment or
 * a block in either direction hides it, and a post that is gone takes its
 * likes and comments with it.
 */
export interface Notification {
  /**
   * The newest notification in the row. Rows are ordered by it, newest first,
   * and it is the cursor `notifications.markRead(upToId)` takes: pass the
   * first row's id to mark everything on screen read. A new like on an older
   * post gives that post's row a new id, which moves it back to the top.
   */
  id: string;
  kind: NotificationKind;
  /** When the newest notification in the row happened. */
  createdAt: string;
  /** Whether any notification in the row is unread. */
  unread: boolean;
  /**
   * Who did it, newest first: at most two, and exactly one for a follow, a
   * comment or a reply. `isFollowing` is whether the caller follows them, so a follow
   * row can offer "Follow back". Never the caller.
   */
  actors: ProfileRow[];
  /**
   * How many people the row is about, so `actorCount - actors.length` is the
   * "and N others". Never less than `actors.length`; 1 for a follow, a
   * comment or a reply. Likes on one post, and (3.30.0) likes on one comment,
   * are one row.
   */
  actorCount: number;
  /** The post liked or commented on (`FeedItem.id`, for `feed.getPost`); null for a follow. */
  postId: string | null;
  /** That post's Bev; null for a follow. */
  bev: BevSummary | null;
  /**
   * The comment: the one written on a 'comment' row, the reply on a 'reply' row, the comment liked
   * on a 'comment_like' row (3.30.0); null on the others.
   */
  comment: NotificationComment | null;
}

/**
 * The caller's push switches (T-31 Release 2, contract 3.8.0), from
 * `notifications.getSettings`. A push is sent only when `paused` is false AND
 * that kind's switch is on. Pausing never changes the four switches, so
 * un-pausing restores exactly what was on. Defaults: not paused; `follows`,
 * `likes` and `comments` on; `posts` off.
 */
export interface NotificationSettings {
  /** Every push off, the four switches kept as they are. */
  paused: boolean;
  /** Someone followed the caller. */
  follows: boolean;
  /** Someone liked one of the caller's posts. */
  likes: boolean;
  /** Someone commented on one of the caller's posts. */
  comments: boolean;
  /** Someone the caller chose (`notifications.setPostNotification`) posted a Bev. */
  posts: boolean;
}

/**
 * Someone the caller follows, from `notifications.listPostNotificationPeople`:
 * `subscribed` is whether a push is on for their new posts. `isFollowing` is
 * always true, as every row is someone the caller follows.
 */
export type PostNotificationPerson = ProfileRow & {
  subscribed: boolean;
};

// ---------------------------------------------------------------------------
// Venues (S-10 + A-08)
// ---------------------------------------------------------------------------

/**
 * The five-borough bounding box, and the only copy the app should read
 * (decision 36). THE SAME SIX FIGURES are the `venues_nyc_bounds` CHECK in
 * `20261102000300` and the Overpass clip in `scripts/venues/import-core.ts`,
 * so the map cannot pan to a region where a venue could not legally exist.
 *
 * M-16 passes this to Google Maps as
 * `restriction: { latLngBounds: NYC_BOUNDS, strictBounds: true }`.
 */
export const NYC_BOUNDS = {
  south: 40.477,
  north: 40.918,
  west: -74.26,
  east: -73.7,
} as const;

/** A map viewport, in the same shape as `NYC_BOUNDS`. */
export interface LatLngBounds {
  south: number;
  north: number;
  west: number;
  east: number;
}

export type VenueKind = 'chain' | 'craft';

/**
 * What kind of place a venue is (contract 3.5.0), for the glyph on a map pin
 * and a picker row: a cafe, a store (convenience, grocery, pharmacy, deli), a
 * bar, a liquor shop, a restaurant, or 'other' when nothing has said. `kind`
 * cannot stand in for it: a Starbucks and a Duane Reade are both chains.
 */
export type PlaceType = 'cafe' | 'store' | 'bar' | 'liquor' | 'restaurant' | 'other';
export const PLACE_TYPES: readonly PlaceType[] = ['cafe', 'store', 'bar', 'liquor', 'restaurant', 'other'];

export type Borough = 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx' | 'Staten Island';

/**
 * A venue: a shop, cafe or bar that carries Bevs. Imported from OpenStreetMap
 * (ODbL, "© OpenStreetMap contributors" — M-16 shows the credit in the map's
 * attribution control) plus our own curation.
 */
export interface Venue {
  id: string;
  name: string;
  kind: VenueKind;
  /**
   * Contract 3.5.0. 'other' for a venue nothing has typed yet, and on the
   * parked venue map's reads (`inView`, `get`), which predate it.
   */
  placeType: PlaceType;
  lat: number;
  lng: number;
  address: string | null;
  /**
   * Null for most venues today: OSM has no neighbourhood for any venue in the
   * starting area, so this is filled by us rather than imported. Treat a null
   * as "not known", not as an error.
   */
  neighborhood: string | null;
  borough: Borough | null;
  /**
   * OSM's `opening_hours` string, verbatim and unparsed. Only meaningful when
   * `hoursKnown` is true; otherwise show "Hours unknown" rather than trying to
   * read it. Open now is best-effort by decision (A-08).
   */
  hoursOsm: string | null;
  hoursKnown: boolean;
  website: string | null;
}

/**
 * One pin on the map. The score is of the venue's assortment, not of the
 * venue: the best figure among the Bevs it carries.
 *
 * `bestScore` is the best stored Bayesian score among them, so it is the same
 * number the leaderboard shows; `predictedScore` is the best prediction for
 * the caller among the Bevs that have no Bayesian score yet. Both are null
 * when neither applies, which is why the pin still exists — a venue with an
 * assortment is worth showing even before anyone has rated what it sells.
 *
 * A venue with NO assortment gets no pin at all (D-13), so every `VenuePin`
 * has at least one Bev behind it.
 */
export interface VenuePin {
  venue: Venue;
  bestScore: number | null;
  predictedScore: number | null;
  /**
   * Whether the venue is open at the moment the server answered, or null when
   * `venue.hoursKnown` is false -- exactly then: `hoursKnown` is true only when
   * the evaluator understood the string. Best-effort (A-08).
   */
  openNow: boolean | null;
  /** How many Bevs the venue is known to carry. Always at least 1. */
  bevCount: number;
}

/** A venue with the Bevs it carries, for the detail sheet. */
export interface VenueDetail {
  venue: Venue;
  openNow: boolean | null;
  /** The assortment, best Bayesian score first, then by name. */
  bevs: BevSummary[];
}

/**
 * The filters `venues.inView` accepts. Every one is optional and ANDed, and an
 * empty array is the same as leaving that filter out.
 */
export interface VenueFilters {
  /** Root category ids; a venue matches when it carries a Bev in any of them. */
  categoryIds?: CategoryId[];
  kinds?: VenueKind[];
  priceTiers?: PriceTier[];
  neighborhoods?: string[];
  /** Only venues we can evaluate as open right now (`hoursKnown`). */
  openNow?: boolean;
}

// ---------------------------------------------------------------------------
// Where a Bev was had (contract 3.5.0)
// ---------------------------------------------------------------------------

/** A position on the Earth, in degrees. */
export interface LatLng {
  lat: number;
  lng: number;
}

/** One result of `venues.search`. */
export interface VenueMatch {
  venue: Venue;
  /** From the `near` position that was given, rounded to a metre; null when none was. */
  distanceMeters: number | null;
}

/**
 * A place Bevi does not have yet, as `venues.searchMore` finds it. It is not a
 * `Venue` and has no Bevi id: pass `placeId` to `venues.addPlace` to make it
 * one. Show it, do not keep it.
 */
export interface ExternalPlace {
  placeId: string;
  name: string;
  /** What the outside directory says the place is, as it will be saved by `addPlace`. */
  placeType: PlaceType;
  address: string | null;
  lat: number;
  lng: number;
  distanceMeters: number | null;
}

/**
 * Whose Bevs a map read covers: the caller's, those of the people the caller
 * follows, or both.
 */
export type BevdScope = 'mine' | 'friends' | 'all';

/** A visible person represented on a map pin, with only the fields needed to draw an avatar. */
export interface PinPerson {
  id: string;
  handle: string;
  avatarUrl: string | null;
}

/** One pin on the map of where Bevs were had: a venue and how much happened there. */
export interface BevdPin {
  venue: Venue;
  /** Rankings in scope with this venue. Always at least 1. Two people's Coke is two. */
  bevCount: number;
  /** How many of those are the caller's own, so `bevCount - mineCount` is the friends'. */
  mineCount: number;
  /** When the most recent of them was ranked. */
  latestAt: string;
  /** Up to three distinct people other than the caller, newest ranking first, then id for ties. */
  people: PinPerson[];
}

/** One ranking behind a pin: who had what there. */
export interface BevdHere {
  user: Profile;
  ranking: RankedBev;
}

/** Everything in scope that was had at one venue, the most recent first. */
export interface BevdAtVenue {
  venue: Venue;
  /** Never empty. */
  items: BevdHere[];
}

/** How much of the caller's Bev'd list says where. */
export interface BevLocationSummary {
  rankedCount: number;
  /** Never more than `rankedCount`. */
  locatedCount: number;
}


/**
 * Where a nutrition snapshot's numbers came from. Both are user-confirmed, and
 * neither is a verified transcription of the package:
 *
 * - `openfoodfacts`: a barcode the person scanned, matched against the Open
 *   Food Facts database. Carries `barcode` and the product page `sourceUrl`.
 * - `label-ocr`: the nutrition panel read out of a photo the person took of
 *   their own drink, for the drinks the barcode database does not have. No
 *   barcode and no third-party page, so both of those fields are null.
 */
export type NutritionSource = 'openfoodfacts' | 'label-ocr';

/** Nutrition snapshot, with its original serving basis and where it came from. */
export interface NutritionPreview {
  /**
   * The scanned code, for a barcode match; null for a label read from a photo.
   * Nothing renders it -- it is kept so a snapshot can be traced back to the
   * product it was matched against.
   */
  barcode: string | null;
  productName: string;
  /**
   * Stable presentation strings: `Per serving (${servingSize})` or
   * `Per 100 g / 100 ml (as listed)`. NutritionCard parses these exact English
   * forms, so changing them requires a versioned move to structured fields.
   * A label read produces one of the same two forms.
   */
  basis: string;
  calories: number | null;
  fatGrams: number | null;
  carbohydrateGrams: number | null;
  sugarGrams: number | null;
  proteinGrams: number | null;
  sodiumMg: number | null;
  /**
   * The Open Food Facts product page, for a barcode match; null for a label
   * read, whose only source is the person's own photo. A reader that offers to
   * open it must check for null first.
   */
  sourceUrl: string | null;
  /**
   * How to read the two fields above, and what to credit on screen. Snapshots
   * stored before contract 3.10.0 have no `source` of their own and are mapped
   * to `openfoodfacts`, which is what they all are.
   */
  source: NutritionSource;
}

/**
 * What a barcode lookup knows about the product, for filling in a new Bev's
 * details (contract 3.4.0). Every field but `barcode` is null when the provider
 * does not list it: a null is never replaced with a guess, and the person
 * checks and can change whatever was filled in before creating the Bev. Flavor
 * and price are not here because the provider has neither.
 */
export interface BarcodeProduct {
  barcode: string;
  /**
   * The product's name as the provider lists it, tidied to fit a Bev: whitespace
   * collapsed, cut to a Bev name's length, all capitals put in title case.
   */
  name: string | null;
  /** The first brand the provider lists, tidied the same way. */
  brand: string | null;
  /**
   * The Bevi category the provider's own categories map to. It can be an
   * alcoholic one, whoever asks: the lookup is callable signed out and does not
   * know the viewer, so a caller must not offer a category the viewer cannot
   * see (`bevs.create` refuses it with 'age_restricted' either way).
   */
  categoryId: CategoryId | null;
  /** null when the product has no usable nutrition data. */
  nutrition: NutritionPreview | null;
}
