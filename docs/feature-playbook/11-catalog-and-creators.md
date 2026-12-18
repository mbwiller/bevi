[Playbook](README.md) · [Roadmap](ROADMAP.md) · [Previous](10-places-and-logging.md) · [Next](12-ranking-experiments.md)

# Catalog quality, images and creators

Use [chapter 5](05-catalog-and-media.md) for the existing paths. Start with the cheapest way to correct the specific product a person sees. Generation, creation credit, public profiles and commercial terms are separate decisions. The [icon vision](../../ICON-PIPELINE-VISION.md) records the original direction. The sections below describe proposed delivery steps.

## Search quality and missing products

**First version.** Add a reviewed search fixture that can be used without recording user queries. Start with exact brand and flavor, a common misspelling, a generic drink, punctuation, an accented name, a local specialty, a merged drink, and a product that should have no match.

| Fixture | Expected | Failure to guard against |
|---|---|---|
| Diet cola beside original and zero-sugar variants | Preserve exact product identity and show useful alternatives separately | Merging multiple formulas under one alias |
| Plain cold brew with oat milk | Find the base drink. Offer order customization when available. | Creating a catalog entry for each order |
| Two stores serving distinct named specialties | Show enough brand or shop context for the person to choose | Merging because the title is identical |
| Same package pictured in two sizes | Review existing barcode, product formulation and serving basis | Replacing another SKU’s code or nutrition |
| Misspelled item below page one | Keep useful next-page choices after debounce | Fetching full detail for each result |

Keep expected canonical IDs, accepted alternatives and prohibited conflations in the fixture. Compare exact top hit, first acceptable position, zero-result rate and false merges. Add reviewed aliases through [the seed tooling](../../scripts/catalog) and a new migration where appropriate. Preserve the [paged API and previous-backend fallback](../../packages/api/test/oldBackend.test.ts). Measure [the alias plan](BENCHMARKS.md#search-and-aliases) independently of changes to result relevance.

**Maintenance.** Run `npm run catalog:validate` and inspect warnings individually. Add each confirmed search regression to the fixture. Recheck renamed products and category changes against [the taxonomy](../../design/taxonomy.md), onboarding, recommendations, price tiers, shelves and graph. Withdraw poor aliases without changing historical Bev IDs.

## Duplicate review and corrections

The [report sheet](../../app/src/features/bev/ReportSheet.tsx) already allows choosing the other drink. Build a reviewer preview before automating another part of merging. Compare product identifiers, brand, flavor, category and provenance. Distinguish a spelling variant from a real variant. Keep questionable pairs separate.

1. Resolve both inputs to current canonical IDs. Reject a self-merge and detect any reference that would introduce a cycle. Choose a winner with an explicit reason.
2. Preview dependent counts for people who ranked both, list membership, saves, comparisons, post snapshots, barcodes, nutrition, venue assortments, icon sources, pending jobs, reviews and graph IDs. Include private usuals and feedback if those PRs have landed. Keep the preview aggregate and reviewer-only.
3. Agree on a reconciliation rule for every conflict before any mutation. For example, two different preparations may remain distinct even though list membership collapses. Never sum two preference rankings by the same person. Preserve historic captions and photos unless removal policy requires otherwise.
4. Require a new review for a changed source revision. Apply the canonical change transactionally where possible and rebuild affected summaries and derived search documents. Invalidate stale IDs on clients. Retain a controlled repair record for operators.

Run [duplicate tests](../../supabase/tests/22_duplicates.test.sql), [old-link resolution](../../supabase/tests/23_resolve_merged_bev.test.sql) and [API tests](../../packages/api/test/duplicates.test.ts) with synthetic overlap. Test submitting from an already-open detail, a merge chain and a replay. A mistaken merge needs an owner-reviewed reconciliation plan. Removing a redirect alone cannot separate already-combined rows.

## Photo-assisted lookup

A person with a package and an unreadable code should be able to find an existing drink. Begin with the [scanner](../../app/src/features/search/ScanBevScreen.tsx), [native text extraction](../../app/src/features/create-bev/textRecognition.ts), [web fallback](../../app/src/features/create-bev/textRecognition.web.ts) and [ordinary search](../../app/src/features/search/SearchPanel.tsx).

- Ask for a deliberate action to read a label. Try a local text suggestion and let the person edit the suggested brand and flavor before search. Send only a confirmed query. Provide manual search and creation even when permission is denied or recognition is unavailable.
- Prefer a known retail barcode match. Show a short set of candidates with discriminating text. Require confirmation. A scan must never rank, publish, replace an icon or create automatically. Keep the [duplicate step](../../app/src/features/create-bev/DuplicatesStep.tsx).
- Test similar cans, rotated and reflective labels, non-English text, cropped images, no match, cancellation and an older native runtime. Use approved test images. Compare correct-product selection time and wrong matches against typing. Remove the suggestion if it encourages incorrect additions. A remote vision provider would require a separate data-flow decision before images can leave the device.

## Nutrition corrections and serving comparisons

Retain [barcode attribution](../barcode-nutrition.md), [OCR behavior](../nutrition-label-ocr.md) and the [nutrition editor](../../app/src/features/create-bev/NutritionScan.tsx). First display the source, amount, unit and serving basis beside each figure. Let a person report a mismatch. A general correction needs review and dated provenance. Do not silently overwrite one product’s data from a similarly named label.

For comparisons choose a common supported basis only when both products have the required quantities and compatible units. Keep missing values missing. Treat `0`, below a stated limit and unreadable as separate cases. A custom milk or syrup choice makes the prepared drink different from packaged data. Suppress derived values when inputs are unknown. Test decimal commas, per-container versus per-serving, multi-serving packages, unit conversion, missing fields and an obsolete source with [editor tests](../../app/src/features/create-bev/__tests__/NutritionScan.test.tsx) and [OCR database tests](../../supabase/tests/50_nutrition_label_ocr.test.sql). Remove uncertain comparisons first and preserve ranking without nutrition.

## Finish generic artwork and verify automatic icons

The [art inventory](../../design/beverage-icons/README.md) records ten generic assets awaiting human review after the December 9 additions. Check the current manifest and verdicts first. An absent icon in a build can be an unpublished, unmapped or cached asset.

| Source | First change | Proof before widening |
|---|---|---|
| Generic catalog | Compare inventory IDs with [the manifest](../../design/beverage-icons/manifest.json), review outstanding work, fix the recipe and regenerate exactly the affected family | Review light and dark previews at small and large sizes. Verify the publish mapping and an actual rendered result separately. |
| Eligible custom creation | Trace one approved input through [enqueue](../../supabase/migrations/20261119192921_bev_icon_auto_enqueue.sql), [worker](../../supabase/functions/generate-bev-icon/worker.ts), storage and [batch mapping](../../packages/api/src/generatedIcons.ts) | An accepted job reaches a terminal state, the asset is readable and the app refreshes. A transient failure leaves the photo usable. |
| Historic photo-backed drink | Ask an operator to preview missing eligible jobs under the [backfill runbook](../icon-worker-operations.md) | Review a tiny sample, remaining backlog, cost, retry count, original preservation and the absence of duplicate jobs before widening. |
| Personal post | Keep the photo and a distinct compact icon in the card | Replacing a post photo never changes catalog art or the next post. |

[GeneratedIconPanel](../../app/src/features/bev/GeneratedIconPanel.tsx) sets `ICON_JOB_STATE_VISIBLE` to false on this baseline. A rollout must coordinate the worker, its operations checks and this UI decision. Do not show a promise of progress until a real pilot and [quality review](../icon-quality-evaluation.md) pass. A worker response of 202 acknowledges acceptance only. The [operator instructions](../icon-worker-operations.md) are for the release owner. A source review does not establish live enablement.

## Better source photos and optional cutouts

Try a capture overlay, retake and a simple crop first. Use [PhotoStep](../../app/src/features/create-bev/PhotoStep.tsx) and [the upload hook](../../app/src/features/create-bev/usePhotoUpload.ts). Ask the person to isolate one drink with its edges in frame. Preserve manual entry when the image is hard to read. Do not reuse a tasting photo without a separate explicit decision.

If a pilot supports on-device cutouts, keep the original and derived input separate. Define purpose, media type, dimensions, byte limits, ownership and lifetime. Verify [the worker’s input preparation](../../supabase/functions/generate-bev-icon/source.ts) can handle the derivative. Add a new binary if a native dependency is required. Preserve a no-cutout path on web and existing devices. Compare vessel outline, readable branding, background leakage, device time and accepted results on an identical, approved set. Turn off the optional derivative first if results regress and clean up only confirmed unused assets.

## Regeneration and review

**First version.** Add a private “Report an icon” flow with a short fixed reason, the Bev ID and the exact asset revision. A reviewer can mark it acceptable, request new art or approve a replacement. Never trigger provider work merely because someone opened the detail screen.

For creator retries, add a distinct attempt linked to the source and active asset revision. Deduplicate requests for the same attempt. Recheck eligibility at claim and completion. Keep a bounded number of variants and present old and new side by side. Accepting a candidate should change one active pointer with a revision check. Cancelling or failing should keep the previous image. Reject a stale job after a merge or a new selection.

Exercise [claim fencing](../../supabase/tests/38_bev_icon_claim_fencing.test.sql), [worker operations](../../supabase/tests/73_bev_icon_pipeline_operations.test.sql), [worker tests](../../supabase/functions/generate-bev-icon/worker.test.ts) and [client rendering data](../../packages/api/test/generatedIcons.test.ts). Track provider calls per accepted replacement, failed attempts, age of oldest job and human acceptance. Freeze new requests before a provider change or cost overrun. Keep a last approved version available throughout cache refresh.

## Discovery credit, collections and badges

Separate the person who proposed a catalog entry, the source of a photo, the artwork author and the person who first ranked it. A proposed discovery should require an accepted unique product and an explicit attribution choice. Never assign credit just because an account owns a post or won a generation race.

Start with an **owner-only collection** showing accepted contributions and pending review. If public profiles are approved, add an opt-in attribution projection and paginated shelf. Define moderation, opt-out, block, merge, removal and account-deletion behavior first. The [current deletion promise](../../app/public/privacy.md) keeps catalog items without the deleted person's name. A public shelf and badge counts must reflect that promise. Keep underlying review records private.

For a first badge, count one accepted unique discovery once. Avoid rewarding repeat uploads or self-ratings. Distinguish creation, discovery and popularity. Keep the existing ranking points formula intact unless a separate ranking change is reviewed. Test simultaneous claims, reversal after a merge, renamed account, anonymization and a badge dropping below threshold. Withdraw unsupported badges and recalculate from accepted evidence.

## Homemade drinks and recipe versions

A chai made at home should not require a shop. Begin with a private recipe card and optional preparation details. Keep a recipe ID and revision separate from shared catalog identity. Reuse bounded order fields where suitable, with a deliberate edit action that creates a new version. Earlier logs keep the version the person used. Never infer the maker's address.

Use the [order model](02-logging-and-orders.md) for a substitution on an existing drink. A reusable recipe may need ingredients, method and portion fields, each optional with clear limits. Decide explicitly whether it can be logged before having a public Bev, who may see or copy it and what happens when it changes. Until those decisions, keep recipe cards separate from global search, rankings, local menus, recommendations and generated icon queues.

Test two makers with the same recipe name, ingredient edits, restricted categories, deleted accounts, a copy made before revocation and media cleanup. If public sharing is approved later, define consent, moderation, credit, visibility and ingredient disclosure for one selected revision. Permit unsharing without losing the owner’s private recipe.

**Commercial ideas** such as credits, subscriptions and placements have [separate product and operational gates](13-operations-and-expansion.md#credits-and-entitlements).

[Playbook](README.md) · [Maintenance](MAINTENANCE.md) · [Next](12-ranking-experiments.md)
