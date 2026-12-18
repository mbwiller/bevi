# Gather discovery and engagement

**[Review the combined app](https://github.com/mbwiller/bevi/tree/ui/gather-usage-choice)** on `ui/gather-usage-choice`. The ten changes build on [Gather at 7c35bdd5](https://github.com/mbwiller/bevi/commit/7c35bdd5377be21fe6b1cce6545f78883f5300b9), which includes the feature stack through #424, contract 3.29 and ranking 1.11. This checkout defaults to Gather. Switch to Classic Bevi in **Settings → Appearance** to check both layouts. No new native dependencies in these ten changes. The [underlying app](GATHER.md#check-out-the-implementation) still needs a compatible binary.

[![Taste summary, first feed and nearby drinks in the exported Gather app](../design/gather/discovery.png)](../design/gather/discovery.png)

[![Barcode miss, matching the product to an existing drink, and confirming a menu correction](../design/gather/corrections.png)](../design/gather/corrections.png)

These are screenshots of the exported Bevi app at 393 × 852. Accounts, scores, locations, package matches and menus are synthetic. Use them to check layout and copy. They provide no evidence for approving a real correction.

## Review order

The base of each PR is the immediately preceding branch. Review each diff against that base. None targets production. The table orders Git history. See [selective adoption](#selective-adoption) for runtime dependencies.

| Review | Branch | Base | Scope and reviewer |
| --- | --- | --- | --- |
| [#425](https://github.com/mbwiller/bevi/pull/425/files) | `contract/gather-discovery` | `integration/gather` | 3.30 contract and [plan](../shared/DISCOVERY.md) · Arjun and Matt |
| [#426](https://github.com/mbwiller/bevi/pull/426/files) | `be/gather-engagement` | `contract/gather-discovery` | 6 · Engagement RPC and reader · Arjun |
| [#427](https://github.com/mbwiller/bevi/pull/427/files) | `chore/gather-founder-metrics` | `be/gather-engagement` | 6 · Founder dashboard · confirm joint ownership |
| [#428](https://github.com/mbwiller/bevi/pull/428/files) | `be/gather-predictions` | `chore/gather-founder-metrics` | 3 · Server predictions and fallback · Arjun |
| [#429](https://github.com/mbwiller/bevi/pull/429/files) | `be/gather-catalog-quality` | `be/gather-predictions` | 5 · Retail aliases and human review queue · Arjun |
| [#430](https://github.com/mbwiller/bevi/pull/430/files) | `be/gather-nearby` | `be/gather-catalog-quality` | 4, 5 · Local matches, evidence, suggestions client · Arjun |
| [#431](https://github.com/mbwiller/bevi/pull/431/files) | `ui/gather-first-session` | `be/gather-nearby` | 2 · Starter quiz, summary and first feed · Matt |
| [#432](https://github.com/mbwiller/bevi/pull/432/files) | `ui/gather-local-picks` | `ui/gather-first-session` | 4 · Protected nearby screen, entry points · Matt |
| [#433](https://github.com/mbwiller/bevi/pull/433/files) | `ui/gather-corrections` | `ui/gather-local-picks` | 5 · Scanner and branch corrections, handoff · Matt |
| [#434](https://github.com/mbwiller/bevi/pull/434/files) | `ui/gather-usage-choice` | `ui/gather-corrections` | 6 · Optional device setting in profile setup, durable opt-in · Matt |

## Try the combined code

Use a Bevi clone with Node 22 and a new worktree. Read [the lane instructions](../ajit/README.md) and [development setup](../ajit/SETUP.md) first.

```sh
git fetch origin
git worktree add -b review/gather-discovery ../bevi-gather-discovery origin/ui/gather-usage-choice
cd ../bevi-gather-discovery
git diff --stat 7c35bdd5377be21fe6b1cce6545f78883f5300b9 HEAD
npm ci
(cd app && ../node_modules/.bin/expo customize tsconfig.json)
npm run typecheck
npm test -w app -- --runInBand --watchman=false 'Starter|FirstPicks|LocalPicks|CatalogCorrection|ScanBevScreen|localDiscovery|catalogReview|features/usage/__tests__|onboarding.test.tsx'
```

For a walkthrough, start a disposable local Supabase project with the migrations below. Configure the ignored local app environment using [the example](.env.example), then run `npm start -w app -- --web`. Use synthetic test accounts for every write.

1. **New account.** Search during the starter quiz, choose a drink, complete the comparison and return to the original prompts. Verify a second account sees no quiz posts. Finish with several ratings and save one of up to five suggestions. Verify the bookmark in Want to Try. Finish onboarding without following anyone and check that the zero-follow feed still has useful entry points. Popular suggestions should be labeled.
2. **Nearby.** Open **Map → Discover → Find a drink nearby**. Choose a starting place without GPS. Check the displayed branch, distance, menu date, chain label, friends and saved state. Test the same path after denying location. Try the filters and a branch with no known stock information. Directions should pass only the destination. Check that a blocked person's activity never supplies a reason.
3. **Correction.** In branch details choose **Suggest a correction**. Back out and check the queue is unchanged. Submit on a known branch, verify one pending record, and confirm the public menu remains unchanged. Repeat with an unknown valid retail code and **Match an existing drink**. Existing lookup and creation still work with corrections disabled.
4. **Predictions.** Compare a fixed viewer, local day and snapshot on both paths. Check ordering, scores, evidence, hidden results, confidence and order hints. Change accounts and edit a rating. Test a missing function before enabling server scoring.
5. **Founders.** Compare the new overview with the [metric definitions](../founders-dashboard/README.md). Check an empty cohort, a fully observed one, internal accounts excluded, and an older API. Keep usage sharing off by default. A missing observation is different from a measured zero.

### Confirm the opt-in boundary

Use two clean device profiles with different synthetic accounts. The [usage queue](src/features/usage/README.md) applies the same preference to all accounts on the device.

- On the first, open **Optional usage sharing** below **Continue** in profile setup. Leave it off. Complete setup and rank a drink. Verify there are no calls to `record_usage_events`. Account milestones and recommendation records have their own existing rules in [Privacy](public/privacy.md).
- On the second, deliberately turn sharing on. Save the profile, choose a category, make private starter rankings and finish. Submit a **new** ranking afterward. Inspect the events in the local database. The `onboarding` steps should include `profile`, `picks` and `complete`. Only the successful `ranking_submit` **after** completion qualifies as voluntary. A re-rank or repeat log does not qualify. The cohort needs a first-week completion, seven days of follow-up and seven days for late delivery. Use the [SQL fixtures](../supabase/tests/80_gather_engagement.test.sql) for mature examples.
- Turn sharing off in **Settings → Usage sharing**, reload and repeat. Queued events clear. Future activity should produce no further usage requests. A pending or failed opt-in must never collect. If the device cannot save an opt-out or remove the old preference, sharing stops for that session and the screen offers a retry. Verify persistence before restarting.
- If you skip #434, the reporting changes still work. Clean installs cannot volunteer a setup observation through Settings until after onboarding, so that cohort may be empty. Enabling later never reconstructs earlier activity. Interpret all voluntary rates as rates among eligible observed accounts.

## Selective adoption

Release each part only after review on the destination. If the destination is still at contract 3.27, see [the earlier feature dependencies](GATHER.md#features-already-in-the-base) first. Never import the full history from the combined branch to get one feature. Gather's visual default is independent of these changes.

- Start with #425 and reconcile the next unused contract minor on the destination. Keep features optional. Preserve the installed-client minimums and the existing ranking math.
- #426 and #427 can move as an analytics pair independently of the app. They need the existing founders report, usage facts and recommendation outcomes. No new tracking is needed.
- #428 depends on the matching prediction snapshot, ranking engine and order signals. Keep the local fallback. Retest against the exact engine version being shipped.
- #429 needs the canonical retail-code helper, catalog seeds and existing scan and creation paths. #430 needs both #425 and #429 for the complete read and write client. It also uses branch menus, the visible locations view, venue hours helpers, catalog flavor profiles and recommendation hides from the base.
- #431 needs the feature base's onboarding, recommendations, impression logging and feed. Adapt the two feed headers if the target uses only Classic. #432 reuses its rows and view tracking. #433 reuses the picker from #431, the local menu presentation from #432 and the supported backend in #429 and #430.
- #434 uses the existing usage queue, onboarding profile and settings screen. It can move without the visual changes or new migrations. When taking it alone, apply its app changes without the Gather handoffs or generated files, retain the destination’s other privacy disclosures and regenerate both mirrors. Keep the default off and the optional control outside the profile submit logic.
- Regenerate the component index and privacy mirror from source after resolving UI conflicts. Preserve other routes under `Stack.Protected`, the shared query keys and the existing cache invalidations for saves, ratings, blocking and alcohol eligibility.

For each approved change, make a **new** transfer branch from the appropriate destination or its previous reviewed dependency. Record the reviewed head SHAs before the original PR branches are deleted or retargeted. The example below ports the first change on a compatible base with an unused worktree and branch name.

```sh
git fetch origin
git worktree add -b contract/port-discovery ../bevi-port-discovery origin/integration/gather
cd ../bevi-port-discovery
parent=$(git rev-parse origin/integration/gather)
child=$(git rev-parse origin/contract/gather-discovery)
git diff --stat "$parent...$child"
patch=$(mktemp)
git diff --binary "$parent...$child" > "$patch"
git apply --3way --index "$patch"
git diff --cached --check
git diff --cached --stat
```

Repeat with the actual reviewed parent and child for each row. When refs have moved, use the saved commit IDs. Resolve conflicts in the destination worktree, inspect the staged diff, and keep each lane in its own PR. Check for migration timestamp collisions and verify all prerequisites before the first application. Never renumber an applied migration. Recheck the full suite and rehearse a clean database reset before a production decision.

### Rehearsal on Classic

The rehearsal used the feature base [3c469b3c](https://github.com/mbwiller/bevi/commit/3c469b3c1951438e5f4542655cb7bbbf9419b2fd), before the Gather interface. This is a compatibility check for a destination with the dependencies through #424. The original December 18 main baseline, 0b01fa37, lacks those dependencies.

1. #425–430 applied as six parent-relative changes without UI edits. The engagement pair and scoring also applied independently with #425. Taking only #425, #429 and #430 required resolving one inventory edit in `supabase/tests/41_blocks_and_reports.test.sql`. Keep the destination helper list and add `retail_code` and `review_catalog_suggestion`. Include `gather_engagement_period` only when taking #426 too. Never disable the inventory assertion.
2. Apply each UI change in order. On Classic, exclude `app/GATHER*.md`, `design/gather/*`, `app/src/features/bug-report/componentFiles.generated.ts` and `app/src/features/feed/FeedScreen.tsx` from the automatic patch. Add a `--exclude='<path>'` argument for each pattern to `git apply`. Keep the destination's own handoff and theme settings.
3. Port [the feed logic](src/features/feed/FeedScreen.tsx) by hand. Preserve Classic’s `useFeed()`, `useFeedPostActions()`, `Header`, segmented control and post handling. Take the pick row type, callbacks, `useFirstPicks`, actual-view handling, list anchoring and follow prompt from #431. On Classic, `showPicks` requires the Feed segment, zero follows and a completed, successful feed read. Drop the Gather-only person selection check. On refresh include `feed.refetch()`, `stats.refetch()` and the conditional picks refresh. Keep the first-session introduction and add the #432 nearby button above it in Classic’s header. Skip the story, people strip and theme controls.
4. Regenerate the index with `npm run gen:components -w app` and check the privacy mirror. Retest starter, first feed, Explore, nearby, scanner and branch review. The two list-order tests cover both an asynchronous summary and an established user's feed. Verify the actual screen in the web export too. When recommendations arrive, the heading and first pick must stay on-screen.
5. Nearby allows 750 ms for the first prediction before loading listings independently. A slower answer can add scores to the same results without another location query. Pull to refresh to re-evaluate menu order. A new area, background transition or account change must not inherit the previous location.

## Database and function order

Use only a disposable local stack for development. The backend owner controls production rollout. Check [server scoring](../supabase/functions/serve-predictions/README.md) and [catalog review](../scripts/catalog/QUALITY.md) for detailed verification and rollback. All four migrations have a five-second lock timeout. Config column changes require brief exclusive locks on the singleton, so retry a timed-out migration in a quieter window after checking its state.

| Migration | Check after application | Pause or fallback |
| --- | --- | --- |
| `20261218000100_gather_engagement.sql` | Run pgTAP 80 and compare the report as an admin and a regular user. Inspect the denominators and previous period. | Revert the dashboard and reader to the existing report. Its schema remains intact. |
| `20261218000200_served_predictions.sql` | Run pgTAP 81. The new server switch starts off. Serve the function locally and check parity before enabling it in the test database. | Set `server_predictions_enabled=false` in the singleton `public.app_config`. Keep the snapshot RPC available. |
| `20261218000300_catalog_quality.sql` | Run pgTAP 82. Verify alias counts, lookup and queue access. Assign a reviewer before accepting submissions. | The migration enables `catalog_suggestions_enabled` on the existing config row. Set it false to pause submissions. Existing aliases remain readable. |
| `20261218000400_local_picks.sql` | Run pgTAP 83 and verify one real curated branch in the local seed if available. Test an empty area. | The migration enables `local_picks_enabled` on the existing row. Set it false to hide nearby entry points and suppress evidence reads. The map and search remain usable. |

Missing capabilities hide the optional controls. Missing read RPCs degrade through the API. Unsupported writes must show an error without confirming success. Reverting the app alone does not retract submitted corrections or remove approved aliases. Never discard production data as a rollback.

## Release checks and limits

```sh
npm run typecheck
npm test -w packages/api
npm test -w packages/ranking
npm run bundle:smoke -w packages/ranking
npm run vectors -w packages/ranking -- --check
npm test -w founders-dashboard
npm run test:scripts
node --experimental-strip-types --test shared/test/*.test.mjs
npm run catalog:validate
npm run catalog:migration -- --check
npm run vectors:pgtap -- --check
node app/scripts/gen-privacy-text.mjs --check
npm run gen:components -w app
npm test -w app -- --runInBand --watchman=false
git diff --check
```

With local Supabase, Docker and Deno, use a disposable database. Reset destroys the local data. Run the live API tests with that stack's local configuration as in [backend CI](../.github/workflows/backend.yml). The workflow’s old-backend job is pinned to [contract 3.16](https://github.com/mbwiller/bevi/commit/a2bed9908ba6300a775bf5f153d9d0bbda2e693a). Its name refers to a historical main. Rehearse the actual release baseline separately with the candidate client and matching capability expectations.

```sh
supabase db reset && supabase test db
deno check supabase/functions/*/index.ts
deno test --allow-net --allow-env supabase/functions/
```

Before shipping, use an actual phone for map provider handoff, permission denial, keyboard, scrolling, dismissal, scanning and background transitions. Recheck performance with representative data and the actual function deployment. The worker limits response size and warm reads. It still computes from the full authorized snapshot on a cold miss. Caffeine and branch hours can be unknown. Listings cannot establish live stock. Reviewers must verify reported websites manually. Successful repeat-log time measures the save request, excluding time spent deciding. Keep small and unobserved samples visible to the founders.
