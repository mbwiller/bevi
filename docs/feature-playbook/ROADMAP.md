[Playbook](README.md) · [Full issue and PR inventory](README.md#open-work-in-dependency-order) · [How to build](07-delivery.md) · [Maintenance](MAINTENANCE.md)

# Bevi feature roadmap

**Planning snapshot · 18 December 2026.** This is a directory of the known public work and proposed extensions, including older product ideas that need a fresh decision. The sequence is a recommendation. It sets no assignments, dates or approval status. [Refresh the baseline](07-delivery.md#establish-the-baseline) before starting.

| Status | What to do |
|---|---|
| **Main** | Inspect the implementation and confirm the deployed web, database and device versions independently. |
| **Open PR** | Review against the immediate parent. Preserve the branch history and verify dependencies before extending it. |
| **Design** | Try the isolated branch or demo. Port only the approved interaction into an app change. |
| **Proposal** | Choose one narrow outcome. Confirm product intent, dependencies and scope before coding. |
| **Decision** | Resolve audience, data rights, commercial or platform support before building the capability. |

## What to do first

| Suggested order | First deliverable | Evidence to move on |
|---|---|---|
| 1. Protect current releases | [Make backend CI reproducible](08-scaling-and-reliability.md#releases-and-recovery) and [record a release](MAINTENANCE.md#release-record) | A clean run reaches the actual tests. The last working client, database revision and recovery owner are known. |
| 2. Remove avoidable work | Test [an alias lookup index](08-scaling-and-reliability.md#faster-catalog-search) and [batched follow status](08-scaling-and-reliability.md#complete-pages-and-fewer-requests) independently | Identical visible search results and bounded calls for a people page |
| 3. Protect large accounts | Exercise [1,200 follows and a 1,001-item ranking bucket](BENCHMARKS.md#paging-and-placement) through real local HTTP | No silent omissions, repeated page or false conflict. Real concurrency still raises a conflict. |
| 4. Scale recommendations | [Skip unnecessary predictions, then return finished lists](12-ranking-experiments.md#serve-the-same-list-with-less-data) | Equal ordering, explanations and eligibility before any model change. Measure cold bytes and server time separately. |
| 5. Validate current product branches | [Open PRs](README.md#open-work-in-dependency-order) and [Gather](01-design-and-social.md#gather-design-branch-review) | One repeat, one intentional re-rank, one place action and one denied permission work on the chosen combined versions. |
| 6. Select one new product experiment | [Pinned shelves](09-social-and-personal.md#pin-and-order-shelves) for an app-only option or [menu freshness](10-places-and-logging.md#branch-menus-prices-and-seasonal-availability) for better local discovery | A predefined task becomes easier on the same fixture, without surprising visibility changes. |

These work streams can proceed independently when they touch different files. A new screen using predictions should inherit a bounded read. A new writing shortcut should inherit a safe retry. A new audience should have server-enforced visibility before a switch appears.

## Source and review map

| Work | Status at snapshot | Where to continue |
|---|---|---|
| Scanning, catalog and personal search | Main · [#355](https://github.com/mbwiller/bevi/issues/355), [#389](https://github.com/mbwiller/bevi/issues/389), [#357](https://github.com/mbwiller/bevi/issues/357) | [Find, disambiguate, create and page](05-catalog-and-media.md#search-and-identity-on-main) |
| Recommendation feedback and measurement | Main · [#356](https://github.com/mbwiller/bevi/issues/356) | [Current policy and evidence](04-ranking-and-recommendations.md#trace-the-current-baseline) |
| Named lists and comparison | Main · [#358](https://github.com/mbwiller/bevi/issues/358), [#360](https://github.com/mbwiller/bevi/issues/360) | [Lists, visibility and comparison](01-design-and-social.md#named-lists-and-sharing) |
| Drafts, tasting history and post photos | Main · [#359](https://github.com/mbwiller/bevi/issues/359), [#361](https://github.com/mbwiller/bevi/issues/361), [#365](https://github.com/mbwiller/bevi/pull/365) | [What each action writes](02-logging-and-orders.md#model-the-action-before-touching-a-screen) |
| Recovery, diagnostics and founders dashboard | Main · [#362](https://github.com/mbwiller/bevi/issues/362), [#363](https://github.com/mbwiller/bevi/issues/363), [#393](https://github.com/mbwiller/bevi/issues/393) | [Identity, opt-in, operations and verification](06-accounts-and-operations.md) |
| Density, Gather and 61 design variations | Design · [#392](https://github.com/mbwiller/bevi/issues/392) is open | [Compare designs](01-design-and-social.md#choose-a-design-without-committing-to-a-redesign) · [Expo handoff](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) |
| Map, TaskManager, local suggestions | Open PRs · 409–411 | [Map and native prerequisites](03-map-and-reminders.md) |
| Orders, personal place evidence, quick log, customization and usuals | Open PRs · 412–417 | [Data contract and interactions](02-logging-and-orders.md#pending-repeat-in-two-taps) |
| Personal map pins and saved-item alerts | Open PRs · 418–419 | [Authorized place signals](03-map-and-reminders.md#personal-map-signals) |
| Ranking 1.11, private taste evidence, order suggestions and re-ranking | Open PRs · 420–424 | [Changes to check before adoption](04-ranking-and-recommendations.md#pending-changes-and-maintenance) |
| iOS associated domains | Draft PR · [#281](https://github.com/mbwiller/bevi/pull/281) | [Link and signing checks](13-operations-and-expansion.md#browser-journeys-and-release-platforms) |

The 12 issue references above were still open at the snapshot. Code coverage and issue state can differ. See [each PR and its parent](README.md#open-work-in-dependency-order) and [what to verify on main](README.md#public-issue-coverage). A hosted rollout, owner verification and closure are separate steps.

## Product proposals

Each entry below links to implementation details, failure cases, maintenance and a way to back out. **Decision** flags the ideas with significant policy, privacy, scope or support questions. The others are proposals unless linked above as existing code.

### Feed, profiles and shelves

| Capability | First useful change | Dependency |
|---|---|---|
| [Pin and reorder shelves](09-social-and-personal.md#pin-and-order-shelves) | Account-specific local order with reset | Pick Gather or Classic |
| [Two-person drink choice](09-social-and-personal.md#choose-a-drink-together) | Short intersection of two deliberately shared lists | Decision on full-list or matches-only visibility |
| [Collaborative list](09-social-and-personal.md#collaborative-lists) | Suggest one addition for owner approval | Decision on contributors and revocation |
| [Friends as a filter](09-social-and-personal.md#friends-as-a-discovery-filter) | Temporary filter over authorized friend evidence | Paged relationships, block-aware reads |
| [Monthly recap and yearly goal](09-social-and-personal.md#private-recap-and-a-yearly-goal) | Private count of distinct drinks and occasions with coverage | Complete period aggregate and explicit definition |
| [Seasonal boards](09-social-and-personal.md#community-picks-and-seasonal-boards) | Monthly interest beside current top-rated picks | Dated evidence, threshold and ties |
| [Fresh posts and post sharing](09-social-and-personal.md#feed-refresh-and-sharing) | Refresh banner and authorized single-post route | Separate current and legacy visibility |
| [Private profiles, list import and personal export](13-operations-and-expansion.md#privacy-controls-and-account-lifecycle) | Separate previews, one decision at a time | Decision on access, deletion and formats |

### Maps, repeat logging and photos

| Capability | First useful change | Dependency |
|---|---|---|
| [Menu freshness, prices and seasonal listings](10-places-and-logging.md#branch-menus-prices-and-seasonal-availability) | One branch with dated, auditable listings | Authorized source and expiration |
| [Hours and place corrections](10-places-and-logging.md#hours-and-place-corrections) | Explicit unknowns and a review queue | TypeScript and SQL agreement |
| [Compare nearby branches](10-places-and-logging.md#compare-nearby-places) | Local shortlist with directions | Stable branch identity and permission fallback |
| [More cities and dense maps](10-places-and-logging.md#larger-maps-and-new-cities) | One pilot region, bounded map reads | Source terms, spatial coverage and history pagination |
| [Quiet hours and reminder controls](10-places-and-logging.md#reminder-preferences-and-quiet-hours) | Narrow a previously selected alert window | Pending native runtime and consent |
| [Log a usual at a venue](10-places-and-logging.md#log-a-usual-from-a-venue) | Review one private preset and branch before posting | Pending orders, usuals and menu evidence |
| [Interrupted submission recovery](10-places-and-logging.md#interrupted-posts-and-drafts) | Reconcile uncertain writes before retry | Per-intent identity and attachment lifetime |
| [Private repeat logs](10-places-and-logging.md#private-log-audience) | Owner-only occasion with protected media | Decision on all read paths and old clients |

### Ranking and discovery

| Capability | First useful change | Dependency |
|---|---|---|
| [Shorter onboarding](12-ranking-experiments.md#a-shorter-first-session) | Fewer initial choices, keep private starters | Ability to resume, skip and find alternatives |
| [Close-pair review, drift, skip, swipe and haptics](12-ranking-experiments.md#fewer-questions-and-better-corrections) | User-initiated review with existing comparison actions | Separate visual input changes from placement changes |
| [Explanations and taste controls](12-ranking-experiments.md#explain-and-control-preferences) | Explain one reason with verifiable evidence | Optional contract for private questions and undo |
| [Stable variety](12-ranking-experiments.md#variety-without-random-churn) | Change one list-selection rule at a time | Visible impressions, local day and pending ordering |
| [Graph or contextual suggestions](12-ranking-experiments.md#test-one-new-signal-at-a-time) | Compare one input to the default engine | Time-correct evaluation, privacy and effective-mode checks |
| [Smaller responses and candidate retrieval](12-ranking-experiments.md#serve-the-same-list-with-less-data) | Separate exact serving from quality experiments | Revision control and parity tests |

### Catalog and creators

| Capability | First useful change | Dependency |
|---|---|---|
| [Aliases and coverage](11-catalog-and-creators.md#search-quality-and-missing-products) | A reviewed search fixture for common product variants | Canonical IDs and expected differences |
| [Duplicate review](11-catalog-and-creators.md#duplicate-review-and-corrections) | Show affected data before merging | Decision on conflicts and repair |
| [Photo-assisted lookup](11-catalog-and-creators.md#photo-assisted-lookup) | Review text before ordinary search | Local recognition or manual fallback |
| [Nutrition corrections and comparison](11-catalog-and-creators.md#nutrition-corrections-and-serving-comparisons) | Show provenance and comparable serving basis | Confirmed source and units |
| [Generic art and existing missing icons](11-catalog-and-creators.md#finish-generic-artwork-and-verify-automatic-icons) | Inspect inventory, human review, small approved pilot | Separate artwork, queue and release evidence |
| [Photo capture and cutouts](11-catalog-and-creators.md#better-source-photos-and-optional-cutouts) | Frame and crop before optional device processing | Device support and quality tests |
| [Icon regeneration](11-catalog-and-creators.md#regeneration-and-review) | Review an asset revision before generating a replacement | Attempt budget and reversible asset choice |
| [Creator credit and badges](11-catalog-and-creators.md#discovery-credit-collections-and-badges) | Private collection of accepted products | Decision on attribution and deletion |
| [Homemade drinks and recipes](11-catalog-and-creators.md#homemade-drinks-and-recipe-versions) | Versioned private recipe card | Decision on sharing and catalog eligibility |

### Trust, measurement and platform

| Capability | First useful change | Dependency |
|---|---|---|
| [Recovery reminders](13-operations-and-expansion.md#recovery-reminders-and-support) | Explain saved codes without automatic rotation | Existing username-only support |
| [Clear audience controls](13-operations-and-expansion.md#privacy-controls-and-account-lifecycle) | Explain the actual post and bookmark distinction | Confirmed behavior and disclosure |
| [Report receipts](13-operations-and-expansion.md#report-receipts-and-moderation) | Confirmation without reviewer details | Keep support, moderation and internal reports distinct |
| [Inbox summaries](13-operations-and-expansion.md#inbox-summaries-and-fewer-interruptions) | In-app summary before any new send | Consent, deduplication, expiry and access |
| [Founder measures](13-operations-and-expansion.md#dashboard-and-product-decisions) | One reconciled aggregate with coverage | Admin-only reads and owner-approved definitions |
| [Credits, subscriptions and placements](13-operations-and-expansion.md#credits-and-entitlements) | Non-transactional concept and cost review | Separate founder decisions, current privacy commitments |
| [Browser journeys and platform expansion](13-operations-and-expansion.md#browser-journeys-and-release-platforms) | One automated web journey and a device support matrix | Decision before taking on a new release platform |

## Infrastructure alongside features

- **More predictions or map results** — [payloads and caching](08-scaling-and-reliability.md#bound-recommendation-payloads), [map bounds and shelf counts](08-scaling-and-reliability.md#maps-reminders-and-gather), [graph job capacity](08-scaling-and-reliability.md#nightly-graph-capacity).
- **More posts or media** — [write amplification](08-scaling-and-reliability.md#ranking-writes-and-shared-summaries), [retry safety](08-scaling-and-reliability.md#reliable-retries-for-posts-and-rankings), [upload cleanup, worker limits and thumbnails](08-scaling-and-reliability.md#photos-and-workers).
- **More social traffic** — [complete follow and profile pages](08-scaling-and-reliability.md#complete-pages-and-fewer-requests), [Explore cost](08-scaling-and-reliability.md#feed-and-explore), [query refresh and offline behavior](08-scaling-and-reliability.md#app-responsiveness-and-reliability).
- **More releases** — [CI, compatibility and recovery](08-scaling-and-reliability.md#releases-and-recovery), [benchmark fixtures](BENCHMARKS.md), [release and troubleshooting guide](MAINTENANCE.md).

## Turn an idea into a small change

Choose one linked section and copy [the feature brief](07-delivery.md#copyable-feature-brief). Agree on a user outcome, visible failure state, reviewer and rollback. If a public issue exists, cite it. If the idea is new, leave it labeled as a proposal until the owners prioritize it. Keep [this guide current](MAINTENANCE.md#keep-the-playbook-current).

[Playbook](README.md) · [Engineering checks](07-delivery.md#checks-to-select-from) · [Troubleshooting](MAINTENANCE.md#diagnose-by-symptom)
