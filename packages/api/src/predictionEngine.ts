// Pure adapter shared by the Expo client and the Deno scorer. No Supabase SDK, Node or network.
import {
  RANKING_VERSION,
  MIN_N_USER,
  predictScore,
  recommend,
  parseTimestamp,
  localDayKey,
  flavorTokens,
  normaliseBrand,
  type BevFeatures,
  type PredictionSnapshot,
  type Stats,
  type UserSnapshot,
} from '../../ranking/src/index.ts';
import type {
  BevSummary,
  BevPrediction,
  Recommendation,
  RecommendationsResult,
} from '../../../shared/src/types.ts';
import type { CategoryId, PhotoStatus, PriceTier } from '../../../shared/src/enums.ts';
import { attachTaste, tasteHints } from './taste.ts';

type AssetUrl = (bucket: 'bev-photos' | 'bev-icons', path: string | null) => string | null;

type Num = number | string | null;
// The 14th element, the icon path, since 20261112000300; absent from an older payload.
type BevTuple = [
  string,
  string,
  string | null,
  string | null,
  string,
  number,
  boolean,
  string | null,
  boolean,
  number,
  Num,
  Num,
  Num,
  (string | null)?,
];

export interface SnapshotJson {
  /** Optional on pre-3.29 backends. Decoded independently of the original Bev tuples. */
  taste?: unknown;
  generatedAt: string;
  viewer: {
    id: string;
    timezone: string | null;
    canSeeAlcohol: boolean;
    rankingCount: number;
    picks?: string[] | null;
  };
  global: { n: number; mean: Num; stddev: Num; byCategoryMean: Record<string, Num> };
  users: Array<[string, number, Num, Num]>;
  categoryStats: Array<[string, string, number, Num, Num]>;
  bevs: BevTuple[];
  rankings: Array<[string, string, Num]>;
  /** S-21 (20261101000100): [src, dst, weight] per bev_edges row touching the viewer's ranked Bevs. */
  edges?: Array<[string, string, Num]> | null;
  /** Stage 4 (20261101000100): the viewer's user_neighbors rows as [alias, sim, common]. */
  userNeighbors?: Array<[string, Num, number]> | null;
  /** A-16 (4) (20261110000100): [bev_id, community_id (the taste family), pagerank, bridge] per visible Bev with a bev_graph_stats row. */
  bevGraph?: Array<[string, string, Num, Num]> | null;
}

export interface ViewerSnapshot {
  snapshot: PredictionSnapshot;
  /** Card data for every Bev in the snapshot, by id. */
  summaries: Map<string, BevSummary>;
  viewer: { id: string; timezone: string; canSeeAlcohol: boolean; rankingCount: number };
}

/** numeric comes back from Postgres as a number or a string; null means no data. */
const num = (v: Num, fallback = 0): number => (v === null || v === undefined ? fallback : Number(v));
const stats = (n: number, mean: Num, sd: Num): Stats => ({ n, mean: num(mean), stddev: num(sd) });

export function decodeSnapshot(json: SnapshotJson, asset: AssetUrl): ViewerSnapshot {
  const viewer = {
    id: json.viewer.id,
    timezone: json.viewer.timezone ?? 'UTC',
    canSeeAlcohol: json.viewer.canSeeAlcohol,
    rankingCount: json.viewer.rankingCount,
  };

  const bevs: Record<string, BevFeatures> = {};
  const summaries = new Map<string, BevSummary>();
  for (const [
    id,
    name,
    brand,
    flavor,
    categoryId,
    priceTier,
    priceEstimated,
    photoPath,
    isAlcoholic,
    ratingCount,
    mean,
    sd,
    bayes,
    iconPath,
  ] of json.bevs) {
    bevs[id] = {
      id,
      categoryId: categoryId as CategoryId,
      brandKey: normaliseBrand(brand),
      flavorTokens: flavorTokens(name, flavor),
      priceTier: priceTier as PriceTier,
      ratingCount,
      mean: num(mean),
      stddev: num(sd),
      isAlcoholic,
    };
    summaries.set(id, {
      id,
      name,
      brand,
      flavor,
      categoryId: categoryId as CategoryId,
      photoUrl: asset('bev-photos', photoPath),
      iconUrl: asset('bev-icons', iconPath ?? null),
      iconLabelBand: null,
      photoStatus: 'ready' as PhotoStatus,
      priceTier: priceTier as PriceTier,
      priceEstimated,
      ratingCount,
      bayesScore: bayes === null ? null : num(bayes),
    });
  }

  const users: Record<string, UserSnapshot> = {};
  for (const [alias, n, mean, sd] of json.users) {
    users[alias] = {
      id: alias,
      stats: stats(n, mean, sd),
      categoryStats: {},
      canSeeAlcohol: alias === viewer.id && viewer.canSeeAlcohol,
    };
  }
  for (const [alias, categoryId, n, mean, sd] of json.categoryStats) {
    const u = users[alias];
    if (u) u.categoryStats[categoryId as CategoryId] = stats(n, mean, sd);
  }

  const byCategoryMean: Record<string, number> = {};
  for (const [c, m] of Object.entries(json.global.byCategoryMean)) byCategoryMean[c] = num(m);

  const snapshot: PredictionSnapshot = {
    version: RANKING_VERSION,
    generatedAt: json.generatedAt,
    viewer: { id: viewer.id, picks: [...(json.viewer.picks ?? [])] },
    global: { mean: num(json.global.mean), stddev: num(json.global.stddev), byCategoryMean },
    bevs,
    users,
    rankings: json.rankings.map(([userId, bevId, score]) => ({ userId, bevId, score: num(score) })),
  };
  // Both are optional in @bevi/ranking and read only by opt-in modes (`bevSimilarity: 'edges'`,
  // `userSimilarity: 'stored'`). Set only when the key is present, even as []: an absent field means
  // "not provided" (fall back), whereas [] means "provided, and there are none".
  if (Array.isArray(json.edges)) {
    snapshot.edges = json.edges.map(([a, b, w]) => ({ a, b, w: num(w) }));
  }
  if (Array.isArray(json.userNeighbors)) {
    snapshot.userNeighbours = {
      [viewer.id]: json.userNeighbors.map(([userId, sim, common]) => ({ userId, sim: num(sim), common })),
    };
  }
  // Each Bev's place in the graph, as the nightly graph sync computed it: its taste family
  // (`community`), its PageRank and its bridge score. Optional in @bevi/ranking and read only by
  // opt-in modes of `recommend()`. Same rule as above: set only when the key is present, even as
  // [] (which maps to {}: "provided, and no Bev has stats yet"), so an older payload without the
  // key maps to a snapshot without the field. `community` is an opaque id, to be compared for
  // equality only.
  if (Array.isArray(json.bevGraph)) {
    const bevGraph: NonNullable<PredictionSnapshot['bevGraph']> = {};
    for (const [bevId, community, pagerank, bridge] of json.bevGraph) {
      bevGraph[bevId] = { community, pagerank: num(pagerank), bridge: num(bridge) };
    }
    snapshot.bevGraph = bevGraph;
  }
  attachTaste(snapshot, json.taste);
  return { snapshot, summaries, viewer };
}

/**
 * The day the seed is for. Only the day's shuffle depends on it, so an unreadable timestamp or
 * timezone (an engine's date parser, an unknown zone) falls back rather than failing the whole
 * list. In order: the viewer's local day at `generatedAt`; else the UTC date of `generatedAt`;
 * else, when `generatedAt` itself cannot be read, today's UTC date. Never a constant, which
 * would give that person the same shuffle every day.
 */
export function seedDay(generatedAt: string, timeZone: string): string {
  try {
    return localDayKey(generatedAt, timeZone);
  } catch {
    const ms = parseTimestamp(generatedAt);
    return new Date(Number.isNaN(ms) ? Date.now() : ms).toISOString().slice(0, 10);
  }
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** The same seeded engine, scope, rounding and card projection in both runtimes. */
export function scorePage(
  current: ViewerSnapshot,
  hiddenIds: string[],
  limit: number,
  categoryId?: CategoryId,
): RecommendationsResult {
  const { snapshot, summaries, viewer } = current;
  const { generatedAt } = snapshot;
  const base = {
    generatedAt,
    basedOnCount: viewer.rankingCount,
    rankingVersion: RANKING_VERSION,
    hiddenCount: hiddenIds.length,
  };
  if (viewer.rankingCount < MIN_N_USER) return { ...base, items: [] };
  const seed = viewer.id + ':' + seedDay(generatedAt, viewer.timezone);
  const items: Recommendation[] = recommend(snapshot, viewer.id, {
    ordering: 'personal',
    n: limit,
    seed,
    categoryId,
    excludeBevIds: hiddenIds,
  }).flatMap((r) => {
    const bev = summaries.get(r.bevId);
    if (!bev) return [];
    return [
      {
        bev,
        predictedScore: round2(r.score),
        confidence: r.confidence,
        reason: r.reason,
        isExploration: r.isExploration,
        generatedAt,
        ...tasteHints(r),
      },
    ];
  });
  return { ...base, items };
}

export function scoreOne(current: ViewerSnapshot, bevId: string): BevPrediction | null {
  const { snapshot, viewer } = current;
  const bev = current.summaries.get(bevId);
  if (
    viewer.rankingCount < MIN_N_USER ||
    !bev ||
    !snapshot.bevs[bevId] ||
    (snapshot.bevs[bevId].isAlcoholic && !viewer.canSeeAlcohol)
  )
    return null;
  const p = predictScore(snapshot, viewer.id, bevId);
  return {
    score: round2(p.score),
    confidence: p.confidence,
    generatedAt: snapshot.generatedAt,
    rankingVersion: RANKING_VERSION,
    ...tasteHints(p),
  };
}
