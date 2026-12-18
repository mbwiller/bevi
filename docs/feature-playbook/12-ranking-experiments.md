[Playbook](README.md) · [Roadmap](ROADMAP.md) · [Previous](11-catalog-and-creators.md) · [Next](13-operations-and-expansion.md)

# Next ranking and recommendation experiments

The [existing engine](04-ranking-and-recommendations.md) already supports comparisons, content similarity, collaborative filtering, exploration and feedback. Start by reproducing the problem the person has. A slow result, a bad prediction and an unwanted recommendation can have three different causes. The following experiments are proposals. There was no real evaluation export for the review.

## Choose the change that matches the complaint

| What someone says | Check first | Keep fixed during the experiment |
|---|---|---|
| “Why ask me that again?” | [Placement and correction](#fewer-questions-and-better-corrections) | Bucket, stored score function and reachable slots |
| “My score changed when I added a new favorite.” | [Personal score example](04-ranking-and-recommendations.md#trace-the-current-baseline) | Visible post history and stored personal order |
| “I can’t get started.” | [Starter choices](#a-shorter-first-session) | Age gate, private onboarding and ability to skip |
| “You keep showing me the same thing.” | [Exposure and diversity](#variety-without-random-churn) | Eligibility, hidden items and the prediction itself |
| “I like this drink with less ice.” | [Order feedback](#explain-and-control-preferences) | Catalog identity and public score |
| “My friends and I disagree.” | [Evidence and graph experiments](#test-one-new-signal-at-a-time) | A follow is never proof of taste agreement |
| “It takes too long to show a prediction.” | [Bounded serving](#serve-the-same-list-with-less-data) | Exact result parity before any approximation |

## A shorter first session

[Category picks](../../app/src/features/onboarding/picks/selection.ts) and [starter selection](../../app/src/features/onboarding/starter/selection.ts) already give a person options. Category preferences also participate in early evidence. Keep the onboarding write separate from ordinary posting. Do not silently convert “I recognize this” to “I liked this.”

1. Compare the existing sequence with a shorter visible first set and a clear path to more suggestions or search. Use [the starter model](../../packages/ranking/src/starter.ts), its seed, age restrictions and per-category limits. Restore the same choices after an interrupted session.
2. Use an explicit rating to create a preference. Preserve the existing product threshold of three rankings for recommendations. If the person stops at one or two, offer an ordinary category list with honest copy. No invented personal estimates.
3. Test no category choices, a small eligible catalog, three similar picks, mixed alcohol eligibility, skip, back, resume and a newly ranked item disappearing from the starter set. Check [starter screen tests](../../app/src/features/onboarding/starter/__tests__/StarterScreen.test.tsx), [starter property tests](../../packages/ranking/test/starter.property.test.ts) and [private onboarding SQL](../../supabase/tests/48_starter_rankings_off_feed.test.sql).
4. Compare time to a useful first preference, recognized choices and unintentional posts in a study. Use the [existing activation definition](../../shared/ANALYTICS.md) separately if available. Revert the shorter set if later recommendations lack category coverage or users mistake starter actions for public posts.

## Fewer questions and better corrections

Maintain [the placement state machine](../../packages/ranking/src/placement.ts) as the sole place that turns an answer into a position. The main implementation can choose similar anchors. [#423](https://github.com/mbwiller/bevi/pull/423) proposes starting near the old slot on a same-bucket re-rank. Validate that separately before adding new behavior.

- **Review a close pair.** Let the person choose “Review my order” on their own rankings. Show neighbors within one bucket. Begin with a read-only explanation and a link to the normal re-rank. Explain that confirming a re-rank creates a ranking post on supported history backends. Cancelling review writes nothing.
- **Drift prompts.** First make the review user-initiated. A future voluntary prompt can use age of an explicit ranking or a person’s own request. Never treat score re-spacing, a quick log or a dismissed card as a preference change. Set a cooldown and a durable dismiss action before any proactive prompt.
- **Skip an unfamiliar comparison.** This requires a state-machine design. A skip conveys no ordering. It must not be encoded as a tie. Preserve the feasible interval, choose a different valid opponent when possible, bound retries and provide an explicit exit when none remain. Prototype with local fixtures before agreeing to storage or a new answer type.
- **Swipe and haptics.** Start in [Compare](../../app/src/features/ranking/Compare.tsx) and [RankFlow](../../app/src/features/ranking/RankFlow.tsx). Route a completed gesture to the same handler as the corresponding button. Capture the current prompt identity to reject a second event on a new prompt. Keep keyboard, tap, tie, undo, scroll, reduced motion and screen-reader paths. Verify runtime support before using a new native module.

Exhaustively simulate small bucket sizes, every original and target slot, plus first and last positions in large buckets. Verify no comparison against self, valid logs, consistent undo, cancelled gestures, stale-bucket recovery and any worst-case comparison bound. Measure median and high-percentile question counts with the same moves. Check [anchored tests](../../packages/ranking/test/anchored.property.test.ts), [compatibility tests](../../packages/ranking/test/placement-compat.test.ts) and [flow tests](../../app/src/features/ranking/__tests__/RankFlow.test.tsx). Retire any shortcut that changes the final answer for a consistent set of comparisons.

## Explain and control preferences

[Existing copy](../../app/src/features/lists/copy.ts) already translates a reason into a sentence. Extend the explanation only where there is evidence. [Reason selection](../../packages/ranking/src/recommend.ts) chooses the strongest positive contribution. The neighbor reason requires supporting users. Exploration can be labeled as a deliberate new choice. Confidence describes evidence strength. On this baseline, scores below the 0.25 confidence threshold should stay visually locked.

| Action | Intended effect | Reversal |
|---|---|---|
| Hide a suggestion | Exclude that candidate from the viewer’s recommendations | Restore or reset via [recs client](../../packages/api/src/recs.ts) |
| Give a fixed private reason | If supported, affect only the evidence allowed by [the proposed contract](https://github.com/mbwiller/bevi/pull/421) | Clear the reason, undo the underlying hide or replace the applicable ranking |
| Apply a suggested preparation | Prefill fields for review in the composer | Edit or clear before posting. Communicate that the order shares the post’s audience. |
| Change a rating | Enter the explicit ranking flow | Use its existing cancel, undo and re-rank semantics |

For a new explanation sheet, start with the existing reason and plain language. Never name a specific friend based on an anonymous similarity score. If a “because you liked X” feature is desired, require an authorized, current, positively contributing example from the **viewer’s own visible evidence**. Add that optional field through the shared contract, including a neutral fallback. Test a missing reason, low confidence, exploration, removed example, hidden result and deleted ranking.

For taste controls inspect [private inputs](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/PERSONAL-RECOMMENDATIONS.md), [personal adjustments](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/ranking/src/personal.ts) and [the order suggestion](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/recommendations/OrderSuggestion.tsx). A proposed new reason needs a matching catalog feature, bounded influence, an explicit clear action and a test showing that unrelated drinks are unchanged. Separate perceived sweetness from order sugar percentage. Keep the person’s notes, photos, usuals, precise locations and friends’ private answers outside these inputs. A missing capability removes the new control and leaves the product action intact.

## Variety without random churn

Use the list output of [the engine](../../packages/ranking/src/recommend.ts), [the API day seed](../../packages/api/src/recs.ts), [visible impression tests](../../app/src/features/lists/__tests__/RecommendationImpressions.test.tsx) and the pending [ordering policy](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/ranking/src/personal-order.ts). Decide whether the user needs less repetition across days, fewer near-duplicates in a row, or more stable top choices.

1. Freeze the viewer, local day, category, eligible candidates and feedback. Save the top 20 with scores, reasons and flags. Change only one scheduling rule. A deliberate brand or recency adjustment should leave underlying predictions intact.
2. Compare lists before and after a visible impression, a served but unseen item, yesterday’s view, midnight, a new hidden item and an undo. Repeated refreshes with the same evidence should be stable. Keep eligibility ahead of any quota or selection rule.
3. Test one brand, identical category, two eligible drinks, a catalog with no novel candidates and a restricted profile. Respect the requested category even if a discovery slot empties. A shorter valid result beats an out-of-scope filler.
4. Compare top-two stability, number of distinct brands, duplicate IDs, repeated exposures, eligible coverage and rate of meaningful later actions. Review each cohort separately. Restore the prior order if apparent variety merely pushes strong candidates down or produces unexplained churn.

## Test one new signal at a time

Main’s [default first layer](../../packages/ranking/src/layer1.ts) uses content similarity. [Layer two](../../packages/ranking/src/layer2.ts) defaults to cosine. [Constants](../../packages/ranking/src/constants.ts) weight category, similar-drink and global evidence at 0.4, 0.4 and 0.2 within layer one. The final blend also depends on support. The presence of graph rows alone does not turn on a graph policy.

| Experimental change | Required inputs | What could make the result misleading |
|---|---|---|
| Stored drink similarities | A dated, eligible edge set, plus the original computed-content control | Missing edges silently send the comparison through fallback |
| Stored user neighbors or Pearson | Per-viewer past data and enough overlap. Confirm effective mode for each cohort. | Low coverage or a future rating influencing the neighbor set |
| Community diversity | Snapshot graph communities computed as of the cutoff | Counting diversity when the option fell back to none |
| Exploration across related categories | Eligible alternatives, an identifiable discovery slot and a deterministic seed | Comparing different candidate pools while attributing all change to the scoring function |
| Contextual shelf such as “near me” | Explicit place selection, fresh menu evidence and eligible viewer preferences | Treating an unavailable drink or a location guess as a negative taste label |

Use [the evaluation harness](../../packages/ranking/eval/README.md) after confirming it actually exercises the option. Build training-only folds. Distinguish 0–2, 3–5, 6–14 and 15+ rankings. The first group tests the product fallback, outside the usual evaluation minimum. Use decisive-pair concordance for preference prediction, score error and bucket confusion for calibration, and separate list measures for discovery. Hold out users or time as appropriate for the question. Retain uncertainty intervals and valid sample counts. No consented data means no claim of improved real-world quality.

For a more complex graph walk or latent-factor model, first identify errors the simpler models consistently make. Compare offline against the strongest simple control. Include sparse users and compute budgets. Keep graph sync outside the interactive path. Retire the experiment if its inputs cannot be rebuilt after a deletion or its gains disappear once future information is excluded.

## Serve the same list with less data

This is the recommended infrastructure project. Start with the [payload measurements](08-scaling-and-reliability.md#bound-recommendation-payloads) and [reproduction method](BENCHMARKS.md#recommendations-and-detail).

| Stage | Deliverable | Gate to move ahead |
|---|---|---|
| Avoid unnecessary predictions | Basic detail independent of predictions, no snapshot when already ranked or below threshold | Correct account-specific results, no flicker from stale cache and no extra calls in the common ineligible cases |
| Exact server output | Versioned recommendation page and bounded score batch using the same ranking package | Same eligible IDs, order, scores, reasons and exclusions on frozen fixtures. Previous backend still works. |
| Cache by generation | Associate viewer and evidence revisions, local day, scope, algorithm and source generation with results | Old jobs cannot overwrite fresh ones. Hide, rank, block, deletion and account switch take effect at read time. |
| Bounded candidate retrieval | Retrieve relevant candidates before the same reranking step | Compare top-K overlap with the exact reference, eligible recall, sparse users, bytes, CPU and quality separately |

Keep the previous implementation while installed clients need it. A shadow computation should never record a second request, impression or conversion. If the exact path is wrong, return to the known policy and investigate the first divergent candidate. If only a detail estimate fails, render the rest of the detail.

**Before review** follow [ranking package rules](../../packages/ranking/CLAUDE.md), update versioned math and vector artifacts where required, and rerun [the full ranking checks](04-ranking-and-recommendations.md#verify-quality-before-tuning). Document which changes affect displayed scores, stored scores, question choice or list order.

[Playbook](README.md) · [Maintenance](MAINTENANCE.md) · [Next](13-operations-and-expansion.md)
