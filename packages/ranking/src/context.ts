// Derived data for one PredictionSnapshot (effective stats, z-scores, raters per Bev, user
// similarities, the stored edge, neighbour and Bev-graph lookups), computed once per snapshot and
// cached in a WeakMap.
// Snapshots are treated as immutable once passed to predictScore / recommend.

import { RANKING_VERSION } from './constants.ts';
import { effectiveGlobalStats, effectiveUserStats, populationStats, zScore } from './stats.ts';
import { bucketForScore } from './score.ts';
import type { PreparedContentFeatures } from './similarity.ts';
import type { BevGraphStats, BevId, CategoryId, MeanStd, PredictionSnapshot, Stats, UserId, UserNeighbour } from './types.ts';

export interface CategoryEvidence { sum: number; n: number; disliked: number }

/**
 * A Bev's place in the similarity graph as `recommend` reads it (`bevGraphLookup`). `community` is a
 * namespaced key, not the stored id: 'c:' + the stored community id, or 'b:' + the Bev's own id for
 * a Bev with no `bevGraph` entry, which is a singleton community of its own. Two Bevs share a
 * community exactly when their keys are equal, and the different prefixes keep a singleton from ever
 * matching a real community, whatever string the sync chose for it.
 */
export interface BevGraphNode {
  community: string;
  /** As stored; 0 for a Bev with no entry. Read by no formula in 1.8.0. */
  pagerank: number;
  /** As stored, in [0, 1]; 0 for a Bev with no entry. */
  bridge: number;
}

export interface SnapshotContext {
  globalEffective: MeanStd;
  userStats: Map<UserId, Stats>;
  userEffective: Map<UserId, MeanStd>;
  /** All current ratings, including targeted dislikes that must still count as tried. */
  scores: Map<UserId, Map<BevId, number>>;
  /** z_{u,b} for general taste evidence, keyed user → Bev. */
  z: Map<UserId, Map<BevId, number>>;
  /** Users who ranked each Bev, with their z. */
  raters: Map<BevId, Array<{ userId: UserId; z: number }>>;
  /** Lazy O(catalog) feature cache; never stores all Bev pairs. */
  contentFeatures: Map<BevId, PreparedContentFeatures>;
  /** Lazy category sums in the original ranking iteration order, per user. */
  categoryEvidence: Map<UserId, Map<CategoryId, CategoryEvidence>>;
  /** Explicit DISLIKED counts from deduplicated raw scores, not relative z-scores. */
  categoryDislikes: Map<UserId, Map<CategoryId, number>>;
  /** Lazy g_b, summed in the original rater order. */
  globalScores: Map<BevId, number>;
  /** Lazily filled: u → (v → sim'(u, v)), the cosine of §8.9 (the default). */
  userSims: Map<UserId, Map<UserId, number>>;
  /** Lazily filled: u → (v → Pearson · min(1, |common| / 5)), for `userSimilarity: 'pearson'`. */
  userSimsPearson: Map<UserId, Map<UserId, number>>;
  /**
   * Lazily filled: u → (v → sim_B(u, v) · min(1, n_v / N₀)) over u's stored neighbours, for
   * `userSimilarity: 'stored'` when u has rows. Only listed neighbours are keys; everyone else is 0.
   */
  userSimsStored: Map<UserId, Map<UserId, number>>;
  /**
   * Lazily filled on the first edges-mode call: a → (b → w) for every `snapshot.edges` row, in both
   * orientations; null when the snapshot has no `edges` field. Undefined until then, so the
   * default ('content') path never reads or validates the edges.
   */
  edgeWeights?: Map<BevId, Map<BevId, number>> | null;
  /**
   * Lazily filled on the first stored-mode call: u → (v → sim_B(u, v) as stored) for every
   * `snapshot.userNeighbours` list (an empty list gives an empty map); null when the snapshot has
   * no `userNeighbours` field. Undefined until then, so the default ('cosine') path never reads or
   * validates the neighbours.
   */
  neighbourSims?: Map<UserId, Map<UserId, number>> | null;
  /**
   * Lazily filled on the first community-mode call of `recommend`: Bev → its graph node, for every
   * Bev in `snapshot.bevs`; null when the snapshot has no `bevGraph` field. Undefined until then, so
   * the default ('none' / 'category') path never reads or validates the field.
   */
  bevGraph?: Map<BevId, BevGraphNode> | null;
}

const cache = new WeakMap<PredictionSnapshot, SnapshotContext>();
const EMPTY_STATS: Stats = { n: 0, mean: 0, stddev: 0 };

export function assertVersion(snapshot: PredictionSnapshot): void {
  if (snapshot.version !== RANKING_VERSION) {
    throw new Error(`PredictionSnapshot version ${snapshot.version} does not match RANKING_VERSION ${RANKING_VERSION}`);
  }
}

/**
 * Builds (or returns the cached) context. Choices where §8–§9 are silent:
 * - A user's μ, σ, n come from `snapshot.users[u].stats` (complete even when Arjun restricts
 *   `rankings` past ~500 users); a user missing from `users` gets stats from their rankings here.
 * - Global stats fall back to GLOBAL_FALLBACK only when `rankings` is empty.
 * - A duplicated (userId, bevId) ranking keeps the last row.
 */
export function snapshotContext(snapshot: PredictionSnapshot): SnapshotContext {
  assertVersion(snapshot);
  const hit = cache.get(snapshot);
  if (hit) return hit;

  const scores = new Map<UserId, Map<BevId, number>>();
  for (const r of snapshot.rankings) {
    let m = scores.get(r.userId);
    if (!m) scores.set(r.userId, (m = new Map()));
    m.set(r.bevId, r.score);
  }

  const global: Stats = { n: snapshot.rankings.length, mean: snapshot.global.mean, stddev: snapshot.global.stddev };
  const globalEffective = effectiveGlobalStats(global);
  const userStats = new Map<UserId, Stats>();
  const userEffective = new Map<UserId, MeanStd>();
  // A targeted dislike (e.g. a poorly prepared latte) isn't a negative vote on every
  // related drink. Keep it out of the viewer's mean, category, content and neighbour inputs.
  const viewer = snapshot.viewer;
  const targeted = new Set<BevId>();
  if (viewer?.taste?.reasons) {
    for (const [id, score] of scores.get(viewer.id) ?? []) {
      if (viewer.taste.reasons[id] && bucketForScore(score) === 'DISLIKED') targeted.add(id);
    }
  }
  const ids = new Set<UserId>([...Object.keys(snapshot.users), ...scores.keys()]);
  for (const u of ids) {
    const ratings = scores.get(u);
    const s = u === viewer?.id && targeted.size > 0 && ratings
      ? populationStats([...ratings].filter(([id]) => !targeted.has(id)).map(([, score]) => score))
      : snapshot.users[u]?.stats ?? (ratings ? populationStats([...ratings.values()]) : EMPTY_STATS);
    userStats.set(u, s);
    userEffective.set(u, effectiveUserStats(s, global));
  }

  const z = new Map<UserId, Map<BevId, number>>();
  const raters = new Map<BevId, Array<{ userId: UserId; z: number }>>();
  const categoryDislikes = new Map<UserId, Map<CategoryId, number>>();
  for (const u of [...scores.keys()].sort()) {
    const eff = userEffective.get(u) as MeanStd;
    const zu = new Map<BevId, number>();
    for (const [b, s] of scores.get(u) as Map<BevId, number>) {
      if (u === viewer?.id && targeted.has(b)) continue;
      const category = snapshot.bevs[b]?.categoryId;
      if (category !== undefined && bucketForScore(s) === 'DISLIKED') {
        let counts = categoryDislikes.get(u);
        if (!counts) categoryDislikes.set(u, (counts = new Map()));
        counts.set(category, (counts.get(category) ?? 0) + 1);
      }
      const zv = zScore(s, eff);
      zu.set(b, zv);
      let list = raters.get(b);
      if (!list) raters.set(b, (list = []));
      list.push({ userId: u, z: zv });
    }
    z.set(u, zu);
  }

  const ctx: SnapshotContext = {
    globalEffective, userStats, userEffective, scores, z, raters,
    contentFeatures: new Map(), categoryEvidence: new Map(), categoryDislikes, globalScores: new Map(),
    userSims: new Map(), userSimsPearson: new Map(), userSimsStored: new Map(),
  };
  cache.set(snapshot, ctx);
  return ctx;
}

/** Same category accumulation as Layer 1, shared by every candidate for this user. */
export function categoryEvidenceOf(snapshot: PredictionSnapshot, userId: UserId): ReadonlyMap<CategoryId, CategoryEvidence> {
  const ctx = snapshotContext(snapshot);
  const hit = ctx.categoryEvidence.get(userId);
  if (hit) return hit;
  const categories = new Map<CategoryId, CategoryEvidence>();
  for (const [id, z] of ctx.z.get(userId) ?? []) {
    const bev = snapshot.bevs[id];
    if (!bev) continue;
    let category = categories.get(bev.categoryId);
    if (!category) categories.set(bev.categoryId, (category = {
      sum: 0, n: 0, disliked: ctx.categoryDislikes.get(userId)?.get(bev.categoryId) ?? 0,
    }));
    category.sum += z;
    category.n++;
  }
  ctx.categoryEvidence.set(userId, categories);
  return categories;
}

/**
 * The symmetric lookup a → (b → w) of `snapshot.edges`, built once per snapshot; null when the
 * snapshot carries no `edges` field (undefined or null). Throws on a malformed row: an id that is
 * not a non-empty string, a self-edge, w not a finite number in [0, 1], or an unordered pair listed
 * twice (`bev_edges`' primary key and CHECKs rule all of these out in SQL).
 */
export function edgeLookup(snapshot: PredictionSnapshot): Map<BevId, Map<BevId, number>> | null {
  const ctx = snapshotContext(snapshot);
  if (ctx.edgeWeights !== undefined) return ctx.edgeWeights;
  const rows = snapshot.edges;
  if (rows === undefined || rows === null) return (ctx.edgeWeights = null);
  if (!Array.isArray(rows)) throw new RangeError('snapshot.edges must be an array');
  const m = new Map<BevId, Map<BevId, number>>();
  const put = (x: BevId, y: BevId, w: number) => {
    let row = m.get(x);
    if (!row) m.set(x, (row = new Map()));
    row.set(y, w);
  };
  rows.forEach((e, i) => {
    const { a, b, w } = e ?? ({} as { a?: unknown; b?: unknown; w?: unknown });
    if (typeof a !== 'string' || a === '' || typeof b !== 'string' || b === '') throw new RangeError(`snapshot.edges[${i}]: a and b must be non-empty ids`);
    if (a === b) throw new RangeError(`snapshot.edges[${i}]: self-edge on "${a}"`);
    if (typeof w !== 'number' || !(w >= 0 && w <= 1)) throw new RangeError(`snapshot.edges[${i}]: w must be a number in [0, 1], got ${String(w)}`);
    if (m.get(a)?.has(b)) throw new RangeError(`snapshot.edges[${i}]: the pair ("${a}", "${b}") is listed twice`);
    put(a, b, w);
    put(b, a, w);
  });
  return (ctx.edgeWeights = m);
}

/**
 * The lookup u → (v → sim) of `snapshot.userNeighbours`, built once per snapshot from the RAW
 * stored similarities (Layer 2 applies the reliability weight per call, in `simsOf`, because n_v
 * comes from the context); null when the snapshot carries no `userNeighbours` field (undefined or
 * null). Every list is validated, not only the viewer's. Throws a RangeError when the field is not
 * a plain object whose values are arrays, or on a malformed row: an id that is not a non-empty
 * string, a row naming the keyed user itself, sim not a finite number in [-1, 1], common not a
 * non-negative integer, or a neighbour listed twice for one user (`user_neighbors`' primary key and
 * CHECKs rule all of these out in SQL). `common` is validated but read by no formula.
 */
export function neighbourLookup(snapshot: PredictionSnapshot): Map<UserId, Map<UserId, number>> | null {
  const ctx = snapshotContext(snapshot);
  if (ctx.neighbourSims !== undefined) return ctx.neighbourSims;
  const field: unknown = snapshot.userNeighbours;
  if (field === undefined || field === null) return (ctx.neighbourSims = null);
  const proto = typeof field === 'object' ? Object.getPrototypeOf(field) : undefined;
  if (typeof field !== 'object' || Array.isArray(field) || (proto !== Object.prototype && proto !== null)) {
    throw new RangeError('snapshot.userNeighbours must be a plain object of arrays keyed by user id');
  }
  const m = new Map<UserId, Map<UserId, number>>();
  for (const [u, rows] of Object.entries(field as Record<string, unknown>)) {
    if (u === '') throw new RangeError('snapshot.userNeighbours: a key must be a non-empty user id');
    if (!Array.isArray(rows)) throw new RangeError(`snapshot.userNeighbours["${u}"] must be an array`);
    const sims = new Map<UserId, number>();
    rows.forEach((row: unknown, i) => {
      const where = `snapshot.userNeighbours["${u}"][${i}]`;
      const { userId, sim, common } = (typeof row === 'object' && row !== null ? row : {}) as Partial<Record<keyof UserNeighbour, unknown>>;
      if (typeof userId !== 'string' || userId === '') throw new RangeError(`${where}: userId must be a non-empty id`);
      if (userId === u) throw new RangeError(`${where}: "${u}" is listed as their own neighbour`);
      if (typeof sim !== 'number' || !(sim >= -1 && sim <= 1)) throw new RangeError(`${where}: sim must be a number in [-1, 1], got ${String(sim)}`);
      if (typeof common !== 'number' || !Number.isInteger(common) || common < 0) throw new RangeError(`${where}: common must be a non-negative integer, got ${String(common)}`);
      if (sims.has(userId)) throw new RangeError(`${where}: "${userId}" is listed twice`);
      sims.set(userId, sim);
    });
    m.set(u, sims);
  }
  return (ctx.neighbourSims = m);
}

/**
 * The lookup Bev → `BevGraphNode` of `snapshot.bevGraph`, built once per snapshot, with an entry for
 * EVERY Bev in `snapshot.bevs`: a Bev with no `bevGraph` entry (created since the last nightly sync)
 * is a singleton community of its own (key 'b:' + its id) with bridge 0. Entries for Bevs not in
 * `snapshot.bevs` are left out of the map, but validated like the rest, as `edgeLookup` and
 * `neighbourLookup` validate every row. Null when the snapshot carries no `bevGraph` field (undefined
 * or null). Throws a RangeError when the field is not a plain object keyed by Bev id, or on a
 * malformed entry, naming the Bev: not an object, `community` not a non-empty string, `pagerank`
 * not a finite number ≥ 0, `bridge` not a finite number in [0, 1] (`bev_graph_stats`' CHECKs rule
 * these out in SQL; the participation coefficient is in fact below 1).
 */
export function bevGraphLookup(snapshot: PredictionSnapshot): Map<BevId, BevGraphNode> | null {
  const ctx = snapshotContext(snapshot);
  if (ctx.bevGraph !== undefined) return ctx.bevGraph;
  const field: unknown = snapshot.bevGraph;
  if (field === undefined || field === null) return (ctx.bevGraph = null);
  const proto = typeof field === 'object' ? Object.getPrototypeOf(field) : undefined;
  if (typeof field !== 'object' || Array.isArray(field) || (proto !== Object.prototype && proto !== null)) {
    throw new RangeError('snapshot.bevGraph must be a plain object keyed by Bev id');
  }
  const stored = new Map<BevId, BevGraphStats>();
  for (const [id, entry] of Object.entries(field as Record<string, unknown>)) {
    const where = `snapshot.bevGraph["${id}"]`;
    if (id === '') throw new RangeError('snapshot.bevGraph: a key must be a non-empty Bev id');
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new RangeError(`${where} must be an object { community, pagerank, bridge }`);
    const { community, pagerank, bridge } = entry as Partial<Record<keyof BevGraphStats, unknown>>;
    if (typeof community !== 'string' || community === '') throw new RangeError(`${where}: community must be a non-empty string, got ${String(community)}`);
    if (typeof pagerank !== 'number' || !Number.isFinite(pagerank) || pagerank < 0) throw new RangeError(`${where}: pagerank must be a finite number ≥ 0, got ${String(pagerank)}`);
    if (typeof bridge !== 'number' || !(bridge >= 0 && bridge <= 1)) throw new RangeError(`${where}: bridge must be a number in [0, 1], got ${String(bridge)}`);
    stored.set(id, { community, pagerank, bridge });
  }
  const m = new Map<BevId, BevGraphNode>();
  for (const id of Object.keys(snapshot.bevs)) {
    const e = stored.get(id);
    m.set(id, e ? { community: `c:${e.community}`, pagerank: e.pagerank, bridge: e.bridge } : { community: `b:${id}`, pagerank: 0, bridge: 0 });
  }
  return (ctx.bevGraph = m);
}

/**
 * `id`'s community key in a `bevGraphLookup` map; a Bev outside the map (one the user ranked that
 * is no longer in `snapshot.bevs`) is a singleton, like a Bev with no entry.
 */
export function communityKeyOf(graph: ReadonlyMap<BevId, BevGraphNode>, id: BevId): string {
  return graph.get(id)?.community ?? `b:${id}`;
}

export function effectiveStatsOf(ctx: SnapshotContext, u: UserId): MeanStd {
  return ctx.userEffective.get(u) ?? ctx.globalEffective;
}

export function nOf(ctx: SnapshotContext, u: UserId): number {
  return ctx.userStats.get(u)?.n ?? 0;
}
