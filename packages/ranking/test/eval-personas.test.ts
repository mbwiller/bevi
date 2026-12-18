import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bucketForScore, RECOMMEND_N, storedScore } from '../src/index.ts';
import { loadCatalog } from '../eval/personas/catalog.ts';
import { PERSONAL, checkPage, cohort, evaluate, exclude, followUp, limitRepeats, supply, view } from '../eval/personas/evaluate.ts';
import { format } from '../eval/personas/format.ts';
import { play, simulate } from '../eval/personas/history.ts';
import { GROUP, PROBES, PROFILES, exposure, person, reaction, utility } from '../eval/personas/people.ts';
import { DEFAULT_SEED, MAX_USERS, MAX_VIEWERS, run, validate, type Report } from '../eval/personas/run.ts';

const catalog = await loadCatalog();
const people = Array.from({ length: GROUP }, (_, i) => person(DEFAULT_SEED, i));
const group = people.map(p => simulate(p, catalog));
const background = cohort(catalog, group);
const drink = (slug: string) => catalog.find(d => d.slug === slug)!;
const config = { seed: DEFAULT_SEED, users: GROUP, viewers: GROUP };

describe('synthetic tastes and placement', () => {
  it('uses the catalog and distinguishes style from perceived sweetness', () => {
    const diet = drink('diet-coke'), regular = drink('coca-cola-classic');
    expect(diet.taste.sweetness).toBe(regular.taste.sweetness);
    const p = people[0]!;
    expect(p.initial.profile).toBe('diet-cola');
    expect(utility(p, p.initial, diet)).toBeGreaterThan(utility(p, p.initial, regular));
    expect(new Set(catalog.map(d => d.id)).size).toEqual(catalog.length);
    expect(catalog.some(d => d.isAlcoholic)).toBe(true);
    expect(catalog.every(d => d.taste && d.name)).toBe(true);
  });

  it('covers every profile and history depth, noisy answers, custom orders, repeats and re-ranks', () => {
    for (const profile of PROFILES) {
      const matching = people.filter(p => p.initial.profile === profile);
      expect(new Set(matching.map(p => p.count))).toEqual(new Set([3, 5, 10, 25, 100]));
      expect(new Set(matching.map(p => p.initial.generous)).size).toBeGreaterThan(1);
    }
    for (const key of ['ties', 'reranks', 'repeats'] as const) expect(group.some(h => h[key] > 0)).toBe(true);
    expect(group.some(h => Object.keys(h.current.orders).length > 0)).toBe(true);
    expect(group.some(h => h.visits.picks.length === 0)).toBe(true);
    expect(group.some(h => h.person.changed)).toBe(true);
  });

  it('keeps held-out drinks, hidden IDs and ineligible drinks out of the history', () => {
    for (const h of group) {
      const { drinks, probes, hidden } = h.visits;
      const exposed = [...drinks, ...probes, hidden];
      expect(new Set(exposed.map(d => d.id)).size).toBe(h.person.count + PROBES + 1);
      if (!h.person.adult) expect(exposed.some(d => d.isAlcoholic)).toBe(false);
      const rows = h.current.rows;
      expect(rows.length).toBe(h.person.count);
      expect(new Set(rows.map(r => r.bevId))).toEqual(new Set(drinks.map(d => d.id)));
      const sizes = new Map<string, number>();
      for (const r of rows) sizes.set(r.bucket, (sizes.get(r.bucket) ?? 0) + 1);
      expect(rows.every(r => bucketForScore(r.score) === r.bucket &&
        storedScore(r.position, sizes.get(r.bucket)!, r.bucket) === r.score)).toBe(true);
    }
  });

  it('replays the same seed exactly and varies tastes and exposures across seeds', () => {
    const first = group[0]!;
    expect(simulate(person(DEFAULT_SEED, 0), catalog)).toEqual(first);
    const other = person('different', 0);
    expect(other.initial).not.toEqual(first.person.initial);
    expect(exposure(other, catalog).drinks).not.toEqual(first.visits.drinks);
    expect(['DISLIKED', 'FINE', 'LOVED']).toEqual([-3, 0, 3].map(reaction));
  });
});

describe('separation of observations and labels', () => {
  it('rebuilds every earlier aggregate without future scores or private order feedback', () => {
    const h = group.find(entry => entry.before)!;
    const subject = play(h.person, { ...h.visits, drinks: h.visits.drinks.slice(0, 10) });
    expect(h.before).toEqual(subject.current);
    const early = view(background, h, h.before!);
    const alternative = group.map(other => other === h ? subject : other);
    const clean = view(cohort(catalog, alternative), subject, subject.current);
    expect(early.global).toEqual(clean.global);
    expect(early.bevs).toEqual(clean.bevs);
    expect(early.viewer).toEqual(clean.viewer);
    expect(early.users).toEqual(clean.users);
    expect(early.rankings).toEqual(clean.rankings);
    expect(early).not.toHaveProperty('userNeighbours');
    expect(early.viewer).toEqual({
      id: h.person.id, picks: h.visits.picks,
      ...(PERSONAL ? { taste: { orders: h.before!.orders, reasons: h.before!.reasons, seen: {} } } : {}),
    });
  });

  it('changing an unseen preference changes judgments without changing the engine input', () => {
    const h = group[0]!;
    const changed = { ...h, person: { ...h.person, changed: { ...h.person.initial, generous: -10 } } };
    const original = view(background, h, h.current);
    const other = view(background, changed, changed.current);
    expect(other).toEqual(original);
    const a = evaluate(background, h, original, 'engine');
    const b = evaluate(background, changed, other, 'engine');
    expect(b.ids).toEqual(a.ids);
    expect(b.probes.map(p => p.score)).toEqual(a.probes.map(p => p.score));
    expect(b.disliked).toBe(1);
    expect(b.disliked).toBeGreaterThan(a.disliked);
  });

  it('rejects duplicates, ranked, hidden, unknown and age-ineligible results', () => {
    const h = group.find(entry => !entry.person.adult)!;
    const page = evaluate(background, h, view(background, h, h.current), 'engine').ids;
    expect(page).toHaveLength(RECOMMEND_N);
    const excluded = exclude(h, h.current);
    for (const id of [h.visits.hidden.id, h.visits.drinks[0]!.id, catalog.find(d => d.isAlcoholic)!.id, 'unknown', page[1]!]) {
      expect(() => checkPage(h, [id, ...page.slice(1)], excluded, background)).toThrow();
    }
    expect(() => checkPage(h, [], excluded, background)).toThrow();
  });

  it('keeps a recommendation trial out of the shared peer snapshot and the original result', () => {
    const h = group[1]!, snap = view(background, h, h.current);
    const previous = evaluate(background, h, snap, 'engine');
    const count = background.world.rankings.length;
    const trial = followUp(background, h, previous.ids);
    expect(trial.original.repeats).toBeLessThan(5);
    expect(trial.capOne.repeats).toBeLessThanOrEqual(1);
    expect(trial.capTwo.repeats).toBeLessThanOrEqual(2);
    expect(background.world.rankings).toHaveLength(count);
    expect(evaluate(background, h, snap, 'engine')).toEqual(previous);
  });

  it('compares a repeat limit on the same page while retaining the strongest returning drink', () => {
    const page = ['c', 'new', 'b', 'f', 'a', 'g', 'h', 'i'];
    expect(limitRepeats(page, ['a', 'b', 'c'], 1)).toEqual(['c', 'new', 'f', 'g', 'h']);
    expect(limitRepeats(page, ['a', 'b', 'c'], 2)).toEqual(['c', 'new', 'b', 'f', 'g']);
    expect(limitRepeats(page, ['b'], 1)).toEqual(page.slice(0, 5));
    expect(() => limitRepeats(page.slice(0, 5), ['a', 'b', 'c'], 1)).toThrow(/fresh/);
  });

  it('calculates a uniform baseline and an attainable maximum using only eligible, unseen drinks', () => {
    const h = group.find(entry => !entry.person.adult && !entry.person.changed)!;
    const tried = new Set(h.visits.drinks);
    const pool = catalog.filter(d => !d.isAlcoholic && !tried.has(d) && d !== h.visits.hidden);
    const loved = pool.filter(d => reaction(utility(h.person, h.person.initial, d)) === 'LOVED');
    expect(supply(background, h)).toEqual({
      uniformLoved: loved.length / pool.length, possibleLoved: Math.min(5, loved.length) / 5,
    });
    const changed = { ...h, person: { ...h.person, changed: { ...h.person.initial, generous: -10 } } };
    expect(supply(background, changed)).toEqual({ uniformLoved: 0, possibleLoved: 0 });
  });
});

// Fixed, aggregate-only reference. Report shifts for review, never gate on a
// synthetic preference. See eval/PERSONAS.md before replacing the reference.
const inputDigest = '7b2f12f8c42131cf59ac1d0df5d4d174cabb7376276a7c1b31cec8f1b6872f0a';
const original: Record<string, number[]> = {
  all: [0.52813, 0.15781, 0.61891, 0.87994],
  'diet-cola': [0.6875, 0.075, 0.7133, 0.86756],
  'black-coffee': [0.2375, 0.3375, 0.64398, 0.9347],
  'sweet-cafe': [0.625, 0.1875, 0.58375, 0.90692],
  energy: [0.6375, 0.1875, 0.64799, 0.90567],
  unsweetened: [0.6, 0.1875, 0.64702, 0.92104],
  explorer: [0.45, 0.125, 0.60143, 0.78191],
  loyalist: [0.425, 0.1375, 0.55007, 0.94135],
  social: [0.5625, 0.025, 0.56371, 0.77235],
  'n=3': [0.49375, 0.20625, 0.57104, 0.90909],
  'n=5': [0.50625, 0.125, 0.60111, 0.86094],
  'n=10': [0.575, 0.175, 0.62923, 0.87913],
  'n=25': [0.5625, 0.125, 0.63477, 0.86328],
  'n=100': [0.5125, 0.125, 0.71372, 0.89612],
};

function comparison(r: Report) {
  const hash = createHash('sha256').update(JSON.stringify(catalog));
  for (let i = 0; i < r.users; i++) {
    const p = person(r.seed, i);
    const { drinks, hidden, picks, probes } = exposure(p, catalog);
    hash.update(JSON.stringify([p, picks, hidden.id, [...drinks, ...probes].map(d =>
      [d.id, utility(p, p.initial, d).toFixed(5)])]));
  }
  const digest = hash.digest('hex');
  if (digest !== inputDigest) return 'Synthetic inputs changed. Skipping reference deltas. Digest ' + digest;
  const lines = ['Synthetic differences vs 1.10.0 in percentage points. Lower Disliked is better.',
    'Group           Loved@5  Disliked@5   Pairs  Placement'];
  for (const s of r.segments) {
    const base = original[s.key];
    if (!base) continue;
    const a = s.arms[0]!;
    const metrics = [a.lovedAt5, a.dislikedAt5, a.pairAgreement, s.placementAgreement];
    lines.push(s.key.padEnd(14) + metrics.map((n, i) => n === null ? '       —' :
      ((n > base[i]! ? '+' : '') + (100 * (n - base[i]!)).toFixed(2)).padStart(9)).join(' '));
  }
  return lines.join('\n');
}

describe('bounded runs and aggregate reports', () => {
  it('refuses unsafe sizes and malformed seeds before doing any work', () => {
    for (const bad of [
      { users: MAX_USERS + 1 }, { users: 0 }, { users: Infinity }, { users: 91.7 },
      { viewers: 1 }, { viewers: GROUP + 1 }, { viewers: NaN },
      { viewers: MAX_VIEWERS + 1, users: MAX_USERS }, { seed: 'bad\ninput' }, { seed: 'x'.repeat(49) },
    ]) expect(() => run([], { ...config, ...bad })).toThrow(RangeError);
    expect(() => validate({ ...config, users: MAX_USERS, viewers: MAX_VIEWERS })).not.toThrow();
    expect(() => exposure(people[0]!, catalog.slice(0, 1))).toThrow(/eligible/);
  });

  it('counts only actual users, and only fully evaluated viewers in recommendation metrics', () => {
    const trace: number[] = [];
    const r = run(catalog, { ...config, users: GROUP + 3, viewers: GROUP + 1 }, n => trace.push(n));
    expect(trace).toEqual([GROUP, GROUP + 3]);
    expect(r.extraPeers).toBe(GROUP - 3);
    const all = r.segments[0]!;
    expect(all.users).toBe(GROUP + 3);
    expect(all.viewers).toBe(GROUP + 1);
    expect(all.arms.every(a => a.cohorts === 1 && a.probes === PROBES * all.viewers)).toBe(true);
    expect(r.confidence.reduce((n, bin) => n + bin.probes, 0)).toBe(PROBES * all.viewers);
    expect(r.trials.users).toBe(all.viewers);
    const encoded = JSON.stringify(r);
    expect(encoded.length).toBeLessThan(32_768);
    expect(encoded).not.toMatch(/sim-\d+|bevId|userId|order"|rankedAt|\.csv/);
    expect(encoded).not.toContain(catalog[0]!.id);
    expect(format(r)).toContain('Synthetic');
  });

  it('checks paired metrics and reports the fixed scenario on each ranking PR', () => {
    const r = run(catalog, { ...config, users: 128, viewers: 128 });
    const all = r.segments[0]!;
    expect(r.synthetic).toBe(true);
    expect(all.rankings).toBeGreaterThan(all.users);
    expect(r.coldStart.map(s => s.rankings)).toEqual([3, 5, 10]);
    expect(new Set(r.coldStart.map(s => s.pairs)).size).toBe(1);
    expect(r.coldStart.every(p => p.users === 32 && p.pairs > 0)).toBe(true);
    expect(r.adaptation.map(s => s.newRankings)).toEqual([5, 15]);
    expect(r.adaptation.every(s => s.users === 8 && s.delta !== null)).toBe(true);
    expect(r.segments.filter(s => s.key.startsWith('n=')).reduce((n, s) => n + s.users, 0)).toBe(128);
    for (const s of r.segments) {
      const main = s.arms[0]!;
      expect(s.nextDay.capOne.repeatShare).toBeLessThanOrEqual(0.2);
      expect(s.nextDay.capTwo.repeatShare).toBeLessThanOrEqual(0.4);
      expect(s.nextDay.capOne.repeatShare).toBeLessThanOrEqual(s.nextDay.capTwo.repeatShare!);
      expect(s.nextDay.capTwo.repeatShare).toBeLessThanOrEqual(s.nextDay.original.repeatShare!);
      expect(s.uniformLoved).toBeLessThanOrEqual(s.possibleLoved!);
      expect(main.deltaLovedVsEngine).toBe(0);
      expect(main.won + main.lost + main.wonCohorts + main.lostCohorts).toBe(0);
      for (const a of s.arms) {
        expect(a.lovedAt5).toBeLessThanOrEqual(s.possibleLoved!);
        expect(a.won + a.lost).toBeLessThanOrEqual(s.viewers);
        expect(a.wonCohorts + a.lostCohorts).toBeLessThanOrEqual(a.cohorts);
        expect(a.pairs).toBe(main.pairs);
        expect(a.lovedAt5! + a.dislikedAt5!).toBeLessThanOrEqual(1.00001);
        expect(a.deltaLovedVsEngine).toBeCloseTo(a.lovedAt5! - main.lovedAt5!, 4);
        for (const value of [a.lovedAt5, a.dislikedAt5, a.pairAgreement, a.bucketAccuracy, a.hitAt5]) {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(1);
        }
      }
    }
    const report = comparison(r);
    // Vitest can suppress stdout from passing tests. Put the small, fixed-seed
    // comparison in the existing Actions job summary. Never upload event data.
    const summary = process.env.GITHUB_STEP_SUMMARY;
    if (process.env.GITHUB_ACTIONS === 'true' && summary) {
      const text = '## Synthetic taste checks\n\n~~~text\n' + format(r) + '\n\n' + report + '\n~~~\n';
      appendFileSync(summary, text, 'utf8');
    }
  }, 20_000);
});
