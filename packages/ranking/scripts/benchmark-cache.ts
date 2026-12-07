// node --expose-gc packages/ranking/scripts/benchmark-cache.ts /path/to/baseline/src/index.ts
// Export the baseline's pure src/ with git archive; no dependency install is needed.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as current from '../src/index.ts';
import { cacheBenchmarkFixture } from './cache-benchmark-fixture.ts';

if (!process.argv[2] || !global.gc) throw new Error('Run with --expose-gc and a baseline src/index.ts path');
const baseline = await import(pathToFileURL(resolve(process.argv[2])).href) as typeof current;
assert.equal(baseline.RANKING_VERSION, current.RANKING_VERSION, 'Benchmark the same policy/formula version');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const call = (engine: typeof current, s: current.PredictionSnapshot, seed: string) => engine.recommend(s, 'user-0', { n: 20, seed });
console.log(JSON.stringify({ node: process.version, rankingVersion: current.RANKING_VERSION, synthetic: true,
  method: '5 fresh snapshots and 9 warm samples; alternate engine order; median ms per full 20-item recommendation. Snapshot construction/cloning, GC, network, database and UI excluded.' }));

for (const [bevs, users, history, batch] of [[381, 20, 20, 20], [381, 200, 30, 10], [2000, 1000, 50, 3], [10000, 1000, 50, 1]]) {
  const input = cacheBenchmarkFixture(bevs!, users!, history!);
  const engines = { baseline, current };
  const cold = { baseline: [] as number[], current: [] as number[] };
  const warm = { baseline: [] as number[], current: [] as number[] };
  const expected = call(baseline, structuredClone(input), 'parity');
  assert.deepEqual(call(current, structuredClone(input), 'parity'), expected);
  for (let rep = 0; rep < 5; rep++) {
    for (const name of (rep % 2 ? ['current', 'baseline'] : ['baseline', 'current']) as Array<keyof typeof engines>) {
      const snapshot = structuredClone(input);
      global.gc();
      const start = performance.now();
      const result = call(engines[name], snapshot, 'parity');
      cold[name].push(performance.now() - start);
      assert.deepEqual(result, expected);
    }
  }
  const snapshots = { baseline: structuredClone(input), current: structuredClone(input) };
  for (const name of ['baseline', 'current'] as const) for (let i = 0; i < 2; i++) call(engines[name], snapshots[name], 'prime');
  global.gc();
  for (let rep = 0; rep < 9; rep++) {
    for (const name of (rep % 2 ? ['current', 'baseline'] : ['baseline', 'current']) as Array<keyof typeof engines>) {
      const start = performance.now();
      for (let i = 0; i < batch!; i++) call(engines[name], snapshots[name], `warm:${rep}:${i}`);
      warm[name].push((performance.now() - start) / batch!);
    }
  }
  console.log(JSON.stringify({ bevs, users, history, rankings: input.rankings.length, parity: true,
    coldMs: { baseline: median(cold.baseline), current: median(cold.current) },
    warmMs: { baseline: median(warm.baseline), current: median(warm.current) },
    coldSpeedup: median(cold.baseline) / median(cold.current), warmSpeedup: median(warm.baseline) / median(warm.current) }));
}
