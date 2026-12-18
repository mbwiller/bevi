[Feature playbook](README.md) · [Previous](04-ranking-and-recommendations.md) · [Next](06-accounts-and-operations.md)

# Search, catalog, icons, nutrition and the graph

[Roadmap](ROADMAP.md) · [Catalog corrections, creator tools and image quality](11-catalog-and-creators.md)

**Goal.** Someone who searches for a generic iced coffee, a local specialty or a packaged soda should find the right existing drink quickly. Creation is a fallback. Catalog art, the current user’s photos, nutrition and a serving’s preparation have different sources and audiences.

## Search and identity on main

| Symptom | Inspect | Expected behavior |
|---|---|---|
| Results stop early | [SearchPanel](../../app/src/features/search/SearchPanel.tsx), [Bevs client](../../packages/api/src/bevs.ts), [page migration](../../supabase/migrations/20261210001200_catalog_search_pages.sql) | Send query, category and cursor together. SQL pages a deterministic relevance order before the REST row cap. Reset on a different query or category. Avoid allowing a late response to replace a newer query. |
| Idle search is expensive | [Popular](../../app/src/features/search/popular.ts), [viewer state](../../app/src/features/search/viewerState.ts) and [query hooks](../../app/src/api/hooks/bevs.ts) | Return summary rows with one batched viewer-state request where needed. Avoid fetching full details, nutrition, graph and media for each visible row. Reconcile optimistic saved/ranked markers after mutation. |
| A rollout briefly shows errors | [Fallback tests](../../packages/api/test/oldBackend.test.ts) | On the matching missing-function response, `search_bevs_page` falls back to one `search_bevs` page with no next cursor. A missing `get_bev_viewer_states` returns no extra states. Keep real failures distinguishable from a missing capability. |
| Personal search misses older drinks | [Personal API](../../packages/api/src/personalLists.ts), [lists](../../app/src/features/lists), [pgTAP 53](../../supabase/tests/53_personal_list_search.test.sql) | Apply the filter to the personal collection on the server before pagination. Include scope and category in query identity. Never show another account’s cached list after sign-out. |
| Scanning creates duplicates | [Scanner](../../app/src/features/search/ScanBevScreen.tsx), [duplicates](../../app/src/features/create-bev/DuplicatesStep.tsx), [barcode migration](../../supabase/migrations/20261210000300_catalog_barcode_lookup.sql) | Resolve a known code first. For creation, keep name/brand/flavor deduplication. Attach the scanned code after creation through the wrapper. Never pass the scan to `create_bev` as `p_upc`. A legacy backend without nutrition may not retain the standalone code. |

**Regression fixture.** Use stable sample IDs spanning exact names, brand plus flavor, punctuation, a spelling variant, diet vs regular, an alcohol category, a merged row, a missing icon and near-identical products across the page boundary. Test a request past the REST cap, rapid input, a failed next page and a rank/save change while the list is open. Measure requests per keystroke after debounce and per result page. The number of detail reads should not grow linearly with visible rows. Run [catalog search tests](../../packages/api/test/catalogSearch.test.ts), [barcode tests](../../packages/api/test/catalogBarcode.test.ts) and [pgTAP 61](../../supabase/tests/61_catalog_search_pages.test.sql).

**Proposed next search pass.** Maintain a reviewable spelling and alias fixture, with intended top results and disallowed conflations. Compare top-1 accuracy, first relevant rank, zero-result rate, latency and false merges on the same fixture. Start with a reversible alias map and preserve the canonical title and ID. Add fuzzy matching only for unresolved queries with a measured benefit. Never auto-merge products because a similarity score is high. Keep punctuation, distinct sugar-free products, local names and non-English names in the fixture.

## Add catalog coverage safely

1. Check [seed data](../../data/catalog), [taxonomy](../../design/taxonomy.md) and [catalog tooling](../../scripts/catalog). Decide whether this is an alias, a distinct catalog product, a local preparation, a named recipe or a correction. Use the [order model](02-logging-and-orders.md) for one serving’s options.
2. Keep stable IDs, slugs and parent categories. For a new category agree on the shared type, SQL rows, visibility, alcoholic flag, app categories, starter choices, search, ranking tiers, shelf mapping, leaderboards and icon fallback. Test a restricted user while the profile is still loading.
3. Run `npm run catalog:validate`. Review a proposed migration locally. Never rewrite an already merged seed or migration. Resolve merged references in bookmarks, lists, history, rankings, photos, external codes and graph keys. Confirm both the old link and the canonical ID.
4. Verify the [duplicate tests](../../supabase/tests/22_duplicates.test.sql) and [merge resolution tests](../../supabase/tests/23_resolve_merged_bev.test.sql). Keep ambiguous cases in review. A mistaken merge may combine different users’ evidence and can be difficult to reverse. Plan reconciliation first.

### Keep the three image paths separate

| Path | How to extend | What to verify |
|---|---|---|
| **Authored catalog art** | Start with the [icon README](../../design/beverage-icons/README.md), [review instructions](../../design/beverage-icons/REVIEW.md), [manifest](../../design/beverage-icons/manifest.json) and [recipes](../../scripts/icons). Change the recipe and regenerate all outputs. | Check native and web rendering on light and dark backgrounds at 40, 56, 96 and 155 px. Check a small Gather chart and an unframed shelf. A manifest entry is distinct from human approval or publication. |
| **Generated catalog icon** | Follow [worker operations](../icon-worker-operations.md) and [quality evaluation](../icon-quality-evaluation.md). An eligible photo-backed creation adds a durable job. A webhook or drain wakes [the worker](../../supabase/functions/generate-bev-icon). | Trace job → claim → source preparation → provider → storage → app refresh. A 202 response only acknowledges work. Check a completed job and a readable image. No source photo means no automatic job. |
| **Personal post photos** | [Rank photo UI](../../app/src/features/ranking/NoteStep.tsx), [post editor](../../app/src/features/feed/PostPhotoEditor.tsx), [tasting API](../../packages/api/src/tastings.ts) and [cleanup worker](../../supabase/functions/tasting-media-cleanup). | Keep the person’s photo prominent when an icon already exists. Editing one post must not replace a catalog icon or another post’s photo. Cleanup must preserve live references, including icon source jobs. |

**If an icon is missing**, first match its canonical ID against the manifest and the rendered asset URL. Check the source is actually eligible before suspecting a failed provider. For a generated item inspect local queue state, disabled/configuration status, retry eligibility and existing leases. Verify source decoding and upload independently from the app read path. The [operations tests](../../supabase/tests/73_bev_icon_pipeline_operations.test.sql) cover eligibility and permissions. Follow the documented pilot and human review before any owner-run backfill. Keep generation disabled if quality or cost is uncertain. Retain existing assets and the ordinary category fallback.

**Possible later work.** An icon feedback queue can show the current icon, a reason and human review status. Keep a last-known-good asset and make replacement reversible. The [icon vision](../../ICON-PIPELINE-VISION.md) includes regeneration, credit, creator attribution and homemade drink concepts. Separate those decisions. Start with a private recipe and explicit sharing model for homemade drinks. A public catalog contribution needs moderation, rights, attribution consent and duplicate policy. Credits or monetization need an independently reviewed cost model and policy. Never repurpose a personal post as generation input without an explicit product and privacy decision.

## Nutrition, OCR and capture

- [Barcode nutrition](../barcode-nutrition.md) uses a product match that the person confirms. Preserve provider attribution, units and serving basis. Missing nutrition must not prevent ranking. A product match is distinct from an authoritative transcription of a particular package.
- [Label OCR](../nutrition-label-ocr.md) covers on-device label reading. Keep the [native implementation](../../app/src/features/create-bev/textRecognition.ts), [web fallback](../../app/src/features/create-bev/textRecognition.web.ts) and [nutrition editor](../../app/src/features/create-bev/NutritionScan.tsx) separate. Confirm extracted values, leave uncertain fields blank and test decimal separators, sodium units, multiple serving bases, glare, clipped labels and cancellation.
- **Proposed photo-assisted lookup.** Offer a few confirmable candidates after a scan fails. Start with opt-in, on-device text extraction and ordinary catalog search. Never create or rank automatically from an image. Compare exact-product recall with manual search on permissioned test assets. Withdraw suggestions if they increase duplicate creation. Preserve manual entry throughout.

## Keep recommendation data rebuildable

[Graph operations](../graph.md) describe the existing sync, embeddings, edges and neighbors. [Graph implementation notes](../graph_db_implementation.md) contain candidate stages. Postgres remains authoritative. User actions must not wait for Neo4j. Begin in [graph scripts](../../scripts/graph), [snapshot mapping](../../packages/api/src/snapshot.ts) and [ranking context](../../packages/ranking/src/context.ts). Inspect the effective option before assuming any computed signal participates in recommendations.

For a new signal, define freshness, allowed inputs, retention and a deterministic baseline. Compute against a bounded local fixture, compare full and incremental results, and test deleted items, merged IDs, missing neighbors, sparse data and a failed sync. Roll out only with a fallback for absent or stale graph data. Monitor coverage, mirror age, runtime and held-out lift using the [evaluation plan](04-ranking-and-recommendations.md). Remove an ineffective signal from selection while preserving compatibility for readers. Keep raw identities, private posts, photos and precise locations outside experimental exports.

[Feature playbook](README.md) · [Previous](04-ranking-and-recommendations.md) · [Next](06-accounts-and-operations.md)
