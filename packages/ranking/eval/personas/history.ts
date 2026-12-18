import {
  BUCKET_ORDER, answer, createPrng, currentPrompt, insertIntoBucket, isDone,
  placementResult, placementTiers, randomInt, respaceBucket, startPlacement, type Bucket,
} from '../../src/index.ts';
import type { EvalRanking } from '../dataset.ts';
import type { Drink } from './catalog.ts';
import { exposure, reaction, usual, utility, type Exposure, type Order, type Person } from './people.ts';

type Reason = 'too_sweet' | 'too_expensive' | 'just_this';
type Choice = { drink: Drink; value: number; bucket: Bucket; order?: Order; reason?: Reason };

export interface State {
  rows: EvalRanking[];
  orders: Record<string, { order: Order; again: boolean }>;
  reasons: Record<string, Reason>;
}
export interface History {
  person: Person;
  visits: Exposure;
  current: State;
  early: State[];
  before?: State;
  afterFive?: State;
  comparisons: number;
  ties: number;
  repeats: number;
  reranks: number;
  placementPairs: number;
  placementCorrect: number;
}

function observe(p: Person, d: Drink, k: number, event: string): Choice {
  const t = k >= 10 && p.changed ? p.changed : p.initial;
  const rand = createPrng(p.seed + '/experience/' + event);
  const order = d.customizable && rand() < 0.8 ? usual(t) : undefined;
  const value = utility(p, t, d, order);
  // Noisy individual experience, independent of how many questions the search asks.
  const bucket = reaction(value + (rand() - 0.5) * 0.85);
  const reason = bucket !== 'DISLIKED' || rand() > 0.6 ? undefined :
    d.taste.sweetness > t.sweetness + 1 ? 'too_sweet' : d.priceTier > t.price ? 'too_expensive' : 'just_this';
  return { drink: d, value, bucket, order, reason };
}

/** Replay a synthetic history up to a prefix. A later choice cannot affect an earlier state. */
export function play(p: Person, visits: Exposure): History {
  const lists: Record<Bucket, string[]> = { LOVED: [], FINE: [], DISLIKED: [] };
  const choices = new Map<string, Choice>();
  let comparisons = 0, ties = 0, repeats = 0, reranks = 0;

  function place(choice: Choice, event: string) {
    const { drink, bucket, value } = choice;
    const old = choices.get(drink.id);
    if (old) {
      reranks++;
      if (old.bucket !== bucket) lists[old.bucket] = lists[old.bucket].filter(id => id !== drink.id);
    }
    const list = lists[bucket];
    const input = {
      bevId: drink.id, bucket, orderedBevIds: list, nearPrevious: old?.bucket === bucket,
      tiers: placementTiers(drink, list.map(id => choices.get(id)!.drink)),
    };
    let state = startPlacement(input);
    while (!isDone(state)) {
      const other = currentPrompt(state)!.comparedBevId;
      const gap = value - choices.get(other)!.value;
      const rand = createPrng(p.seed + '/answer/' + event + '/' + other);
      const tie = Math.abs(gap) < 0.16 && rand() < 0.7;
      const better = (gap > 0) !== (rand() < p.noise);
      state = answer(state, tie ? 'TIE' : better ? 'NEW_BETTER' : 'EXISTING_BETTER');
      if (tie) ties++;
      comparisons++;
    }
    lists[bucket] = insertIntoBucket(state.list, drink.id, placementResult(state).insertIndex);
    choices.set(drink.id, choice);
  }

  function snapshot(): State {
    const result: State = { rows: [], orders: {}, reasons: {} };
    for (const bucket of BUCKET_ORDER) {
      for (const r of respaceBucket(lists[bucket], bucket)) {
        result.rows.push({ ...r, userId: p.id, bucket, rankedAt: 'simulation' });
        const c = choices.get(r.bevId)!;
        if (c.order) result.orders[r.bevId] = { order: c.order, again: c.bucket === 'LOVED' };
        if (c.reason) result.reasons[r.bevId] = c.reason;
      }
    }
    return result;
  }

  const early: State[] = [];
  let before: State | undefined;
  let afterFive: State | undefined;
  visits.drinks.forEach((d, k) => {
    const rand = createPrng(p.seed + '/revisit/' + k);
    if (k >= 3 && k < p.count && rand() < 0.23) {
      const previous = visits.drinks[randomInt(rand, k)]!;
      // A repeat log leaves the unique ranking untouched. Only a re-rank replaces it.
      if (rand() < 0.7) repeats++;
      else place(observe(p, previous, k, 'repeat-' + k), 'repeat-' + k);
    }
    place(observe(p, d, k, String(k)), String(k));
    if (p.count === 10 && (k === 2 || k === 4)) early.push(snapshot());
    if (p.changed && k === 9) before = snapshot();
    if (p.changed && k === 14) afterFive = snapshot();
  });

  // Compare the final within-bucket order against the latent preferences at each tasting.
  // A person can disagree with an earlier answer. Abstain on near-equal pairs.
  let placementPairs = 0, placementCorrect = 0;
  for (const list of Object.values(lists)) {
    for (let i = 0; i < list.length; i++) {
      const a = choices.get(list[i]!)!.value;
      for (let j = i + 1; j < list.length; j++) {
        const gap = a - choices.get(list[j]!)!.value;
        if (Math.abs(gap) < 0.16) continue;
        placementPairs++;
        if (gap > 0) placementCorrect++;
      }
    }
  }
  return {
    person: p, visits, current: snapshot(), early, before, afterFive, comparisons, ties, repeats, reranks,
    placementPairs, placementCorrect,
  };
}

export function simulate(p: Person, catalog: readonly Drink[]): History {
  return play(p, exposure(p, catalog));
}
