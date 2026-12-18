[Feature playbook](README.md) · [Previous](03-map-and-reminders.md) · [Next](05-catalog-and-media.md)

# Ranking, recommendations and evaluation

[Roadmap](ROADMAP.md) · [Experiment plans](12-ranking-experiments.md) · [Data and performance](08-scaling-and-reliability.md#bound-recommendation-payloads)

**Keep three questions separate.** Personal placement asks which drinks a person prefers. Prediction estimates how they might rate an untried drink. Recommendation chooses which eligible results to surface now. Changing display order in a suggestion rail must never rewrite an existing ranking.

## Trace the current baseline

| Concern | Source of truth at main `0b01fa3` | Rule for changes |
|---|---|---|
| Placement | [RankFlow](../../app/src/features/ranking/RankFlow.tsx), [placement list](../../app/src/api/placementList.ts), [state machine](../../packages/ranking/src/placement.ts) | A gut check selects a bucket. Compare against the current ordered members. Preserve tiered comparisons when supplied, undo history, the full comparison record and expected bucket size. |
| Stored score | [Constants](../../packages/ranking/src/constants.ts) and [score functions](../../packages/ranking/src/score.ts) | Loved covers 7–10, Fine 4 up to 7, Disliked 0 up to 4. The unrounded position formula is `hi − (hi − lo) × (index + 1) / (n + 1)` with index 0 best. Use the package for exact stored rounding and re-spacing. |
| Community and individual evidence | [Bayesian score](../../packages/ranking/src/bayesian.ts), [stats](../../packages/ranking/src/stats.ts), [context](../../packages/ranking/src/context.ts) | Treat sparse histories and new items conservatively. Keep viewer and category evidence separate from a community leaderboard. |
| Prediction | [Layer 1](../../packages/ranking/src/layer1.ts), [Layer 2](../../packages/ranking/src/layer2.ts), [blend](../../packages/ranking/src/blend.ts) | Layer 1 uses affinity, similar items and global evidence. Layer 2 uses other users’ evidence when available. The blend uses support and user history. Confidence describes evidence. It is not a probability someone will like a drink. |
| Serving | [Snapshot](../../packages/api/src/snapshot.ts), [API](../../packages/api/src/recs.ts), [selection](../../packages/ranking/src/recommend.ts) | Keep the viewer’s eligible set, category filter, exclusions and local-day seed. Reuse the snapshot context and batch viewer state. A partial backend must still provide a useful baseline. |
| Recording | [For you](../../app/src/features/lists/RecommendedTab.tsx) and [feedback migration](../../supabase/migrations/20261210000500_recommendation_feedback.sql) | Keep a generated list, a visible impression, a dismissal, a later save and a ranking outcome distinct. Preserve request identity and deduplication. An optional feedback failure cannot break browsing. |

**Worked example.** A sole Loved ranking has an unrounded score of 8.5. Adding a second Loved drink above it puts them at 9.0 and 8.0. Today’s shelf shows 8.0 for the original drink. Its initial post can still say 8.5. A repeat log leaves both current positions alone. A lower estimate for a different drink should not change either score.

## Pending changes and maintenance

The source below is pinned to the head of [#424](https://github.com/mbwiller/bevi/pull/424) at the snapshot. Inspect its parents individually. Main has ranking `1.10.0`. The [pending engine](https://github.com/mbwiller/bevi/pull/420) carries `1.11.0`, and [#421](https://github.com/mbwiller/bevi/pull/421) introduces contract `3.29.0`.

### Fewer comparisons on a re-rank

[#423](https://github.com/mbwiller/bevi/pull/423) uses [placement](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/ranking/src/placement.ts) for a drink that already belongs to the chosen bucket. Use the original ordering to locate the old slot before excluding the item from opponents. Probe near the former position with bounds on remaining comparisons. Preserve a route to **every** new slot, including first and last. A bucket change or absent previous item follows the normal path.

Test exact slot recovery at sizes 0, 1, 2, powers of two and uneven sizes. For each previous index and target position simulate consistent answers, verify no self-comparison, undo across steps and finish in the intended slot. Test a stale expected size from another device. Compare the distribution of questions for unchanged, adjacent and far moves. An improvement in the common case must stay inside the worst-case guard. Roll back the prompt selection separately from stored rankings.

### Stable top results plus discovery

[personal-order.ts](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/ranking/src/personal-order.ts) gives the first two picks stable priority for unchanged evidence and candidates. The early picks discourage excess brand repetition. Later choices can rotate using per-Bev seeded randomness. Discovery uses reserved positions when eligible candidates exist. The previous seven local days of actual impressions can reduce repetition. Refreshing or merely serving a list today should not reshuffle it. Inspect [constants](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/ranking/src/constants.ts) before changing weights.

Keep score prediction distinct from presentation penalties. A drink can move down because it was seen recently without its predicted taste score changing. Preserve deterministic tie handling, exclusion of tried and hidden items, fallback when a discovery pool empties, and consistent user isolation. A ranking, reset, block or eligibility change can legitimately change the list. Test deleting a low-ranked candidate, changing day, switching time zone and a one-brand catalog.

### Private reasons and optional order suggestions

Read [contract notes](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/PERSONAL-RECOMMENDATIONS.md), [typed inputs](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/src/taste.ts), [personal adjustments](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/ranking/src/personal.ts), [SQL](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/supabase/migrations/20261217000300_personal_recommendations.sql), [feedback prompt](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/recommendations/TasteFeedbackPrompt.tsx) and [order suggestion](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/recommendations/OrderSuggestion.tsx).

- Ask only if `tasteFeedbackEnabled === true` and the method exists. Use fixed answers. Clear with null. A hide needs an existing hide record and undo clears its reason. A ranking reason refers to the current ranking ID. Removing or replacing the ranking invalidates its old feedback.
- Keep evidence narrow. A sweetness or price reason may affect genuinely comparable items. Bitterness lacks a catalog scale and should stay item-specific. A catalog sweetness profile differs from a custom order percentage. Never use an optional answer to alter someone else’s private signals.
- Require consistent evidence from at least two distinct qualifying current ranking posts. Ignore private usuals, quick logs, old posts, photos, notes, locations, size, toppings and extras. A negative repeat answer can veto a combination. Apply suggestions only on request. Never overwrite an edit, imply menu availability or silently add a modification to a public post.
- If a read is missing, omit the hint. If an answer cannot be saved, preserve the ranking or hide that already succeeded. If reasons prove misleading, suppress their UI and restore the previous ordering path. Retain reader compatibility while deciding whether and how to retire stored inputs.

## Verify quality before tuning

There was **no approved real evaluation export** for this handoff. No accuracy or retention improvement is established. Use [the evaluation README](../../packages/ranking/eval/README.md) and its [fold construction](../../packages/ranking/eval/folds.ts). These commands exercise the harness with generated examples only.

```sh
npm test -w packages/ranking
npm run bundle:smoke -w packages/ranking
npm run vectors -w packages/ranking -- --check
npm run eval -w packages/ranking -- --synthetic --split temporal --seed bevi-guide --users 12 --bevs 80
npm run eval -w packages/ranking -- --lists --seed bevi-guide --users 12 --bevs 80
```

1. **Freeze a baseline.** Record both commit IDs, ranking versions, options, seeds, candidate eligibility and test cohort. Run deterministic fixtures with no history, sparse categories, no neighbors, missing graph, no candidates, tied scores, a restricted account and a very large list.
2. **Construct a fair comparison.** With owner-approved pseudonymized inputs kept outside Git, split in time. Rebuild all aggregates using training rows only and re-space affected buckets. Ensure feedback, impressions and graph edges are also as-of the split. The existing export may lack those histories. Extend the harness explicitly or omit those experiments. Do not treat its default report as a comparison of policies it never ran.
3. **Choose the right metric.** Use decisive-pair concordance for within-bucket ordering. Check bucket confusion, score MAE, neighbor coverage and held-out NDCG@10 as complementary measures. A ranking of held-out items cannot establish full-catalog retrieval quality. Report sample size and user-level uncertainty, including cold-start and sparse categories.
4. **Check the actual list.** Measure eligible coverage, duplicates, forbidden items, brand concentration, previously seen fraction, top-slot stability and score changes. Benchmark median and tail runtime, snapshot size, cache reuse and requests per refresh on the same fixture. Keep cold and warm timings separate.
5. **Check real outcomes only with permission.** Use a defined observation window for later saves and first rankings following visible impressions. Separate repeat occasions. Report exposure bias and opt-in coverage. Observational changes alone do not establish causality. Decide limits on regressions before looking at results. Reject any privacy or eligibility regression.

**Change process.** Follow [ranking rules](../../packages/ranking/CLAUDE.md). Put formula or constant changes in the pure TypeScript package, bump `RANKING_VERSION` and regenerate vectors with `npm run vectors -w packages/ranking` in the coordinated contract change. Verify SQL parity, supported snapshot versions, [vector tests](../../supabase/tests/20_vectors.test.sql), client mapping, fake parity and app rendering. The pending stack adds [property tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/ranking/test/personal.property.test.ts), [API tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/api/test/personal.test.ts) and [pgTAP 79](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/supabase/tests/79_personal_recommendations.test.sql). Keep the prior policy available for comparison. Do not deploy a score-storage change by switching only a UI constant.

## Next experiments · proposed

| Hypothesis | Try first | Reject or roll back if |
|---|---|---|
| **One useful comparison beats a long onboarding quiz** | Use the existing private starter selection and measure a shorter path for sparse categories. Preserve skip, undo and the age gate. | Completion improves while later placement quality falls or onboarding creates posts. |
| **Show why a result appeared** | Map existing reason codes to concise wording. Show what is unknown. Test with a new user and a user with no comparable history. | The copy falsely implies a friend, ingredient or precise certainty. Omit unsupported claims. |
| **Ask for a close-pair correction** | Offer an optional comparison from a user-initiated ranking review, with a full undo path. Only an explicit re-rank writes a preference. | The feature silently changes a ranking, adds unwanted posts or increases regret. |
| **Improve large-catalog speed** | Profile prediction context, candidate filtering and network costs separately. Compare exact output on frozen fixtures before caching or introducing candidate retrieval. | Only median speed improves while tail time, stale-state behavior, eligibility or held-out retrieval deteriorate. |

[Feature playbook](README.md) · [Previous](03-map-and-reminders.md) · [Next](05-catalog-and-media.md)
