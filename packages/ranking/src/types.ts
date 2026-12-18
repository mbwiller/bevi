// Domain types used by @bevi/ranking. They mirror shared/ (contract v0) structurally;
// contract v1 re-exports the ranking-specific ones (PlacementResult, snapshots) through shared/.

export type BevId = string;
export type UserId = string;
export type CategoryId = string;

/** Gut-check bucket. The DB stores smallint 3/2/1; packages/api maps it. */
export type Bucket = 'LOVED' | 'FINE' | 'DISLIKED';

/** One answer to "Which was better?". TIE is "Too close to call". */
export type ComparisonAnswer = 'NEW_BETTER' | 'EXISTING_BETTER' | 'TIE';

/** A logged comparison, exactly as sent to `submitRanking` / `rerankBev`. */
export interface RankingComparison {
  winnerBevId: BevId;
  loserBevId: BevId;
  tie: boolean;
}

/**
 * A bucket Bev's tier in anchored placement (LaTeX §10.1, `placementTiers`): a smaller number is
 * more similar to the new Bev; null is "no tier" (never an anchor). PLACEMENT_TIER names the values.
 */
export type PlacementTier = number | null;

/**
 * What `placementTiers` reads about a Bev: its root category (`bevs.category_id`, one of the 15
 * roots) and its leaf (`bevs.leaf_category_id`), null when no finer placement is known (the
 * unsplit roots `water` and `sports`, a user-created Bev, a Bev the taxonomy left on its parent).
 */
export interface PlacementBevKind {
  categoryId: CategoryId;
  leafCategoryId: CategoryId | null;
}

/** A bucket Bev as `placementTiers` sees it (`rankings.listBucketBevs` joined with `bevs.leaves`). */
export interface PlacementListBev extends PlacementBevKind {
  id: BevId;
}

/** Phase 1 of anchored placement: the binary search over the anchors (LaTeX Algorithm alg:anchored). */
export interface PlacementAnchors {
  /** Positions in `list` of the anchors, ascending: the paper's p_1 < … < p_k, 0-based. */
  readonly positions: readonly number[];
  /**
   * Candidate anchor slots [lo, hi] ⊆ [0, k]. Phase 1 runs while lo < hi; once lo = hi = j*, the
   * state's own [lo, hi] is the gap between anchors j* and j* + 1 and Phase 2 searches it.
   */
  readonly lo: number;
  readonly hi: number;
}

/** The range [lo, hi] and the question asked, captured BEFORE an answer (for undo and the log). */
export interface PlacementStep {
  readonly comparedBevId: BevId;
  readonly answer: ComparisonAnswer;
  readonly lo: number;
  readonly hi: number;
  /** The anchor-slot range before the answer; present exactly when the placement is anchored. */
  readonly anchored?: { readonly lo: number; readonly hi: number };
}

export interface PlacementState {
  readonly bevId: BevId;
  readonly bucket: Bucket;
  /** The user's ordered Bevs in `bucket`, best first, excluding `bevId`. */
  readonly list: readonly BevId[];
  /** Candidate insertion range, 0 ≤ lo ≤ hi ≤ list.length. */
  readonly lo: number;
  readonly hi: number;
  readonly history: readonly PlacementStep[];
  readonly status: 'COMPARING' | 'DONE';
  /**
   * Anchored placement (LaTeX §10.1, M-21). Absent in a plain binary search, which is also what an
   * anchored start with no anchors produces, so a state without this field is exactly 1.4.0's.
   */
  readonly anchored?: PlacementAnchors;
  /** Original slot in this same bucket, only for an opted-in re-rank. */
  readonly previousIndex?: number;
}

/** Which search a question belongs to: the anchors (like-for-like), the gap between two anchors, or a plain search. */
export type PlacementPhase = 'PLAIN' | 'ANCHORS' | 'GAP';

export interface PlacementPrompt {
  comparedBevId: BevId;
  /** 1-based number of the question being asked. */
  step: number;
  /**
   * Upper bound: maxComparisons(list.length) (plus at most one on a near-previous search), or for an anchored
   * placement maxAnchoredComparisons(list.length, anchor positions). Constant for the whole placement.
   */
  maxSteps: number;
}

export interface PlacementResult {
  bevId: BevId;
  bucket: Bucket;
  /** 0 = best in the bucket, expectedBucketSize = append at the bottom. */
  insertIndex: number;
  /** Length of the list that was searched; the server answers `conflict` if its count differs. */
  expectedBucketSize: number;
  comparisons: RankingComparison[];
}

export interface RespacedRanking {
  bevId: BevId;
  position: number;
  /** Stored score, 2 dp. */
  score: number;
}

export interface Stats {
  n: number;
  mean: number;
  stddev: number;
}

export interface MeanStd {
  mean: number;
  stddev: number;
}

export interface ScoredRanking {
  bevId: BevId;
  categoryId: CategoryId;
  score: number;
}

export interface UserStats {
  overall: Stats;
  byCategory: Record<CategoryId, Stats>;
}

export interface LeaderboardInputRow {
  bevId: BevId;
  bayes: number;
  n: number;
  name: string;
}

// ---------------------------------------------------------------- predictions (§8.8–§8.11, §9)

export type PriceTier = 1 | 2 | 3 | 4;

/** What prediction needs to know about a Bev. `brandKey` and `flavorTokens` are pre-normalised by the snapshot builder. */
export interface BevFeatures {
  id: BevId;
  categoryId: CategoryId;
  /** Normalised brand (see `normaliseBrand`); null or '' when unknown. */
  brandKey: string | null;
  /** See `flavorTokens(name, flavor)`. */
  flavorTokens: string[];
  priceTier: PriceTier;
  ratingCount: number;
  mean: number;
  stddev: number;
  isAlcoholic: boolean;
  leafCategoryId?: string | null;
  /** Curated catalog data only. Sweetness is perceived, independent of order percent. */
  taste?: Omit<import('./edges.ts').FlavorProfile, 'alcohol'> & { serve: string };
  customizable?: boolean;
}

export type FeedbackReason = 'too_sweet' | 'too_bitter' | 'too_expensive' | 'preparation' | 'just_this';

export interface Preparation {
  milk?: string;
  sweetness?: number;
  ice?: 'none' | 'light' | 'regular' | 'extra';
}

export interface SuggestedOrder {
  order: Preparation;
  /** Distinct current rankings contributing this combination. */
  count: number;
}

export interface ViewerTaste {
  /** Days ago last shown, before today. */
  seen?: Readonly<Record<BevId, number>>;
  reasons?: Readonly<Record<BevId, FeedbackReason>>;
  /** Only current ranking posts, including {} when only other modifications were made. */
  orders?: Readonly<Record<BevId, { order: Preparation; again?: boolean }>>;
}

export interface UserSnapshot {
  id: UserId;
  /** Overall stats over ALL the user's stored scores (population stddev). */
  stats: Stats;
  categoryStats: Record<CategoryId, Stats>;
  canSeeAlcohol: boolean;
}

/**
 * One stored Bev-graph edge (`bev_edges`, LaTeX §10.1): the weight w(a, b) of an unordered pair.
 * `a` and `b` may come in either orientation (`bev_edges` stores src < dst); `w` is in [0, 1].
 */
export interface BevEdge {
  a: BevId;
  b: BevId;
  w: number;
}

/** Everything `predictScore` / `recommend` read. Treated as immutable once passed in. */
export interface PredictionSnapshot {
  /** Must equal RANKING_VERSION of the consuming bundle; otherwise the functions throw. */
  version: string;
  /** ISO; informational only. */
  generatedAt: string;
  /** Optional personal context. Picks belong only to this viewer, never to other users in the snapshot. */
  viewer?: { id: UserId; picks: readonly CategoryId[]; taste?: ViewerTaste };
  /**
   * `byCategoryMean` (the mean stored score per category) is read by no prediction formula: Layer 1
   * uses affinity in z-units, and `categoryPrior` needs the category's n as well as its mean. It is
   * kept because the eval harness's `category-mean` baseline reads it (TASKS.md M-26), and because
   * dropping it would change `get_prediction_snapshot` and packages/api (Arjun's lane) for no gain.
   */
  global: { mean: number; stddev: number; byCategoryMean: Record<CategoryId, number> };
  bevs: Record<BevId, BevFeatures>;
  users: Record<UserId, UserSnapshot>;
  /** Stored scores; z-scores are computed inside. */
  rankings: Array<{ userId: UserId; bevId: BevId; score: number }>;
  /**
   * The stored Bev-graph edges that `bevSimilarity: 'edges'` reads (TASKS.md S-21): every
   * `bev_edges` row with at least one endpoint among the Bevs ranked by a user whose predictions
   * will be computed (the viewer, in the app), each unordered pair once. A pair absent from a present
   * array has no stored edge and weighs 0. Absent (undefined or null) means "not provided": edges
   * mode then falls back to the computed content similarity. Rows whose Bevs are not in `bevs` are
   * allowed and ignored. Read lazily, only in edges mode.
   */
  edges?: BevEdge[] | null;
  /**
   * The stored taste neighbours that `userSimilarity: 'stored'` reads (Stage 4, LaTeX §6.4): for
   * each user key, that user's `user_neighbors` rows, i.e. their top TASTE_NEIGHBOUR_K users by the
   * blended similarity sim_B with sim ≥ TASTE_SIM_FLOOR, as the nightly job (A-16 (2)) stored them.
   * Keyed by the user whose neighbours they are: the viewer, in the app (other users' ids are the
   * snapshot's aliases); every user, in the eval harness. Absent (undefined or null) means "not
   * provided": stored mode then falls back to the in-snapshot cosine for everyone. A key that is
   * missing or holds an empty list means that user has no rows (not yet synced, or nobody above the
   * floor), and that user falls back too. Rows naming users absent from the snapshot are allowed
   * and weigh 0 (their reliability is that of n_v = 0). Row order does not matter. Read lazily,
   * only in stored mode, and validated then (see `neighbourLookup` in context.ts).
   */
  userNeighbours?: Record<UserId, UserNeighbour[]> | null;
  /**
   * Each Bev's place in the similarity graph (`bev_graph_stats`, network.ts, LaTeX §10.9), as the
   * nightly graph sync computed it: its taste family, PageRank and bridge score. Absent (undefined or null) means "not provided". Since 1.8.0
   * `recommend()` reads `community` and `bridge` (never `pagerank`), and only under
   * `diversity: 'community'` or `exploration: 'community'`; both are off by default and fall back
   * to the default when this field is absent. A Bev in `bevs` with no entry (created since the last
   * sync) is its own singleton community with bridge 0; entries for Bevs not in `bevs` are allowed
   * and ignored. Read lazily, and validated then (see `bevGraphLookup` in context.ts).
   */
  bevGraph?: Record<BevId, BevGraphStats> | null;
}

/** One Bev's place in the similarity graph, from the nightly graph sync (bev_graph_stats). */
export interface BevGraphStats {
  /** The Bev's taste family: its Louvain community in the flavour projection of the graph (Bevs joined through shared flavour bases and notes, attributeProjection). An opaque, stable id; the sync derives it from the family's hub, hashed so an age-gated hub's Bev id never reaches a client. Compare for equality only. */
  community: string;
  /** Weighted PageRank over SIMILAR_TO; sums to 1 over the graph the sync saw. */
  pagerank: number;
  /** Participation coefficient in [0, 1): how much of the Bev's SIMILAR_TO weight goes to Bevs of OTHER taste families. */
  bridge: number;
}

/**
 * One stored taste neighbour of a user: a `user_neighbors` row (A-16 (2), LaTeX §6.4). `sim` is the
 * blended similarity sim_B as stored (already significance-weighted, in [-1, 1]); `common` is
 * |common(u, v)|, carried for diagnostics and not read by any formula.
 */
export interface UserNeighbour {
  userId: UserId;
  sim: number;
  common: number;
}

export interface Layer1Result {
  z: number;
  confidence: number;
  parts: { affinity: number; content: number; global: number };
}

export interface Layer2Result {
  z: number;
  support: number;
  /** The neighbours used, most similar first. */
  neighbours: UserId[];
}

export interface Prediction {
  bevId: BevId;
  sweetnessMatch?: 'less' | 'more';
  suggestedOrder?: SuggestedOrder;
  /** Do not use a known mismatch to fill a discovery slot. */
  avoidDiscovery?: boolean;
  /** Blended ẑ in z-units (un-jittered). */
  z: number;
  /** clamp(μ* + σ*·ẑ, 0, 10), unrounded; the UI shows 1 dp with "~". */
  score: number;
  /** max(conf1, min(1, support)); the UI locks below CONFIDENCE_LOCK. */
  confidence: number;
  lambda: number;
  layer1: Layer1Result;
  layer2: Layer2Result;
}

export type RecommendationReason = 'CATEGORY' | 'SIMILAR' | 'NEIGHBOURS' | 'POPULAR' | 'DISCOVER';

export interface Recommendation {
  bevId: BevId;
  sweetnessMatch?: 'less' | 'more';
  suggestedOrder?: SuggestedOrder;
  /** Un-jittered predicted score. */
  score: number;
  confidence: number;
  reason: RecommendationReason;
  isExploration: boolean;
}

/**
 * The user–user similarity Layer 2 weights neighbours by. 'cosine' is §8.9's cosine of the z-scores
 * on the common Bevs, the live engine. 'pearson' re-centres both users on the common Bevs first
 * (`pearsonSimilarity` in graph.ts, docs/graph_db_implementation.md Stage 3). 'stored' reads the
 * user's stored taste neighbours from `snapshot.userNeighbours` (Stage 4): sim_B · min(1, n_v / N₀)
 * for a listed neighbour, 0 for everyone else; it falls back to 'cosine' for a user with no stored
 * rows (see `effectiveUserSimilarity`). Both alternatives are off by default until the eval harness
 * has a real export to judge them on.
 */
export type UserSimilarityKind = 'cosine' | 'pearson' | 'stored';

/**
 * The Bev–Bev similarity Layer 1's content term weights the user's ranked Bevs by. 'content' is
 * §8.8's sim(b, b′) (`contentSimilarity`), computed from the snapshot's features: the live engine.
 * 'edges' is the stored Bev-graph weight w(b, b′) from `snapshot.edges` (LaTeX §10.1), with 0 for a
 * pair that has no stored edge; it falls back to 'content' when the snapshot carries no `edges`
 * field. Off by default until the eval harness has a real export to judge it on (TASKS.md M-27 (a)).
 */
export type BevSimilarityKind = 'content' | 'edges';

/** Options of `layer1`, `layer2`, `userSimilarity` and `predictScore`. Omitted means today's engine. */
export interface PredictOptions {
  /** Layer 2's user–user similarity. Default 'cosine'. */
  userSimilarity?: UserSimilarityKind;
  /** Layer 1's Bev–Bev similarity in the content term. Default 'content'. */
  bevSimilarity?: BevSimilarityKind;
}

/**
 * How `recommend` orders its normal (non-exploration) picks. 'none' is §8.11's order, jittered ẑ
 * descending: the live engine. 'community' interleaves TASTE FAMILIES (the `community` of
 * `snapshot.bevGraph`, so Coke, Diet Coke and Pepsi count as one family although they sit in two
 * categories): the list is built greedily, each further pick from one family costing
 * DIVERSITY_PENALTY z (`diversifyByCommunity`, LaTeX §7);
 * it falls back to 'none' when the snapshot has no `bevGraph` field (see `effectiveDiversity`).
 * Off by default until there is ranking data to evaluate it on.
 */
export type DiversityKind = 'none' | 'community';

/**
 * How `recommend` defines its exploration pool. 'category' is §8.11's rule (low-affinity or unranked
 * categories, drawn ∝ exp(g_b)): the live engine. 'community' takes the candidates with g_b ≥ 0 in
 * the taste families (`snapshot.bevGraph`) the user has not ranked anything in, drawn
 * ∝ exp(g_b)·(1 + EXPLORE_BRIDGE_WEIGHT·bridge_b), and uses the 'category' pool for a call where
 * that pool is empty; it falls back to 'category' entirely when the snapshot has no `bevGraph` field
 * (see `effectiveExploration`). Off by default until there is ranking data to evaluate it on.
 */
export type ExplorationKind = 'category' | 'community';

export interface RecommendOptions extends PredictOptions {
  /** Live clients request 'personal'. Omission preserves classic ordering for experiments. */
  ordering?: 'personal' | 'classic';
  /** List length. */
  n: number;
  /** PRNG seed; the caller derives it from userId + local day so a day's list is stable. */
  seed: string;
  /** Exploration share; default EPSILON. */
  epsilon?: number;
  excludeBevIds?: BevId[];
  /** Optional root category, applied before predictions, top-N and exploration. */
  categoryId?: CategoryId;
  /** How the normal (non-exploration) list is diversified. Default 'none' (today's order). */
  diversity?: DiversityKind;
  /** How the exploration pool is defined. Default 'category' (today's rule). */
  exploration?: ExplorationKind;
}

// ---------------------------------------------------------------- taste neighbourhoods (graph.ts)

/** The taste vector's attribute nodes: `:Category`, `:Brand` and `:Flavor` in the graph. */
export type TasteAttributeKind = 'category' | 'brand' | 'flavor';

// ---------------------------------------------------------------- starter set, rank, streaks (§8.12–§8.14)

/** Structurally satisfied by shared's BevSummary. */
export interface StarterCandidate {
  id: BevId;
  name: string;
  categoryId: CategoryId;
  ratingCount: number;
}

export interface StarterOptions {
  k?: number;
  core?: number;
  maxPerCategory?: number;
  seed: string;
  excludeCategoryIds?: CategoryId[];
  /**
   * The user's go-to categories, favourite first. Only the first STARTER_PICK_QUOTAS.length
   * distinct entries not in `excludeCategoryIds` count; absent or empty means no picks.
   */
  picks?: readonly CategoryId[];
}

export interface RankPointsInput {
  bevsRanked: number;
  currentStreak: number;
  bevsCreated: number;
}

export interface RankUsersRow extends RankPointsInput {
  userId: UserId;
  /** ISO timestamp of account creation (tie-break: earlier first). */
  createdAt: string;
}

export interface RankedUser {
  userId: UserId;
  points: number;
  rank: number;
}

export type StreakPeriod = 'day' | 'week';

export interface StreakResult {
  current: number;
  longest: number;
  /** Latest period key on or before today, or null. */
  lastKey: string | null;
}
