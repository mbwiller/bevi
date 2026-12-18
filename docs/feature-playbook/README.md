# Bevi feature playbook

**[Feature roadmap](ROADMAP.md)** · [Scaling and reliability](08-scaling-and-reliability.md) · [Maintenance and troubleshooting](MAINTENANCE.md) · [How to implement a change](07-delivery.md) · [Two worked examples](07-delivery.md#two-worked-examples)

[See the Gather app](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) · [Try Gather](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html) · [Explore all designs](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#gallery) · [Find a design’s source](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md)

[Design revisions and device checks](VERIFICATION.md) · [Infrastructure benchmarks and limits](BENCHMARKS.md)

**Snapshot taken 18 December 2026.** This guide covers the public issues and open pull requests visible on that date, the design branches, and proposed next steps from Bevi’s product and engineering notes. A feature can exist in source before the database, a web release or a phone build has it. Confirm each separately. Priorities below are recommendations for planning. No item here changes anyone’s assignment or approval status.

[![Gather’s real Expo Feed, Shelves and You screens using sample data](https://raw.githubusercontent.com/mbwiller/bevi/ui/gather/design/gather/preview.png)](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md)

## Find a feature quickly

Use [the roadmap](ROADMAP.md) for 38 areas of future work, including app improvements, backend dependencies, privacy decisions and platform options. Use [the public issue table](#public-issue-coverage) and [PR order](#open-work-in-dependency-order) to check what already exists. If a release fails, start with [the symptom table](MAINTENANCE.md#diagnose-by-symptom).

## Implementation guides

| Chapter | What it helps you do |
|---|---|
| [1. Gather, shelves, social and the design library](01-design-and-social.md) | Choose among the 61 variations, adopt one screen, protect history, share lists and compare tastes. |
| [2. Adding, ranking, quick logs, customization and usuals](02-logging-and-orders.md) | Follow one drink through creation, drafts, media, retries, order details and private presets. |
| [3. Map discovery, personal pins and nearby reminders](03-map-and-reminders.md) | Check branch identity, directions, local notifications, consent and background device behavior. |
| [4. Ranking, recommendations and evaluation](04-ranking-and-recommendations.md) | Trace scores and predictions. Compare alternatives without claiming accuracy from synthetic data. |
| [5. Search, catalog, icons, nutrition and the graph](05-catalog-and-media.md) | Handle duplicates, barcodes, image jobs, product coverage and source quality. |
| [6. Accounts, safety, measurement and release operations](06-accounts-and-operations.md) | Maintain onboarding, recovery, links, privacy, notifications, moderation and dashboard definitions. |
| [7. Implementation, testing, rollout and maintenance](07-delivery.md) | Start a branch, identify reviewers, test compatibility and record a release or rollback. |
| [8. Scaling and reliability](08-scaling-and-reliability.md) | Bound recommendation downloads, fix large-account paging, tune search, handle media and plan recovery. |
| [9. Shelves, friends and personal history](09-social-and-personal.md) | Pin shelves, collaborate on lists, choose drinks together, add recaps and improve social discovery. |
| [10. Places, orders and reliable logging](10-places-and-logging.md) | Handle menus, hours, larger maps, usuals at a venue, interrupted submissions and private logs. |
| [11. Catalog quality, images and creators](11-catalog-and-creators.md) | Review duplicates, improve photo lookup, verify icons and plan recipes, attribution and badges. |
| [12. Ranking and recommendation experiments](12-ranking-experiments.md) | Test first use, comparison shortcuts, explanations, variety, new signals and server-side scoring. |
| [13. Accounts, trust and expansion](13-operations-and-expansion.md) | Design privacy, moderation, reminders, dashboard measures, commercial decisions and platform support. |

Each guide separates existing behavior from pending PRs and unapproved experiments. Start with the chapter closest to the user’s action and finish with the [delivery checklist](07-delivery.md#checks-to-select-from).

## Choose the right starting point

| If you want to… | Start here | Current boundary |
|---|---|---|
| Change the app most people work on | [Main at 0b01fa3](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) · [open PRs](https://github.com/mbwiller/bevi/pulls) | Contract 3.27.0 and ranking 1.10.0 at the snapshot. Refresh both before coding. |
| Try the selected redesign in the app | [ui/gather](https://github.com/mbwiller/bevi/tree/ui/gather) · [integration guide](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) | App and design system only. Six themes, Automatic and Classic. Independent of the map and order stack. |
| Show the chosen concept without an app build | [prototype/gather](https://github.com/mbwiller/bevi/tree/prototype/gather/design/prototypes/gather) · [handoff](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/HANDOFF.md) | Standalone HTML with examples. Open the preview or download the HTML and open locally. |
| Borrow a layout, interaction or palette | [prototype/bevi-ui-explorations](https://github.com/mbwiller/bevi/tree/prototype/bevi-ui-explorations/design/prototypes/ui-explorations) · [design-by-design index](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md) | 60 numbered designs and alternate 31B. Keep demo data, voting and sample scoring out of runtime code. |
| Work on maps, nearby reminders, usuals, customization or personal recommendations | [Stack through #424](https://github.com/mbwiller/bevi/pull/424) · [pinned source](https://github.com/mbwiller/bevi/tree/3c469b3c1951438e5f4542655cb7bbbf9419b2fd) | 16 dependent PRs open at this snapshot. Review each against its immediate parent. |
| Work on share links | [#281](https://github.com/mbwiller/bevi/pull/281) · [iOS device checklist](../ios-device-checklist.md) | Separate iOS integration branch. Check capability, signing, website and installed build before enabling. |

## Recommended sequence

1. **Confirm the baseline.** Read the existing [rollout and deprecation ledger](../../DEVELOPMENT-ARJUN.md) sections 14–16. Check old-client compatibility, signed-out routes, recovery, private lists, photo cleanup and opt-in measurement on a local stack. Resolve gaps before inviting more users.
2. **Make repeats effortless.** Test a returning user from search to one repeat post, including undo and a slow network. Validate the customization fields and owner-only usuals in the open stack before adding another order shortcut.
3. **Make discovery useful in the moment.** Validate place identity, denied permission, empty menus and directions. Add personal signals. Treat background reminders as a separate, explicit iOS permission and device review.
4. **Measure relevance.** Compare the current ranking and recommendation approach to the pending changes. Start with deterministic tests. Require appropriate held-out data before any claim of improved user outcomes.
5. **Review design independently.** Gather can be tried now. Test the full branch or adopt individual pieces. Once the feature stack moves, repeat the combined checks for feed cards, lists, permissions and navigation.
6. **Run one product experiment at a time.** Define eligibility, a baseline, a comparison, a privacy boundary and a stop rule first. Prefer manual usability checks where there is no consented telemetry.

## Public issue coverage

All 12 public issues were listed as open at the snapshot. The first 11 have related code in the baseline. #392 is a design question with separate candidates. Inspect the merged [#365](https://github.com/mbwiller/bevi/pull/365) code and deployment evidence before deciding what remains. The longer guides below explain how to extend each area.

| Area | Code to inspect first | First behavior to verify |
|---|---|---|
| [#355](https://github.com/mbwiller/bevi/issues/355) Barcode and [#389](https://github.com/mbwiller/bevi/issues/389) catalog search | [Search](../../app/src/features/search) · [Bevs client](../../packages/api/src/bevs.ts) | A known code resolves once. An unknown one reaches creation without bypassing deduplication. Paging keeps previous results. |
| [#356](https://github.com/mbwiller/bevi/issues/356) Recommendation feedback | [For you](../../app/src/features/lists/RecommendedTab.tsx) · [recs client](../../packages/api/src/recs.ts) | Feedback affects the right user and item. A missing optional endpoint leaves a useful list. |
| [#357](https://github.com/mbwiller/bevi/issues/357) Personal search and [#358](https://github.com/mbwiller/bevi/issues/358) named lists | [Lists](../../app/src/features/lists) · [personal queries](../../packages/api/src/personalLists.ts) · [named lists](../../packages/api/src/namedLists.ts) | Find a result beyond page one. A revoked link stops working. |
| [#359](https://github.com/mbwiller/bevi/issues/359) Drafts | [Local drafts](../../app/src/features/drafts) | Reopen an unchanged rank without a discarded-changes prompt. A draft belongs to its creator. |
| [#360](https://github.com/mbwiller/bevi/issues/360) Taste comparison | [Comparison screen](../../app/src/features/profile/TasteComparisonScreen.tsx) | A blocked or restricted account cannot expose private or excluded drinks. |
| [#361](https://github.com/mbwiller/bevi/issues/361) Tasting history and [#405](https://github.com/mbwiller/bevi/pull/405)–[#407](https://github.com/mbwiller/bevi/pull/407) post photos | [Tastings](../../app/src/features/tastings) · [feed](../../app/src/features/feed) | Rank twice with different pictures. Keep one current score and two distinct posts on a capable backend. |
| [#362](https://github.com/mbwiller/bevi/issues/362) Account recovery | [Recovery function](../../supabase/functions/account-recovery) · [API](../../packages/api/src/recovery.ts) | A failed password update leaves a safe retry path. No email fallback is assumed. |
| [#363](https://github.com/mbwiller/bevi/issues/363) Error reports and [#393](https://github.com/mbwiller/bevi/issues/393) founders dashboard | [Diagnostics](../../app/src/features/error-reporting) · [usage](../../app/src/features/usage) · [dashboard](../../founders-dashboard) | Optional sends are off by default. Explain how server-side milestones differ from opt-in events. |
| [#392](https://github.com/mbwiller/bevi/issues/392) Density and visual clarity | [Gather candidate](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) · [design library](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md) | Compare compact and large-text flows against Classic. A design branch is a candidate for review. |

## Open work in dependency order

At the snapshot each PR in the sequence below was based on the preceding PR’s branch. [#409](https://github.com/mbwiller/bevi/pull/409) starts on main. Read the head and base again on GitHub before continuing a branch. [#281](https://github.com/mbwiller/bevi/pull/281) is separate and targets `integration/bev-27-ios`.

| PRs in order | What they introduce | Dependency to verify |
|---|---|---|
| [409](https://github.com/mbwiller/bevi/pull/409) → [410](https://github.com/mbwiller/bevi/pull/410) → [411](https://github.com/mbwiller/bevi/pull/411) | Interactive places, native TaskManager, optional nearby suggestions | Real device and native runtime for task support. Map browsing still works without location. |
| [412](https://github.com/mbwiller/bevi/pull/412) → [413](https://github.com/mbwiller/bevi/pull/413) → [414](https://github.com/mbwiller/bevi/pull/414) | Contract 3.28, customized orders and personal place signals | [Contract notes](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/DRINK-ORDERS.md), migrations 20261217000100 and 20261217000200, API fallbacks. |
| [415](https://github.com/mbwiller/bevi/pull/415) → [416](https://github.com/mbwiller/bevi/pull/416) → [417](https://github.com/mbwiller/bevi/pull/417) | Quick log, customization, private usuals | Repeat events leave placement unchanged. Check idempotency and owner access. |
| [418](https://github.com/mbwiller/bevi/pull/418) → [419](https://github.com/mbwiller/bevi/pull/419) | Personal pins, nearby Want to Try | Batch authorized menu evidence and keep notification opt-in separate. |
| [420](https://github.com/mbwiller/bevi/pull/420) → [421](https://github.com/mbwiller/bevi/pull/421) → [422](https://github.com/mbwiller/bevi/pull/422) | Ranking 1.11.0, contract 3.29 and private recommendation inputs | [Recommendation notes](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/PERSONAL-RECOMMENDATIONS.md), vectors and migration 20261217000300. |
| [423](https://github.com/mbwiller/bevi/pull/423) → [424](https://github.com/mbwiller/bevi/pull/424) | Near-previous re-ranking, suggested orders and optional feedback | Test different buckets, absent hints, missing backend support and invalidation. |

## A starting prompt for a new session

If the code checkout does not contain this directory, read the [published playbook](https://github.com/mbwiller/bevi/tree/docs/feature-playbook/docs/feature-playbook) alongside your code. From a Bevi clone you can also inspect the guide without switching branches.

```sh
git fetch origin refs/heads/docs/feature-playbook
git show FETCH_HEAD:docs/feature-playbook/ROADMAP.md
```

> Work only in mbwiller/bevi on the feature I name. Read ajit/README.md, AGENTS.md, the relevant lane instructions, and the corresponding chapter of docs/feature-playbook. Compare current main, issue, PR base and PR head. Confirm what already exists and what the selected change should accomplish. Use the roadmap for context. Keep real data access behind the shared contract. Implement only the named feature in the appropriate branch, add regression coverage, test old and new paths, and report exact results, review owners, rollout dependencies and unverified behavior. Keep main, hosted systems, external publishing and board status untouched unless separately authorized.

Read [Ajit’s setup](../../ajit/SETUP.md), [architecture](../../ajit/ARCHITECTURE.md), [repository rules](../../AGENTS.md), [app rules](../../app/CLAUDE.md) and [backend rules](../../supabase/CLAUDE.md) before editing. Historical [vision](../../vision.md) and [task notes](../../TASKS.md) help explain intent. The current code and live PR bases take precedence for implementation details.

This guide lives on [docs/feature-playbook](https://github.com/mbwiller/bevi/tree/docs/feature-playbook/docs/feature-playbook). Its relative links point to the checked-in baseline. Pinned GitHub links show code that was pending on 18 December. When a feature lands, update its source link, version, test evidence and rollout status in the same documentation pass. Never infer deployment from a merge.
