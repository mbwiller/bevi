# Recommendation feature cache

The ranking engine keeps derived data in its existing `WeakMap` keyed by the **immutable PredictionSnapshot object**. A refreshed snapshot gets fresh caches; dropping the snapshot lets the caches be collected. Never mutate a snapshot after its first prediction. API snapshot invalidation already creates a new object after feedback, catalog changes, session changes, or refresh; category-pick invalidation is included in DELIVERABLE-46.

Layer 1 now prepares a drink's normalised brand and token set once, accumulates a user's category evidence once, and computes each drink's global normalised score once. Features are lazy, and stored-edge mode does not prepare content features. Sums keep their original iteration order, including duplicate-ranking handling and missing catalog entries. Returned predictions remain fresh objects. There is no cache of every drink pair or every user's candidate scores.

Additional storage is linear in the prepared catalog/token count plus the categories of users actually predicted for. Existing ranking/context and neighbour caches are unchanged. This reduces repeated string normalisation, Set allocation, category accumulation, and global-score summation; it does not reduce snapshot download size or change Layer 2's per-candidate neighbour selection.

## Correctness

`test/feature-cache.test.ts` checks 7,200 exact prediction results (cold and warm, multiple users, content/edges and cosine/Pearson/stored modes), 108 complete lists with an uncached predictor, new snapshot invalidation, and mutation isolation. The reference Layer 1 loops in `test/layer1-1.9.0.ts` are from `3fc7ffa`. The cache-only revision `a9698e5` kept all vectors unchanged and ranking version **1.9.0**. Later recommendation-policy changes separately bump to 1.10.0; these cache parity checks still apply to its unchanged scorer.

## Synthetic benchmark

Node 24.22.3 on the development machine; baseline is the actual pure ranking source exported from `3fc7ffa`, including the category-pick prior. These are median milliseconds for a full 20-item recommendation call. Five cold snapshots and nine warm samples alternate engine order. Input construction/cloning, garbage collection, network, database, and rendering are outside timing. Every cold result and a separate warm-up result are compared exactly to baseline.

| Drinks | Users | Rankings/user | Cold before → after | Warm before → after | Warm speedup |
|---:|---:|---:|---:|---:|---:|
| 381 | 20 | 20 | 2.73 → 2.13 ms | 2.08 → 0.80 ms | 2.60× |
| 381 | 200 | 30 | 4.59 → 2.94 ms | 2.98 → 1.16 ms | 2.58× |
| 2,000 | 1,000 | 50 | 37.05 → 21.97 ms | 26.07 → 10.82 ms | 2.41× |
| 10,000 | 1,000 | 50 | 143.85 → 74.71 ms | 130.45 → 51.25 ms | 2.55× |

No user evaluation export is available. These timings demonstrate compute savings on synthetic inputs, not measured mobile latency or improved recommendation quality. No learned model or confidence calibration is introduced.

Reproduce from the cache-only revision `a9698e5` (baseline and current must have the same ranking version and policy):

```sh
mkdir -p /tmp/bevi-cache-baseline
git archive 3fc7ffa packages/ranking/src | tar -x -C /tmp/bevi-cache-baseline
node --expose-gc packages/ranking/scripts/benchmark-cache.ts /tmp/bevi-cache-baseline/packages/ranking/src/index.ts
npm test -w packages/ranking
npm run vectors -w packages/ranking -- --check
npm run bundle:smoke -w packages/ranking
```
