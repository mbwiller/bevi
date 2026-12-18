import { CONFIDENCE_LOCK, RANKING_VERSION } from '../../src/index.ts';
import type { Drink } from './catalog.ts';
import { ARMS, PERSONAL, TOP, adaptation, cohort, evaluate, followUp, heldOut, supply, view, type Arm } from './evaluate.ts';
import { simulate, type History } from './history.ts';
import { GROUP, PROFILES, person } from './people.ts';

export const WARNING = 'Synthetic scenarios only. These results cannot establish real user accuracy.';
export const MAX_USERS = 100_000;
export const MAX_VIEWERS = 10_000;
export const DEFAULT_VIEWERS = 256;
export const DEFAULT_SEED = 'bevi-tastes-v1';

export interface RunOptions { users: number; viewers: number; seed: string }

export function validate(o: RunOptions) {
  const count = (n: number, max: number) => Number.isSafeInteger(n) && n >= GROUP && n <= max;
  if (!count(o.users, MAX_USERS)) throw new RangeError('users must be between ' + GROUP + ' and ' + MAX_USERS);
  if (!count(o.viewers, Math.min(o.users, MAX_VIEWERS))) {
    throw new RangeError('viewers must be between ' + GROUP + ' and min(users, ' + MAX_VIEWERS + ')');
  }
  if (!/^[a-zA-Z0-9._-]{1,48}$/.test(o.seed)) throw new RangeError('Use a short alphanumeric simulation seed');
}

const rate = (sum: number, n: number) => n === 0 ? null : Math.round(sum / n * 100000) / 100000;
function totals() {
  return {
    users: 0, rankings: 0, comparisons: 0, ties: 0, repeats: 0, reranks: 0, customized: 0,
    restricted: 0, placementPairs: 0, placementUsers: 0, placementSum: 0,
  };
}
function measureHistory(t: ReturnType<typeof totals>, h: History) {
  t.users++;
  t.rankings += h.current.rows.length;
  t.customized += Object.keys(h.current.orders).length;
  t.comparisons += h.comparisons;
  t.ties += h.ties;
  t.repeats += h.repeats;
  t.reranks += h.reranks;
  if (!h.person.adult) t.restricted++;
  if (h.placementPairs) {
    t.placementPairs += h.placementPairs;
    t.placementUsers++;
    t.placementSum += h.placementCorrect / h.placementPairs;
  }
}

function counters() {
  return { loved: 0, disliked: 0, categories: 0, pairUsers: 0, pairs: 0, concordance: 0,
    won: 0, lost: 0, hits: 0, bucketCorrect: 0, probes: 0,
    blockDelta: 0, blocks: 0, positive: 0, negative: 0 };
}
function trialTotals() {
  return { repeats: 0, loved: 0, disliked: 0, categories: 0 };
}
function segment() {
  return { histories: totals(), viewers: 0, arms: new Map(ARMS.map(a => [a, counters()])),
    uniformLoved: 0, possibleLoved: 0, original: trialTotals(), capTwo: trialTotals(), capOne: trialTotals() };
}
type Segment = ReturnType<typeof segment>;
type Result = ReturnType<typeof evaluate>;

function add(s: Segment, arm: Arm, r: Result, reference: Result) {
  const t = s.arms.get(arm)!;
  t.loved += r.loved;
  t.disliked += r.disliked;
  if (r.loved > 0) t.hits++;
  t.categories += r.categories;
  if (r.loved > reference.loved) t.won++;
  if (r.loved < reference.loved) t.lost++;
  t.blockDelta += Math.round((r.loved - reference.loved) * TOP);
  if (r.pairs) {
    t.concordance += r.credit / r.pairs;
    t.pairUsers++;
    t.pairs += r.pairs;
  }
  for (const probe of r.probes) {
    if (probe.correct) t.bucketCorrect++;
    t.probes++;
  }
}

function summarize(key: string, s: Segment) {
  const { placementSum, ...counts } = s.histories;
  const n = s.viewers;
  const reference = s.arms.get('engine')!;
  const nextDay = (t: ReturnType<typeof trialTotals>) => ({
    repeatShare: rate(t.repeats, n * TOP), lovedAt5: rate(t.loved, n),
    dislikedAt5: rate(t.disliked, n), categoriesAt5: rate(t.categories, n),
  });
  return {
    key, ...counts, placementAgreement: rate(placementSum, counts.placementUsers), viewers: n,
    uniformLoved: rate(s.uniformLoved, n), possibleLoved: rate(s.possibleLoved, n),
    nextDay: { original: nextDay(s.original), capTwo: nextDay(s.capTwo), capOne: nextDay(s.capOne) },
    arms: [...s.arms].map(([arm, t]) => ({
      arm, lovedAt5: rate(t.loved, n), dislikedAt5: rate(t.disliked, n), hitAt5: rate(t.hits, n),
      categoriesAt5: rate(t.categories, n), pairAgreement: rate(t.concordance, t.pairUsers), pairs: t.pairs,
      pairUsers: t.pairUsers, bucketAccuracy: rate(t.bucketCorrect, t.probes), probes: t.probes,
      deltaLovedVsEngine: rate(t.loved - reference.loved, n), won: t.won, lost: t.lost,
      cohorts: t.blocks, wonCohorts: t.positive, lostCohorts: t.negative,
    })),
  };
}

/** Only summaries cross cohort boundaries. A viewer never sees their own held-out responses. */
export function run(catalog: readonly Drink[], opts: RunOptions, checkpoint?: (people: number) => void) {
  validate(opts);
  const segments = new Map<string, Segment>();
  const bins = ['locked', 'middle', 'high'].map(band => ({ band, probes: 0, correct: 0, sum: 0 }));
  const shifts = [5, 15].map(newRankings => ({ newRankings, users: 0, frozen: 0, updated: 0 }));
  const learning = [3, 5, 10].map(rankings => ({ rankings, users: 0, sum: 0, pairs: 0 }));
  let dislikedTrials = 0, extraPeers = 0;
  function get(key: string) {
    if (!segments.has(key)) segments.set(key, segment());
    return segments.get(key)!;
  }
  for (const name of ['all', ...PROFILES, 'n=3', 'n=5', 'n=10', 'n=25', 'n=100']) get(name);
  for (let start = 0; start < opts.users; start += GROUP) {
    const active = Math.min(GROUP, opts.users - start);
    const size = start < opts.viewers ? GROUP : active;
    extraPeers += size - active;
    const group = Array.from({ length: size }, (_, j) => simulate(person(opts.seed, start + j), catalog));
    const c = start < opts.viewers ? cohort(catalog, group) : undefined;
    for (let j = 0; j < active; j++) {
      const h = group[j]!;
      const slices = [get('all'), get(h.person.initial.profile), get('n=' + h.person.count)];
      for (const s of slices) measureHistory(s.histories, h);
      if (!c || start + j >= opts.viewers) continue;
      const snapshot = view(c, h, h.current);
      const main = evaluate(c, h, snapshot, 'engine');
      if (h.early.length && main.pairs) {
        // Paired cold-start check. The same person, comparison pairs and peers
        // are held fixed as a prefix grows from 3 to 5 to 10 observations.
        const points = [...h.early.map(state => heldOut(h, view(c, h, state), 'engine')), main];
        points.forEach((r, i) => {
          const point = learning[i]!;
          point.users++;
          point.sum += r.credit / r.pairs;
          point.pairs += r.pairs;
        });
      }
      for (const s of slices) s.viewers++;
      for (const arm of ARMS) {
        const r = arm === 'engine' ? main : evaluate(c, h, snapshot, arm);
        for (const s of slices) add(s, arm, r, main);
      }
      for (const r of main.probes) {
        const confidence = r.confidence!;
        const bin = bins[confidence < CONFIDENCE_LOCK ? 0 : confidence < 0.7 ? 1 : 2]!;
        bin.probes++;
        bin.sum += confidence;
        if (r.correct) bin.correct++;
      }
      for (const step of adaptation(c, h, main.ids)) {
        const shift = shifts.find(x => x.newRankings === step.newRankings)!;
        shift.users++;
        shift.updated += step.updated;
        shift.frozen += step.frozen;
      }
      const trial = followUp(c, h, main.ids);
      const pool = supply(c, h);
      if (trial.disliked) dislikedTrials++;
      for (const s of slices) {
        s.uniformLoved += pool.uniformLoved;
        s.possibleLoved += pool.possibleLoved;
        for (const mode of ['original', 'capTwo', 'capOne'] as const) {
          s[mode].repeats += trial[mode].repeats;
          s[mode].loved += trial[mode].loved;
          s[mode].disliked += trial[mode].disliked;
          s[mode].categories += trial[mode].categories;
        }
      }
    }
    // Count the direction of the paired difference in independent, complete
    // cohorts. The raters inside each cohort share a background population.
    if (start + GROUP <= opts.viewers) {
      for (const s of segments.values()) for (const t of s.arms.values()) {
        t.blocks++;
        if (t.blockDelta > 0) t.positive++;
        if (t.blockDelta < 0) t.negative++;
        t.blockDelta = 0;
      }
    }
    checkpoint?.(start + active);
  }

  return {
    synthetic: true, warning: WARNING, schema: 1, version: RANKING_VERSION,
    ordering: PERSONAL ? 'personal' : 'classic', catalog: catalog.length, ...opts, groupSize: GROUP, extraPeers,
    segments: [...segments].map(([key, s]) => summarize(key, s)),
    coldStart: learning.map(({ rankings, users, sum, pairs }) => ({
      rankings, users, pairs, pairAgreement: rate(sum, users),
    })),
    confidence: bins.map(b => ({
      band: b.band, probes: b.probes, meanConfidence: rate(b.sum, b.probes), bucketAccuracy: rate(b.correct, b.probes),
    })),
    adaptation: shifts.map(s => ({
      newRankings: s.newRankings, users: s.users, frozenLovedAt5: rate(s.frozen, s.users),
      updatedLovedAt5: rate(s.updated, s.users), delta: rate(s.updated - s.frozen, s.users),
    })),
    trials: { users: opts.viewers, disliked: dislikedTrials },
  };
}
export type Report = ReturnType<typeof run>;
