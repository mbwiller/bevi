[Playbook](README.md) · [Scaling recommendations](08-scaling-and-reliability.md) · [Maintenance](MAINTENANCE.md)

# How to test Bevi as it grows

Use this page to design a regression test or a local benchmark. The [scaling chapter](08-scaling-and-reliability.md) contains the measurements and proposed changes. The experiments below ran during the **18 December 2026 infrastructure review**. The methods are included so that a maintainer can implement them against a new revision. The temporary benchmark programs are outside this guide.

## Scope of the review

| Source | What was checked | Limits |
|---|---|---|
| [Main at 0b01fa3](https://github.com/mbwiller/bevi/tree/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) | Inventory of 2,929 tracked files, automated inspection of 1,325 code, SQL, test and workflow files, targeted reads and nine local experiments | Includes historical SQL. Resolve the latest definition in migration order. Production size and deployed schema were unavailable. |
| [Stack through #424](https://github.com/mbwiller/bevi/tree/3c469b3c1951438e5f4542655cb7bbbf9419b2fd) | Diff from main and repeat runs of snapshot, request counts, follower pages and write tests | Pending code only. No device or deployment evidence. |
| [Gather](https://github.com/mbwiller/bevi/tree/c647bb9efc49353c5afcf078cc1c4d4c6e00fab7) | Shelf loading, partial results and future query needs | [Separate app and prototype checks](VERIFICATION.md) |
| [Actions](https://github.com/mbwiller/bevi/actions) | The sample of 100 scheduled workflow runs across six workflows had 100 successful conclusions. It included 19 each for edges, neighbors and graph sync. The largest gap between sampled scheduled neighbor starts was about 32.4 hours. | A sample can include missed scheduler intervals. Check the last successful data publication as well as job completion. |

**What the lab measured.** Node 22.24.0, PGlite 0.3.16 with PostgreSQL 17.5 in WebAssembly, and esbuild 0.28.2. The lab loaded selected Bevi SQL definitions into a limited schema with synthetic users, then exercised the actual TypeScript modules. Two runs checked 53 measurement records each. Structural comparisons matched. Timings are machine-specific. Snapshot lengths varied by up to one byte. The lab omits network overhead, production load, physical devices, the full trigger and access-policy environment and the Supabase HTTP gateway.

For a change, repeat both versions against the same **disposable local** fixtures. Follow [setup and test commands](07-delivery.md#checks-to-select-from). Use the real local gateway and policy tests for the final check. Never copy production rows, private photos, passwords, or request contents into fixtures. Use the repository’s [local development setup](../../ajit/SETUP.md) and choose a new local instance if anything needs preserving.

## Recommendations and detail

1. Load [the catalog](../../data/catalog) with deterministic IDs in seed order and 390 active drinks. Give each synthetic rater 25 distinct drinks. Keep the adult viewer at 25 throughout. For one-based user `u` and `k` from 0 through 24, select zero-based index `(97 × u + 37 × k) mod 390` and bucket `1 + ((u + k) mod 3)`. Randomize positions within a bucket using a fixed seed. The lab used `setseed(0.425)` before each added group. Call the repository score and refresh functions.
2. Use 20, 200, 1,000 and 5,000 total raters. Keep picks, neighbors, graph edges, media, hidden items and order history empty. Check the snapshot contains `25 × raters` rating entries. Serialize a parsed snapshot back to compact JSON and measure UTF-8 bytes. Use one warmup and three measured SQL runs. Time parsing, mapping and scoring separately from database and network work.
3. Map through [snapshot.ts](../../packages/api/src/snapshot.ts), freeze the generated time to 18 December 2026 at midnight UTC, and request 20 items through [recs.ts](../../packages/api/src/recs.ts) using a deterministic request ID and local doubles for optional measurements. Serialize the entire result. Confirm 20 eligible unique items. Compare the same IDs, order, reasons, flags and displayed scores before and after any change that should preserve ranking.
4. In [snapshot tests](../../packages/api/test/snapshot.test.ts) and [scope tests](../../packages/api/test/recs-scope.test.ts), count calls by method. Run three concurrent already-ranked detail reads with no friends. The isolated client made 25 logical calls with one shared snapshot. Also test 0, 2 and 3 rankings, account change, an invalidation in flight, one failed optional operation and one missing RPC.
5. A smaller client response can still cost more on the server. Record both. The proposed first target is **64 KB or less of compact JSON for 20 results** at each size, with zero full snapshots requested by the new path for already-ranked details. Use [the evaluation plan](04-ranking-and-recommendations.md#verify-quality-before-tuning) for policy changes.

## Paging and placement

| Fixture | What the lab did | What the next test must prove |
|---|---|---|
| Followers | Supply 120, 1,000 and 1,200 edges through [the API](../../packages/api/src/follows.ts). Cap each relationship read at the local `max_rows` of 1,000 and ask for pages of 20. At 1,200 the client saw 1,000 unique people. | Compare the exact ordered sequence with an authorized full result. Cover followers and following, ties, hidden rows and a new edge after page one. Count returned edges across all calls. |
| Cursor experiment | Order by descending creation time and follower ID. For the next page use a strictly smaller tuple and ask for 21 eligible rows. Build the next cursor from the **last delivered** row. A simplified visibility flag yielded all 1,200 original IDs, or 1,199 with one ineligible. | Repeat through real access checks. A new edge before the cursor appears on refresh. The first 20 are neither repeated nor skipped. A filtered profile cannot cause premature end-of-list. |
| People search | For 5, 20 and 50 matching profiles excluding self, [the profile client](../../packages/api/src/profile.ts) made 8, 23 and 53 logical calls respectively. | Verify ordering, duplicate handles/display matches, self, missing profiles and follow state with a constant call count. Include [profile tests](../../packages/api/test/profile.test.ts). |
| Placement | With 1,001 active items in a single bucket, truncate the ordered read to 1,000 before submitting against the actual bucket. Both simulated attempts returned `BEVI_STALE_BUCKET`. Rate accounting was stubbed. | Exercise the real gateway with 999, 1,000 and 1,001. Require a complete list and matching revision before comparison. A true concurrent edit must still produce a conflict. Test first, middle and last placements, same-bucket moves and moving to a new bucket. |

For the final two tests go through the actual [API wrapper](../../packages/api/src/client.ts) as well. Count optional icon, auth, retry and auxiliary requests separately. An isolated method call count need not equal HTTP requests on a phone.

## Search and aliases

Run [search tests](../../packages/api/test/catalogSearch.test.ts) and [database cases](../../supabase/tests/61_catalog_search_pages.test.sql) first. In a disposable fixture, create sets with 390, 1,950 and 3,900 active drinks and 524, 2,620 and 5,240 aliases. Use deterministic suffixes for copies. Refresh planner statistics.

- Query `search_bevs_page(term, null, 0, 21)` for `iced coffee`, `latte`, `dite cok`, `tea`, `c`, `café` and `xyznohit`. Save ordered IDs. Change only the test index on `bev_aliases(bev_id)`, refresh statistics and repeat.
- Inspect the **inner query** of the matcher with representative literals. A function scan in a wrapper plan can conceal the expensive work. Compare scan type, loop count and filtered rows for both alias expressions. The warm timing in chapter 8 is the median of three first-page reads of `iced coffee` through the wrapper.
- The first 21 rows matched for all seven terms at all sizes in the experiment. Extend it to later pages, age eligibility, one amended alias, a removed alias, a merge and two brand variants. Compare insert and update overhead on native Postgres before choosing an index.

## Ranking writes

Give 1,000 background users 25 rankings each. For a different account, begin with 10, 50, 100 and 250 items in one bucket. In isolated transactions shift existing positions, insert at the top, and compare scores before and after the actual `respace_bucket` function. Count rows updated separately from changed score values. Count how many rating rows contribute to `refresh_bev_stats` for the affected IDs. Roll back each scenario.

At 250 existing items, 251 score rows were written, 171 score values changed including the new item, and 16,338 matching ratings contributed to summaries. Measure the full submit, re-rank and removal transactions with two concurrent local sessions before changing the write path. Verify [score vectors](../../supabase/tests/20_vectors.test.sql), [history](../../supabase/tests/59_tasting_posts.test.sql), locked ordering, current rankings, old posts, summary equality and retry safety. A count of matching rows says nothing about disk I/O by itself.

## Media claims

With 10,000 synthetic posts and 25, 250 and 1,000 unused paths in the cleanup queue, call the local claim function once per fresh fixture. Inspect the reference check’s plan separately. Each returned 25 claims, with 25, 250 and 1,000 post-table scans respectively in that fixture. There were no secondary references. This test made no object-storage calls.

Add cases with a retained path, a current upload, a draft within its lifetime, an icon source, a repeated delivery and a second worker. Simulate an edit racing with cleanup. A small requested batch should limit the reference work. A retained or newly attached asset must survive. Verify failure gets a bounded retry, the lease expires safely and a stale worker cannot complete another claim.

## Graph jobs

Run the local [neighbor builder](../../scripts/graph/neighbours-core.ts) at 100, 500 and 1,000 users using the same history pattern. Count pairs, directed candidates above the floor, peak retained entries and published rows. In a second version prune a person’s buffer from 50 to the best 25 whenever it fills using the exact production comparator. Assert deep equality including order, ties and values against the full build. At 1,000 raters, the two outputs matched across 25,000 rows.

Track elapsed time and heap separately. The buffer experiment leaves the number of pairs unchanged. Add a sparse no-overlap fixture, identical users, deleted accounts and late moderation before relying on it. Use [neighbor tests](../../scripts/graph/neighbours-core.test.ts) and [edge tests](../../scripts/graph/edges-core.test.ts). Never publish experimental graph rows into the operational store.

## Record the next result

Keep comparable results together in the feature PR. Include code and data-generation revisions, tested service version, seed, cohort, iterations, cold/warm cache, exact command, output parity, payload bytes, server and device time, request counts, failed cases and excluded conditions. Include tail latency only with enough observations to support it. Label local, CI, staging and production separately. Revisit the proposed budgets after measuring devices and actual workloads.

The earlier main review passed typecheck and the app, API, ranking, dashboard and script unit suites. Live API tests skipped without the local stack. The full app run needed Watchman disabled and warned about a worker shutdown. Docker was unavailable and Deno failed to start locally. [The earlier matching-tree CI job](https://github.com/mbwiller/bevi/actions/runs/49698940526/job/153091163314) provides separate backend evidence. These historical results do not certify a new change.

[Back to the work order](08-scaling-and-reliability.md#suggested-work-order) · [Check a release](MAINTENANCE.md#release-record)
