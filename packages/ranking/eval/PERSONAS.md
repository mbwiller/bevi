# Offline taste scenarios

Use this when reviewing a ranking or recommendation change. It replays fictional decisions on the [catalog](../../../data/catalog/) with the ranking code in the checkout. It creates no accounts, has no database or network client, and needs no environment variables. No evaluation code enters the app or the Edge bundle.

**Use this for regression checks and hypotheses.** A high score means that a policy matched the rules in this simulation. Only observations from real people can tell us whether they prefer the result. The eight profiles have equal weight by design. Their relative frequency in Bevi is unknown.

## Run from the repository root

Use Node 22 with the existing workspace dependencies. The CLI uses Node's type stripping. A module-type warning from `scripts/catalog/catalog.ts` on stderr is harmless. It leaves the JSON stream on stdout intact.

```sh
npm run eval:personas -w packages/ranking
npm run eval:personas -w packages/ranking -- --users 128 --resources
npm run eval:personas -w packages/ranking -- --users 10000 --viewers 10000 --resources
npm run --silent eval:personas -w packages/ranking -- --users 512 --seed second-try --json
```

| Option | Default | Effect |
| --- | --- | --- |
| `--users` | 64 | Generate and play 64–100,000 histories through Bevi's placement state machine. |
| `--viewers` | Smaller of users and 256 | Run full catalog scoring on the first N histories. Range 64–10,000, at most the number of users. |
| `--seed` | `bevi-tastes-v1` | Repeat an experiment. Use 1–48 letters, digits, dots, hyphens or underscores. Use different seeds to check sensitivity. |
| `--json` | Off | Print one deterministic aggregate to stdout. Use npm's `--silent` option when piping. Rates are fractions, counts are integers, unavailable rates are null. |
| `--resources` | Off | Print elapsed seconds, process CPU seconds and peak resident memory to stderr at completion and at the first completed group after each 10,000 people. |
| `--help` | Off | Print usage and exit before loading the catalog. |

**Cost controls.** The command writes no user histories or database seeds and installs no dependencies. It never builds an all-user similarity matrix. The evaluation runs in one Node process with a 96 MiB old-generation heap limit, 4 MiB semi-space setting and one V8 pool thread. Total resident memory includes the runtime, code and other allocations. The heap flag does not cap total RSS. If interrupted, rerun the same seed. There is no cleanup or partial database state.

The simulator releases each 64-person cohort after accumulating its statistics. Each scored person has 63 peers. Their histories are generated independently of recommendations. A partly filled scoring group gets deterministic extra peers, counted in `extraPeers` and excluded from metrics. Each complete cohort has the same profile and history mix. The first 256 scored people therefore give a balanced sample even during a large placement run. Increasing the number of histories alone leaves those 256 recommendation results unchanged.

Cost grows approximately linearly with the number of simulated histories for this fixed catalog and maximum history length. A large run tests the simulator's throughput. It cannot establish latency, memory use or collaborative filtering quality for a single live graph of 100,000 people. The [existing export harness](README.md) remains the way to evaluate an authorized pseudonymized dataset.

## What is simulated

[Each simulated person](personas/people.ts) starts with a stable primary taste, a second preference and individual variations in sweetness, caffeine, carbonation, milk, serving temperature, price tolerance, novelty and generosity. The hidden utility function uses catalog attributes and independent seeded noise. It never calls the predictor or learns weights from its output.

| Profile | Example test |
| --- | --- |
| Diet cola | Can it separate a preference for diet cola from perceived sweetness? |
| Black coffee | Does it distinguish unsweetened coffee from sweet milk drinks? |
| Sweet café | Do preferences transfer across tea, coffee, matcha and boba? |
| Energy | Can it find caffeinated options without filling the page with near duplicates? |
| Unsweetened | Can preference for low sweetness cross category boundaries? |
| Explorer | Is there room for less familiar flavors? |
| Loyalist | What happens as the supply of untried products from a preferred brand runs out? |
| Social | Are eligible beer and cocktail options available while restricted profiles see no alcohol? |

[Catalog loading](personas/catalog.ts) reuses the repository CSV loader and canonical IDs. Its order eligibility reflects seeded drink data. A modeled preparation is a scenario assumption. Flavor profiles describe perceived sweetness and broad caffeine levels. They cannot establish nutrition, exact caffeine, allergens or store inventory.

[History generation](personas/history.ts) assigns 16 people to each of the 3-, 5- and 10-ranking groups and 8 people to each of the 25- and 100-ranking groups in every full cohort. Some skip category picks. Encounters mix starter drinks, sought styles and unplanned trials. Some answers are noisy or tied. The code calls the package's own anchored placement, comparison, insertion and bucket spacing functions. Repeat logs leave rank history alone. Re-ranks replace a position. Customized drinks keep the same catalog identity. This simulates ranking state, without photos, social activity or storage.

[Evaluation](personas/evaluate.ts) holds back 12 uniformly sampled eligible drinks per person before choosing their visits. One additional drink is hidden. The engine receives prior ratings, optional category picks and supported feedback. Only the simulator knows the preferences used to judge the predictions. Earlier prefixes rebuild every statistic with the subject's earlier history in the same position among peer histories. The other 63 histories stay fixed. The day and the set of eligible drinks are shared across competing policies. The harness deliberately keeps the full catalog in memory, including age-restricted items, so that an error in the ranking engine's alcohol filter will fail a test. Production SQL can additionally filter the snapshot before it reaches the client. This simulation does not test that SQL or server feature flags.

## Read a report

- **Engine** uses the ranking version in the checkout. On 1.10 it uses classic ordering. On 1.11 with `PERSONAL` it requests personal ordering and supplies the viewer's supported feedback, orders and recent views. The extra classic comparison on 1.11 isolates ordering with that same scorer. It does not reproduce the 1.10 scorer.
- **Pearson** changes the user similarity option only. **Bayes** orders by the package's Bayesian mean using a global prior. All three use the same eligible catalog. The experiment uses default content similarity and in-memory user comparisons. It does not load nightly graph artifacts.
- **Loved@5** and **Disliked@5** count the corresponding latent reactions among the first five items of a 20-drink page. They assume the default preparation. **Hit@5** is the share of people with at least one Loved pick. **Categories@5** measures the mean distinct root count. Inspect all four together. Availability of suitable choices differs by taste and by how much a person has already tried.
- **Uniform%** is the expected Loved share from picking uniformly among each person's untried, eligible, unhidden drinks. **Max%** is the highest possible Loved share for five picks with perfect knowledge of these fictional preferences. Both are computed after scoring and averaged by person. They help distinguish an easy profile from a strong recommendation and a short catalog from a missed opportunity.
- **Wins / losses** compare each alternative's Loved count with the engine for the same person, and separately the direction of the total difference in each complete cohort. Ties count for neither side. People inside one cohort share peer data.
- **Placement agreement** checks final order against simulated preferences at tasting time for within-bucket pairs. **Pair agreement** checks predicted order on the 12 held-out drinks. Both average per person, omit near ties (latent gap below 0.16), and disclose the sample. A tied prediction earns half credit. **Bucket accuracy** checks the predicted Loved, Fine or Disliked label on those drinks.
- **Cold start** replays exactly the same people and held-out pairs with 3, 5 and 10 observations. The separate history-size rows use different people. **Confidence** groups the engine's held-out predictions below the app lock threshold, from that threshold to 0.7, and at least 0.7. Compare observed agreement across bands. Interpret confidence as evidence strength. It has no probability interpretation for taste.
- **Taste changes** affect half of the 25-ranking profiles. After the tenth rating a new preference takes over. At 5 and 15 further ratings, compare fresh rankings with a frozen tenth-rating snapshot over the same remaining drinks, with the same peers and day.
- **Next day** simulates trying one of the engine's first five picks. Only this separate follow-up sees the extra ranking. As in the history, the trial can include modifications and noise, so the observed reaction can differ from the latent judgment. The repeat share counts next-day top-five slots also seen in the original five. The offline limits `capTwo` and `capOne` keep up to two or one of the highest-ranked returning picks, respectively. They fill from the rest of the same page in order. Neither limit adds another inference call. Check the cost in Loved share and the change in diversity before considering a product experiment.

## Reference runs

Measured locally with Node 22.24.0, seed `bevi-tastes-v1` and 390 drinks. [Main at 0b01fa37](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) uses 1.10.0. The [Gather snapshot at b0662f62](https://github.com/mbwiller/bevi/commit/b0662f62f319ccccd506a9abb16907217cdb60a5) uses the same ranking source as [#420](https://github.com/mbwiller/bevi/pull/420). To compare, apply the evaluator to both checkouts and keep each engine and its fixtures intact. These figures describe the offline code paths. They do not establish what is deployed or which version people prefer.

The first 10,000 people in both runs shared the same seeded encounters and held-out preferences. Each profile accounted for 1,250 people. There were 120,000 untried drink judgments and 607,782 eligible pair comparisons per method. The two engines can produce different placements from the same experiences. Use the two 1.11 rows to isolate the ordering change.

| Method | Loved@5 | Disliked@5 | Categories@5 | Pair agreement |
| --- | ---: | ---: | ---: | ---: |
| 1.10 classic | 53.20% | 17.17% | 2.73 | 63.14% |
| 1.11 classic | 53.06% | 18.44% | 2.70 | 62.31% |
| 1.11 personal | 56.77% | 15.90% | 2.34 | 62.31% |
| 1.11 personal with Pearson | 56.10% | 16.24% | 2.39 | 62.09% |
| 1.11 Bayesian popularity | 29.20% | 29.76% | 3.60 | 55.82% |

- **Placing new drinks.** Across the same 10,000 histories with 201,250 distinct rankings and 11,688 re-ranks, the 1.10 placement code asked 500,042 questions. The 1.11 code asked 491,785, a 1.65% reduction. Within-bucket agreement averaged 89.34% and 89.45% respectively across 9,255 people with at least one decisive pair. This tests the simulated answer model, including its noise and ties.
- **Ranking a list and predicting scores are different goals.** On 1.11, personal ordering improved the simulated Loved share by 3.71 percentage points over classic in aggregate. It won on that measure for 3,407 people, lost for 2,261 and tied for 4,332. Across 156 complete cohorts, 145 favored personal and 9 favored classic. Pair agreement was unchanged. Variety fell by 0.36 categories per five slots.
- **Learning from rankings.** For the same 2,500 people, 1.11 pair agreement rose from 60.18% to 60.62% to 62.33% after 3, 5 and 10 rankings. For 625 people whose tastes changed, updating beat the frozen history by 12.80 points after five more rankings and 21.06 after fifteen. These are deliberately abrupt switches.
- **Confidence.** The 1.11 high-confidence group averaged 0.936 confidence but only 53.66% label agreement. Do not display confidence as a percentage chance of enjoyment.

### Which tastes deserve attention?

| Initial profile | Uniform Loved | 1.10 Loved@5 | 1.11 personal Loved@5 | 1.11 personal Disliked@5 |
| --- | ---: | ---: | ---: | ---: |
| Diet cola | 20.27% | 65.97% | 69.55% | 9.94% |
| Black coffee | 16.09% | 33.38% | 39.60% | 23.49% |
| Sweet café | 26.84% | 56.48% | 58.21% | 22.85% |
| Energy | 19.33% | 67.82% | 70.34% | 11.87% |
| Unsweetened | 19.78% | 66.18% | 70.27% | 16.34% |
| Explorer | 30.36% | 47.33% | 51.86% | 10.64% |
| Loyalist | 17.06% | 33.71% | 33.44% | 23.01% |
| Social | 23.23% | 54.72% | 60.90% | 9.09% |

Black coffee and loyalist are the hardest groups by raw Loved share. A random choice is less likely to match either group, yet the mean attainable Loved share exceeds 99% for both. Investigate how the engine distinguishes sweetened and unsweetened coffee and how it handles a preferred brand running out of options. Compare against other seeds and real outcomes before tuning. A fictional loyalist can still love other brands.

### Next-day repetition

After a single trial, consider changing the number of returning picks allowed before trying to change any ranking weights. The limit only rearranges the next day's existing candidate page.

| 1.11 personal policy | Repeat slots | Loved@5 | Disliked@5 | Categories@5 |
| --- | ---: | ---: | ---: | ---: |
| Unchanged | 31.12% | 57.73% | 15.43% | 2.36 |
| Up to two returns | 30.65% | 57.66% | 15.48% | 2.36 |
| Up to one return | 18.11% | 56.86% | 15.86% | 2.40 |

Allowing two returns barely changed the list. Allowing one displaced 13.01 percentage points of repeated slots at a cost of 0.87 points of simulated Loved share. The cost was 2.26 points for black coffee. This is a candidate for a measured trial. Track first-time tries, saves and subsequent ratings, especially in profiles with limited selection. The evaluator makes no change to the app.

### Check a second seed

```sh
npm run --silent eval:personas -w packages/ranking -- --users 1024 --viewers 1024 --seed bevi-tastes-independent --json --resources
```

A second panel of 1,024 people reproduced the direction of the overall ordering and repetition results. Main had 52.60% Loved@5. On 1.11 the same measure was 52.52% with classic ordering and 57.73% with personal ordering. The one-return limit reduced repeat slots from 31.29% to 18.07%, with next-day Loved share moving from 57.50% to 56.82%. Black coffee and loyalist again had the lowest raw Loved shares. The change for loyalists between versions reversed sign on this seed. Avoid conclusions based on small differences within a profile.

### Time, memory and storage

```sh
npm run --silent eval:personas -w packages/ranking -- --users 100000 --viewers 10000 --resources --json
```

On 1.10, the scale run replayed 100,000 histories, 2,012,500 unique rankings and 5,008,379 answers, with full recommendation scoring on the first 10,000 people. Elapsed time was 63.73 seconds, with 78.60 process CPU seconds. Peak RSS was 111.3 MiB at the 10,048, 50,048 and 100,000 checkpoints. The compact JSON was 21,361 bytes including the newline. A separate 10,000-person run produced identical recommendation metrics for the same panel. On 1.11 the 10,000-person command took 75.54 seconds, with 94.20 process CPU seconds, 114.6 MiB peak RSS and a 25,286-byte aggregate report. This is one machine and one catalog. For routine changes use the small command. The default 64-person run took 0.46 seconds on 1.10.

## How to review a change

The existing [ranking workflow](../../../.github/workflows/ranking.yml) runs [the scenario suite](../test/eval-personas.test.ts). On GitHub Actions the test appends a small aggregate report directly to the job summary. Open the PR's **Checks → ranking → Summary**, then find **Synthetic taste checks**. The reporter only writes when both `GITHUB_ACTIONS=true` and `GITHUB_STEP_SUMMARY` are present. It never saves or uploads a population. Local tests make no reports on disk.

The smoke run uses 128 people and the default seed. It reports percentage-point changes relative to a fixed [1.10.0 reference](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) for each profile and history size. This reference stays fixed across PRs. A shift is a prompt for review. Broken eligibility, duplicate recommendations, future data leakage, unsafe sizes or invalid outputs fail tests. An increase in simulated enjoyment alone never approves an algorithm change.

1. Reproduce the small run on both commits using the same tool, catalog, seed and counts. Compare the overall result and each slice. Check the paired win counts for users and cohorts. If a segment loses, examine catalog supply, defaults and recent views before changing a coefficient.
2. If the comparison matters, use an independent seed and a larger panel. The 10,000-person command is opt-in. Reserve the 100,000-history run for scale work.
3. Keep any trial scoring mode inside the evaluator until it has independent validation. Ranking formula changes still need the [ranking version and vectors process](../CLAUDE.md). For product decisions, use authorized data and evaluate recommendation views, later attempts and first reactions separately.
4. When catalog or scenario inputs change, the test checks a digest of the catalog and seeded exposures before comparing to the reference. A different digest skips the delta table and prints the new digest. Reproduce the reference with the **same engine** and updated inputs. Review the change in distributions. Update the digest and four values per row in `original` only with an explicit explanation. The values come from the engine's `lovedAt5`, `dislikedAt5`, `pairAgreement` and the segment's `placementAgreement`. Keep the historical baseline commit documented.
5. To use this on another checkout, take only the evaluation files, the test and the package script. Use that checkout's own `src/` and fixtures. The simulator detects personal ordering through the package's `PERSONAL` export. Recheck this capability, catalog rules and feedback shapes whenever those APIs change.

### Local checks

```sh
npm run typecheck -w packages/ranking
npm test -w packages/ranking -- --maxWorkers=2
npm run bundle:smoke -w packages/ranking
npm run vectors -w packages/ranking -- --check
git diff --check
```

### Where to change the simulation

| Source | Responsibility |
| --- | --- |
| [catalog.ts](personas/catalog.ts) | Read and validate the catalog, attach flavor attributes and canonical IDs |
| [people.ts](personas/people.ts) | Define independent preferences, encounters and held-out probes |
| [history.ts](personas/history.ts) | Replay comparisons, repeat logs, re-ranks and preparation feedback |
| [evaluate.ts](personas/evaluate.ts) | Construct viewer inputs and apply ranking options, exclusions and follow-ups |
| [run.ts](personas/run.ts) | Enforce budgets and aggregate the results of independent cohorts |
| [format.ts](personas/format.ts) and [cli.ts](personas/cli.ts) | Display results, parse flags and measure local resources |
