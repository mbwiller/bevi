import * as ranking from '../../src/index.ts';
import { BAYES_C, RECOMMEND_N, bayesianAverage, bucketForScore, predictScore, recommend } from '../../src/index.ts';
import type { BevFeatures, PredictionSnapshot, Recommendation } from '../../src/index.ts';
import type { CatalogFeatures, EvalRanking } from '../dataset.ts';
import { foldSnapshot } from '../folds.ts';
import { pairCredit } from '../metrics.ts';
import type { Drink } from './catalog.ts';
import { play, type History, type State } from './history.ts';
import { PROBES, reaction, utility } from './people.ts';

export type Arm = 'engine' | 'pearson' | 'bayes' | 'classic';
export const PERSONAL = 'PERSONAL' in ranking;
export const ARMS: Arm[] = PERSONAL ? ['engine', 'pearson', 'bayes', 'classic'] : ['engine', 'pearson', 'bayes'];
export const TOP = 5;

export interface Cohort {
  drinks: Map<string, Drink>;
  features: Map<string, CatalogFeatures>;
  histories: EvalRanking[][];
  world: PredictionSnapshot;
}

/** A bounded population of other raters. Each evaluation treats the other histories as fixed
 * background. Preserve only the fields actually available to the scorer. */
export function cohort(catalog: readonly Drink[], group: readonly History[]): Cohort {
  const features = new Map<string, CatalogFeatures>();
  for (const d of catalog) {
    const { id, categoryId, brandKey, flavorTokens, isAlcoholic, priceTier } = d;
    features.set(id, { id, categoryId, brandKey, flavorTokens, isAlcoholic, priceTier });
  }
  const histories = group.map(h => h.current.rows);
  const world = foldSnapshot(features, histories.flat());
  for (const h of group) world.users[h.person.id]!.canSeeAlcohol = h.person.adult;
  return { drinks: new Map(catalog.map(d => [d.id, d])), features, histories, world };
}

export function view(c: Cohort, h: History, state: State, seen: string[] = []): PredictionSnapshot {
  const { id, adult } = h.person;
  // Rebuild all derived statistics for an earlier prefix or a follow-up trial.
  // Never carry forward the viewer's future ratings, scores, orders or reasons.
  // Replace the history in its original slot so floating point sums also match a fresh replay.
  const world = state === h.current ? c.world :
    foldSnapshot(c.features, c.histories.flatMap(rows => rows[0]!.userId === id ? state.rows : rows));
  if (world !== c.world) {
    for (const u of Object.values(world.users)) u.canSeeAlcohol = c.world.users[u.id]!.canSeeAlcohol;
  }
  const viewer = {
    id, picks: h.visits.picks,
    ...(PERSONAL ? { taste: { orders: state.orders, reasons: state.reasons,
      seen: Object.fromEntries(seen.map(key => [key, 1])) } } : {}),
  };
  let bevs = world.bevs;
  if (PERSONAL) {
    const available = new Set(state.rows.map(r => c.drinks.get(r.bevId)!.categoryId));
    bevs = {};
    for (const [key, b] of Object.entries(world.bevs)) {
      const d = c.drinks.get(key)!;
      bevs[key] = available.has(d.categoryId) && (adult || !d.isAlcoholic)
        ? { ...b, taste: d.taste, leafCategoryId: d.leafCategoryId, customizable: d.customizable } as BevFeatures
        : b;
    }
  }
  return { ...world, bevs, viewer };
}

export function checkPage(h: History, page: readonly string[], excluded: Set<string>, c: Cohort) {
  if (page.length !== RECOMMEND_N || new Set(page).size !== page.length)
    throw new Error('Incomplete or duplicate recommendations');
  for (const id of page) {
    const d = c.drinks.get(id);
    if (!d || excluded.has(id) || (d.isAlcoholic && !h.person.adult)) throw new Error('Ineligible recommendation');
  }
}

function options(arm: Arm) {
  return {
    userSimilarity: arm === 'pearson' ? 'pearson' as const : 'cosine' as const,
    ordering: PERSONAL && arm !== 'classic' ? 'personal' as const : 'classic' as const,
  };
}

function popularity(b: BevFeatures, s: PredictionSnapshot): number {
  return bayesianAverage(b.mean, b.ratingCount, { m: s.global.mean, C: BAYES_C });
}

function valid(score: number, confidence: number) {
  if (!(score >= 0 && score <= 10 && confidence >= 0 && confidence <= 1)) {
    throw new Error('Invalid prediction or confidence');
  }
}

export function pageFor(
  c: Cohort, h: History, s: PredictionSnapshot, arm: Arm, excluded: Set<string>, day = '2026-01-01',
): string[] {
  let ids: string[];
  if (arm === 'bayes') {
    ids = Object.values(s.bevs)
      .filter(b => !excluded.has(b.id) && (!b.isAlcoholic || h.person.adult))
      .map(b => ({ id: b.id, score: popularity(b, s) }))
      .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))
      .slice(0, RECOMMEND_N).map(x => x.id);
  } else {
    // The engine itself must exclude ranked drinks. Give it only explicit hides
    // and any additional untried IDs suppressed for the frozen comparison.
    const known = new Set(s.rankings.filter(r => r.userId === h.person.id).map(r => r.bevId));
    const opts = { ...options(arm), n: RECOMMEND_N, seed: h.person.id + ':' + day,
      excludeBevIds: [...excluded].filter(id => !known.has(id)) };
    const page: Recommendation[] = recommend(s, h.person.id, opts);
    for (const r of page) valid(r.score, r.confidence);
    ids = page.map(r => r.bevId);
  }
  checkPage(h, ids, excluded, c);
  return ids;
}

export function exclude(h: History, state: State) {
  return new Set([h.visits.hidden.id, ...state.rows.map(row => row.bevId)]);
}

function judge(h: History, d: Drink) {
  return utility(h.person, h.person.changed ?? h.person.initial, d);
}

// Diagnose sparse catalogs separately from the ranking policy. Compute the exact
// expected Loved share of a uniform draw after scoring. Never expose it to a model.
export function supply(c: Cohort, h: History) {
  const excluded = exclude(h, h.current);
  let eligible = 0, loved = 0;
  for (const d of c.drinks.values()) {
    if (excluded.has(d.id) || (d.isAlcoholic && !h.person.adult)) continue;
    eligible++;
    if (reaction(judge(h, d)) === 'LOVED') loved++;
  }
  return { uniformLoved: loved / eligible, possibleLoved: Math.min(TOP, loved) / TOP };
}

function top(c: Cohort, h: History, ids: string[]) {
  const drinks = ids.slice(0, TOP).map(id => c.drinks.get(id)!);
  const verdicts = drinks.map(d => reaction(judge(h, d)));
  return {
    loved: verdicts.filter(r => r === 'LOVED').length / TOP,
    disliked: verdicts.filter(r => r === 'DISLIKED').length / TOP,
    categories: new Set(drinks.map(d => d.categoryId)).size,
  };
}

export function heldOut(h: History, s: PredictionSnapshot, arm: Arm) {
  const probes = h.visits.probes.map(d => {
    const actual = judge(h, d);
    const result = arm === 'bayes' ? { score: popularity(s.bevs[d.id]!, s), confidence: null } :
      predictScore(s, h.person.id, d.id, options(arm));
    valid(result.score, result.confidence ?? 0);
    return { actual, score: result.score, confidence: result.confidence,
      correct: bucketForScore(result.score) === reaction(actual) };
  });
  let credit = 0, pairs = 0;
  for (let i = 0; i < PROBES; i++) {
    const a = probes[i]!;
    for (let j = i + 1; j < PROBES; j++) {
      const b = probes[j]!;
      if (Math.abs(a.actual - b.actual) < 0.16) continue;
      credit += a.actual > b.actual ? pairCredit(a.score, b.score) : pairCredit(b.score, a.score);
      pairs++;
    }
  }
  return { probes, pairs, credit };
}

export function evaluate(c: Cohort, h: History, s: PredictionSnapshot, arm: Arm) {
  const ids = pageFor(c, h, s, arm, exclude(h, h.current));
  return { ...top(c, h, ids), ids, ...heldOut(h, s, arm) };
}

// Same new tastes, peer histories, eligibility and day on both paths. Only the
// feedback between the switch and the measurement is withheld from the frozen engine.
export function adaptation(c: Cohort, h: History, updatedPage: string[]) {
  if (!h.before || !h.afterFive) return [];
  const frozen = view(c, h, h.before);
  return [h.afterFive, h.current].map(state => {
    const excluded = exclude(h, state);
    const initial = pageFor(c, h, frozen, 'engine', excluded);
    const updated = state === h.current ? updatedPage : pageFor(c, h, view(c, h, state), 'engine', excluded);
    return { newRankings: state.rows.length - h.before!.rows.length,
      frozen: top(c, h, initial).loved, updated: top(c, h, updated).loved };
  });
}

// Offline comparisons only. Keep the highest-ranked returning picks, then fill
// from the same page in order. No extra scoring pass or change to stored scores.
export function limitRepeats(follow: readonly string[], seen: readonly string[], limit: 1 | 2): string[] {
  const result: string[] = [];
  let returning = 0;
  for (const id of follow) {
    if (seen.includes(id) && ++returning > limit) continue;
    result.push(id);
    if (result.length === TOP) break;
  }
  if (result.length < TOP) throw new Error('Insufficient fresh recommendations');
  return result;
}

// One shadow trial after all arms have been scored. Only this viewer sees the extra event.
export function followUp(c: Cohort, h: History, page: string[]) {
  const item = page[ranking.randomInt(ranking.createPrng(h.person.seed + '/try'), TOP)]!;
  const drinks = [...h.visits.drinks, c.drinks.get(item)!];
  const next = play(h.person, { ...h.visits, drinks }).current;
  const seen = page.slice(0, TOP);
  const follow = pageFor(c, h, view(c, h, next, seen), 'engine', exclude(h, next), '2026-01-02');
  const score = (ids: string[]) => ({
    ...top(c, h, ids), repeats: ids.slice(0, TOP).filter(id => seen.includes(id)).length,
  });
  return { disliked: next.rows.find(row => row.bevId === item)!.bucket === 'DISLIKED',
    original: score(follow), capTwo: score(limitRepeats(follow, seen, 2)), capOne: score(limitRepeats(follow, seen, 1)) };
}
