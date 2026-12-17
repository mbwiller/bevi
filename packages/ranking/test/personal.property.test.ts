import { expect, it } from 'vitest';
import fc from 'fast-check';
import { answer, currentPrompt, maxComparisons, placementResult, recommend, startPlacement, undo } from '../src/index.ts';
import { syntheticSnapshot } from './snapshot-fixture.ts';

function move(n: number, old: number, target: number): number {
  const ids = Array.from({ length: n }, (_, i) => old === i ? 'x' : String(i < old ? i : i - 1));
  let state = startPlacement({ bucket: 'FINE', bevId: 'x', orderedBevIds: ids, nearPrevious: true });
  const bound = maxComparisons(n - 1) + 1;
  while (state.status === 'COMPARING') {
    const prompt = currentPrompt(state)!;
    const pivot = Number(prompt.comparedBevId);
    if (prompt.step > prompt.maxSteps || prompt.maxSteps > bound || pivot < state.lo || pivot >= state.hi) throw Error('invalid pivot');
    const next = answer(state, target <= pivot ? 'NEW_BETTER' : 'EXISTING_BETTER');
    const back = undo(next);
    if (currentPrompt(back)?.comparedBevId !== prompt.comparedBevId) throw Error('undo changed pivot');
    state = next;
  }
  const result = placementResult(state);
  if (result.insertIndex !== target || result.expectedBucketSize !== n - 1) throw Error('wrong placement');
  return result.comparisons.length;
}

it('places all 10,000 moves in a bucket of 100, including both endpoints, within eight questions', () => {
  let unchanged = 0;
  let longest = 0;
  for (let old = 0; old < 100; old++) for (let target = 0; target < 100; target++) {
    const steps = move(100, old, target);
    if (old === target) unchanged += steps;
    longest = Math.max(longest, steps);
  }
  expect(unchanged / 100).toBe(1.98);
  expect(longest).toBe(8);
});

it('reaches any slot within one question of the binary worst-case budget', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 2000 }), fc.nat(), fc.nat(), (n, a, b) => {
    move(n, a % n, b % n);
  }), { numRuns: 500 });
});

it('keeps a prefix unchanged when an item below it is hidden, and preserves all eligibility rules', () => {
  fc.assert(fc.property(fc.string(), fc.integer({ min: 1, max: 40 }), (seed, n) => {
    const s = syntheticSnapshot(seed);
    const uid = 'user-00';
    s.viewer = { id: uid, picks: ['coffee'] };
    const opts = { seed, n, ordering: 'personal' as const };
    const items = recommend(s, uid, opts);
    const ids = items.map((x) => x.bevId);
    const tried = new Set(s.rankings.filter((x) => x.userId === uid).map((x) => x.bevId));
    expect(new Set(ids).size).toBe(items.length);
    expect(ids.every((id) => !s.bevs[id]!.isAlcoholic && !tried.has(id))).toBe(true);
    const index = Math.floor(ids.length / 2);
    if (ids[index]) {
      const after = recommend(s, uid, { ...opts, excludeBevIds: [ids[index]!] });
      expect(after.slice(0, index)).toEqual(items.slice(0, index));
      expect(after.some((x) => x.bevId === ids[index])).toBe(false);
    }
    expect(recommend(s, uid, { ...opts, seed: seed + 'tomorrow' }).slice(0, 2)).toEqual(items.slice(0, 2));
  }));
});
