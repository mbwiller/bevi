# Gather with Bevi’s feature PRs

**[Discovery and engagement follow-up](GATHER-DISCOVERY.md)** · The [combined evaluation branch](https://github.com/mbwiller/bevi/tree/ui/gather-usage-choice) includes the later onboarding, serving, nearby, catalog, dashboard and optional usage sharing PRs. For those changes, use its checkout and transfer instructions. The walkthrough below describes the underlying Gather integration.

[Review branch](https://github.com/mbwiller/bevi/tree/integration/gather) · [Gather changes only](https://github.com/mbwiller/bevi/compare/3c469b3c1951438e5f4542655cb7bbbf9419b2fd...integration/gather) · [Transfer instructions](#adoption-and-rollback) · [Verification](#verification-record) · [Theme picker](../design/gather/appearance.png)

**This is the Expo app on `integration/gather`.** Gather is the default on this branch. Open **Settings → Appearance → Classic Bevi** to compare the two layouts on the same account and feature set. The branch is for evaluation and carries unmerged feature work. Keep release and production decisions separate.

[![Gather in the exported Bevi app, showing Feed, Shelves and the personal rankings chart in You](../design/gather/preview.png)](../design/gather/preview.png)

[![Quick log in Rank, the selected venue with Directions, and an order suggestion in the ranking composer](../design/gather/actions.png)](../design/gather/actions.png)

These are screenshots from the integrated web export at 393 × 852 with synthetic accounts, posts, venues and scores. The middle screen above shows the web fallback without a Google Maps key. Both the map and list use the same branch details. [Photo credits](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/README.md#credits)

## Which branch to use

| Goal | Starting point |
|---|---|
| Test Gather with interactive maps, drink orders, nearby reminders and personalized rankings | [`integration/gather`](https://github.com/mbwiller/bevi/tree/integration/gather) at the commit under review. The feature base is [#424 at 3c469b3c](https://github.com/mbwiller/bevi/commit/3c469b3c1951438e5f4542655cb7bbbf9419b2fd). |
| Evaluate the smaller UI on the December 18 main baseline without the pending features | [`ui/gather`](https://github.com/mbwiller/bevi/tree/ui/gather) at [c647bb9e](https://github.com/mbwiller/bevi/commit/c647bb9efc49353c5afcf078cc1c4d4c6e00fab7). Its base is [0b01fa37](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) with contract 3.27 and ranking 1.10. |
| Compare visual ideas without an account | [Interactive reference](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html) · [Reference handoff](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/HANDOFF.md) · [Other designs](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md). Keep the HTML demos, their scoring, sample content and voting code out of the app. |
| Plan follow-up work | [Feature and maintenance playbook](https://github.com/mbwiller/bevi/tree/docs/feature-playbook/docs/feature-playbook). The combined verification below supersedes the earlier separate-branch test results for this review. |

## Five-minute walkthrough

1. On **Feed**, tap the sparkle icon. Try a light palette and Midnight. Filter by an author. Open a photo, advance to another post and check the order and reply target.
2. Tap a post’s place. Check the specific branch and its **Directions** action. In **Map**, try You, Friends, Discover, the list, and a cluster if available.
3. In **Shelves**, open Café → See rankings in You. Pick a bar and open the highlighted drink. Check that re-ranking is distinct from logging a separate visit. Tap your name in **You** for the full profile.
4. From **Shelves → My usuals**, log a saved preparation and use Undo. **Shelves → For you** opens personalized recommendations. A new account needs rankings first. Drink orders and hints appear only when supported and enough evidence exists.
5. Use **Rank** to search for any drink or add one. Compare, customize, and try Skip caption. Check the result in **You → My posts**. Use an isolated test account for writes.
6. Switch to Classic, relaunch and return to Gather from Settings. Both layouts use the same account, rankings, posts and places.

## Continue in a new agent session

> In mbwiller/bevi, read ajit/README.md, AGENTS.md, app/CLAUDE.md and app/GATHER.md. Use a new worktree from origin/integration/gather. Compare against the fixed feature base 3c469b3c1951438e5f4542655cb7bbbf9419b2fd to isolate Gather. Preserve protected routes, reminder registration, private usuals, post-specific orders and place links, capability checks, the shared ranking engine and Classic. Regenerate design outputs if changed, rebuild the component index, run the checks here, and report the device and live-provider gaps. Keep main, open PRs, hosted services and the source branches untouched.

## Check out the implementation

Start from a Bevi clone using Node 22. Choose unused sibling directory and local branch names. A shallow clone must contain the base commit to inspect the complete diff.

```sh
git fetch origin refs/heads/integration/gather:refs/remotes/origin/integration/gather
git worktree add -b review/gather-integrated ../bevi-gather-review origin/integration/gather
cd ../bevi-gather-review
git rev-parse HEAD
git diff --stat 3c469b3c1951438e5f4542655cb7bbbf9419b2fd HEAD
npm ci
(cd app && ../node_modules/.bin/expo customize tsconfig.json)
npm test -w app -- --runInBand --watchman=false features/gather
```

Jest uses Bevi’s test double. For an interactive session follow [local setup](../ajit/SETUP.md) and [the example variable names](.env.example) for an ignored `app/.env.local` in this worktree. Point it at a disposable local Supabase stack with this branch’s migrations. Run `npm start -w app -- --web` from the root. Keep credentials and generated native projects out of Git.

**Maps** use Apple Maps via `react-native-maps` on iOS. Web needs `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` and `EXPO_PUBLIC_GOOGLE_MAP_ID` for the real Google surface. Use an authorized referrer and map ID with Advanced Markers. The demo map ID is local only. If configuration or loading fails, tap a place in the fallback list for directions. A website button requires a usable venue URL. The Google Maps handoff uses branch coordinates.

**iOS** needs a development binary compatible with the feature base, including `expo-task-manager` and the background location configuration from #410 and #411. Build locally with Xcode using `cd app && npx expo run:ios` on a configured Mac. An older binary lacking the module needs a rebuild before loading this code. Use an actual phone for geofences and local notifications. Declining background access must leave ordinary map browsing usable. The Gather changes themselves add no native dependency.

## Features already in the base

| PRs | Included behavior | Verification to preserve |
|---|---|---|
| [#409](https://github.com/mbwiller/bevi/pull/409) | Interactive places, branch sheet, search, clusters, directions and list fallback | A place on a historical post opens the exact branch even without a current pin. Changing palette refreshes markers in place. |
| [#410](https://github.com/mbwiller/bevi/pull/410) and [#411](https://github.com/mbwiller/bevi/pull/411) | Native task manager, opt-in nearby reminders | Keep the [task import](src/app/_layout.tsx) before UI startup and the [web stub](src/features/notifications/nearby/task.web.ts). Test with permission denied and with explicit opt-in. |
| [#412](https://github.com/mbwiller/bevi/pull/412), [#413](https://github.com/mbwiller/bevi/pull/413), [#414](https://github.com/mbwiller/bevi/pull/414) | [Contract 3.28](../shared/DRINK-ORDERS.md), order storage, private usuals and place data | Preserve the original API capability flags. Older backends omit unsupported options. Never silently drop an order to retry a write. |
| [#415](https://github.com/mbwiller/bevi/pull/415), [#416](https://github.com/mbwiller/bevi/pull/416), [#417](https://github.com/mbwiller/bevi/pull/417) | [Quick log, customization and saved orders](src/features/tastings/README.md) | Keep orders separate from captions and from catalog identity. A quick log creates a post at the current score. Its undo removes only that post. |
| [#418](https://github.com/mbwiller/bevi/pull/418) and [#419](https://github.com/mbwiller/bevi/pull/419) | Personal map pins and nearby Want to Try | Preserve age and visibility checks, permission prompts, and the shared reminder limit. |
| [#420](https://github.com/mbwiller/bevi/pull/420), [#421](https://github.com/mbwiller/bevi/pull/421), [#422](https://github.com/mbwiller/bevi/pull/422) | Ranking 1.11.0, [contract 3.29.0](../shared/PERSONAL-RECOMMENDATIONS.md), recommendation inputs and feedback | Ranking, confidence and reasons come from the shared engine. Public scores and private taste signals stay distinct. |
| [#423](https://github.com/mbwiller/bevi/pull/423) and [#424](https://github.com/mbwiller/bevi/pull/424) | Re-ranking near a prior position, taste prompts and suggested preparations | Check a changed bucket, a re-rank, a skipped suggestion, an applied order and private feedback. |

The base carries migrations [drink orders](../supabase/migrations/20261217000100_drink_orders.sql), [place signals](../supabase/migrations/20261217000200_personal_place_signals.sql) and [personal recommendations](../supabase/migrations/20261217000300_personal_recommendations.sql). Backend rollout belongs to their own reviews. The Gather patch changes only `app/` and `design/`. The separate [#281](https://github.com/mbwiller/bevi/pull/281) associated-domains draft is outside this feature chain.

## Appearance and fallback

- Open **Settings → Appearance**. Automatic uses Chai in light mode and Midnight in dark mode. Pick Chai, Matcha, Blueberry, Hibiscus, Ube or Midnight to stay on one palette. **Classic Bevi** restores the previous layout and default light/dark colors on this device.
- `src/theme/Appearance.tsx` owns the preference. Only the choice ID is stored in AsyncStorage under `bevi.appearance.v1`. An unknown preference falls back to the default. Late reads cannot undo a tap. The app remains usable if storage fails.
- `src/app/_layout.tsx` mounts the provider around the existing app without changing the session guard, routes or status bar rules. `src/theme/index.ts` maps the palette to standard app tokens. Outside that provider, isolated components still render their Classic baseline.
- Edit [the palette source](../design/system/src/gather.json), rebuild `design/system` and mirror `project/gather.json` to `app/src/theme/gather.json`. The Gather tests check parity and label contrast. Existing base tokens and score math are unchanged.

## Adoption and rollback

**Choose the base first.** If the team wants Gather before the feature PRs, review [the smaller UI branch](https://github.com/mbwiller/bevi/compare/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16...ui/gather) against the then-current app. If all 16 PRs have landed, follow the procedure below. If only some have landed, start with the closer implementation and explicitly port each dependency that exists. For example, `useUsuals` needs #417 and the pin changes need #409. A successful text patch alone cannot prove API compatibility.

**Do not merge the entire integration branch directly into main.** Its history includes every pending feature PR. This matters even when the maintainers have already squash-merged some of those PRs under different SHAs. Always take the UI changes relative to `3c469b3c`, the original feature base. Keep that base fixed even if the PR branches later move.

**What was verified against the original main.** The separate `ui/gather` patch applied to `0b01fa37` and reproduced its exact tree. In a second dry run the full integration patch did not apply to that older base. The differing files were `FeedPostItem.tsx`, `BevdCanvas.tsx` and `componentFiles.generated.ts`. The order and usuals modules also come from the feature PRs. Keep these two paths distinct.

### Rehearse a transfer

Use a fresh worktree and a unique local branch. Start from the repository root. These commands fetch refs and check the patch without editing the destination files.

```sh
git fetch origin refs/heads/main:refs/remotes/origin/main
git fetch origin refs/heads/integration/gather:refs/remotes/origin/integration/gather
base=3c469b3c1951438e5f4542655cb7bbbf9419b2fd
tip=$(git rev-parse origin/integration/gather)
git merge-base --is-ancestor "$base" "$tip"
git diff --stat "$base" "$tip"
git diff --exit-code "$base" "$tip" -- . ':(exclude)app/' ':(exclude)design/'
patch=$(mktemp)
git diff --binary --full-index "$base" "$tip" -- app design > "$patch"
git worktree add -b review/gather-adoption ../bevi-gather-adoption origin/main
cd ../bevi-gather-adoption
git apply --check "$patch"
```

Stop on an error. If the base is missing in a shallow checkout, fetch sufficient history for `integration/gather`. If the scope check shows other directories, review those changes separately. If `main` has moved and the dry run conflicts, reconcile the changed screens in the review worktree. Keep current protected routes, session handling, notification registration, post IDs, order details, gates and newer app actions. Regenerate generated files from source. Do not overwrite newer code with whole directories.

### Stage only after the team chooses Gather

In the same shell, on `review/gather-adoption` with a clean index, after the checks above succeed, stage the reviewed patch. This gives maintainers a single, separately reversible UI change even if the prerequisites landed via squash merges.

```sh
git apply --index "$patch"
git diff --cached --check
git diff --cached --stat
npm ci
(cd app && ../node_modules/.bin/expo customize tsconfig.json)
npm run gen:components -w app
git diff --exit-code
npm run typecheck
npm test -w app -- --runInBand --watchman=false
```

Review the staged diff, [verify the builds](#maintenance-and-verification) and run the device checklist. For a future adoption PR, record the exact tip and base, request Matt’s app/design review, and keep any contract or backend rollout with Arjun and the corresponding feature PRs. Only the designated maintainers decide whether to release.

**Fallback.** Settings → Appearance → Classic Bevi changes only this device. To ship Classic by default for fresh installations, change `DEFAULT_APPEARANCE` in [Appearance](src/theme/Appearance.tsx) and update the default-choice tests. Existing preferences still win. For a full UI rollback, revert the separately reviewed UI commit on a new branch, retest and submit for review. Leave independently landed data and native changes intact. Preserve the [client wrapper fix](https://github.com/mbwiller/bevi/commit/856d202d) if the destination still uses async My usuals. It can be reviewed and landed independently before the design. If already present, exclude those two files from the UI patch after checking that the fix and regression test are equivalent.

### Where to make changes

| Area | Commits on this branch | Keep together |
|---|---|---|
| Design and themes | [9ed11d56](https://github.com/mbwiller/bevi/commit/9ed11d56), [932bd747](https://github.com/mbwiller/bevi/commit/932bd747), [6113e5bb](https://github.com/mbwiller/bevi/commit/6113e5bb) | Token source and mirror, the appearance provider, settings, picker and five tab destinations |
| Social feed | [bd43b3d9](https://github.com/mbwiller/bevi/commit/bd43b3d9), [8fff7b17](https://github.com/mbwiller/bevi/commit/8fff7b17) | The post card, author filter, photo viewer, event-based reply and original place link |
| Shelves and You | [8e3516c1](https://github.com/mbwiller/bevi/commit/8e3516c1), [567e32f2](https://github.com/mbwiller/bevi/commit/567e32f2), [8fff7b17](https://github.com/mbwiller/bevi/commit/8fff7b17) | Shelf membership and filters, chart, cutout image support, quick paths to For you and My usuals, profile and activity |
| Native map | [30ceb67c](https://github.com/mbwiller/bevi/commit/30ceb67c) | Include the resolved palette ID in the frozen marker and cluster keys. Keep the map mounted through color changes. |
| API wrapper | [856d202d](https://github.com/mbwiller/bevi/commit/856d202d) | An async helper returning an API object probes the optional `then` property. A missing cache entry must return the underlying value safely. Keep the production wrapper regression test. |

Use the final files at the tested tip when extracting individual screens. The commit links explain their history. Some early versions used different component names and an older handoff.

## Screen and data map

Paths below are relative to `app/`. The visible labels come from [TabBar](src/components/TabBar.tsx). The original five route IDs remain stable for links, redirects, back navigation and a switch to Classic.

| User action | Start here | Keep working |
|---|---|---|
| Feed → Everyone, Explore or a person | [FeedScreen](src/features/feed/FeedScreen.tsx) · [FeedPeople](src/features/gather/FeedPeople.tsx) · [feed hooks](src/api/hooks/feed.ts) | `/feed` and `?segment=explore`. Everyone uses the caller’s feed. The strip shows up to 18 distinct authors in first-seen order from loaded pages. A selected person loads their permitted timeline. Explore keeps its own cursor, read-only cards and Follow action. Period picks live in Explore and the empty feed. |
| Open a photo, like or reply | [FeedPost](src/components/FeedPost.tsx) · [FeedPostItem](src/features/feed/FeedPostItem.tsx) · [PhotoStories](src/features/gather/PhotoStories.tsx) · [actions](src/features/feed/useFeedPostActions.tsx) | Use the event ID for comments, likes and post actions. Use the post’s own tasting snapshot for its photos and preparation. A Bev ID alone cannot identify a re-rank. The viewer steps through loaded photos and waits for `Sheet.onClosed` before opening comments on that event. A person in the top strip filters posts. A post avatar opens the profile. Stories do not expire or create extra records. |
| Shelves → My shelves | [Lists route](src/app/%28tabs%29/lists/index.tsx) · [Shelves](src/features/gather/Shelves.tsx) · [ShelfCard](src/features/gather/ShelfCard.tsx) · [BevImage](src/components/BevImage.tsx) | `/lists`, `/lists?tab=shelves&shelf=cafe`. Tap a shelf title for the collection or a drink for detail. The preview shows up to three drinks. The leading plus creates a named list. The list icon reaches the previous Lists surface. For you opens recommendations. My usuals opens the protected order manager only where supported. |
| Saved items, recommendations and custom lists | [useShelves](src/features/gather/useShelves.ts) · [NamedListsScreen](src/features/lists/NamedListsScreen.tsx) · [WantToTryTab](src/features/lists/WantToTryTab.tsx) | `?tab=saved` opens the searchable Want to Try pane. The old `bevd`, `want`, `recommended` and `top` links still work. New goes to `/lists/named`. Edit goes to `/list/[id]` with existing list permissions. |
| Rank any drink | [Search](src/features/search/SearchScreen.tsx) · [creation](src/features/create-bev/CreateBevWizard.tsx) · [ranking](src/features/ranking/RankFlow.tsx) | `/add` retains catalog and people search, barcode scanning and **Can’t find it? Add a new Bev**. Keep duplicate checks, real comparisons, draft recovery, photo capability checks, undo and conflict handling. [Quick log](src/features/tastings/QuickLogRail.tsx) leads with current usuals and recent rankings. Keep [taste prompts](src/features/recommendations/TasteFeedbackPrompt.tsx) optional. |
| Map | [Map route](src/app/%28tabs%29/map/index.tsx) · [places screen](src/features/places/BevdMapScreen.tsx) · [native map](src/features/places/BevdCanvas.tsx) · [web map](src/features/places/BevdCanvas.web.tsx) · [fallback list](src/features/places/BevdPlaceList.tsx) · [branch actions](src/features/places/PlaceActions.tsx) | `/map` accepts `venue`, `scope` and `post`. Keep the exact event ID so an old visit can be resolved even when the current ranking has no pin. Confirm the [directions destination](src/features/places/placeLinks.ts) and [location permissions](src/features/notifications/nearby/NearbySetting.tsx). |
| You → Rankings | [Profile route](src/app/%28tabs%29/profile/index.tsx) · [You](src/features/gather/You.tsx) · [GatherRankings](src/features/gather/GatherRankings.tsx) · [ScoreChart](src/features/gather/ScoreChart.tsx) | `/profile?tab=rankings&shelf=cafe`. A row selects a group of six and brings the chart back into view. A bar changes selection. The highlighted readout opens `/bev/[id]`. The count is `stats.bevdCount`. |
| You → My posts or full profile | [ActivityList](src/features/profile/ActivityList.tsx) · [Settings](src/app/settings/index.tsx) | `?tab=posts` uses the existing self activity list. Open your identity for `?tab=activity` or `?tab=taste`, edit/share, followers and stats. Other people’s profiles stay separate. Settings remains reachable in either layout. |

### Data invariants and common mistakes

- **Historical post vs current ranking** · A post displays its historical note and score. A later re-rank may change the chart and leave that post intact. Keep the existing separate delete-post and remove-ranking actions. A post photo can coexist with a catalog icon. Do not substitute a catalog image for someone’s uploaded photo in the story viewer.
- **Shelf membership** · [shelfModel.ts](src/features/gather/shelfModel.ts) groups by the existing category taxonomy. Alcohol requires `canSeeAlcohol === true`. Unknown categories stay hidden. Soda includes diet soda. Café includes coffee and tea. More drinks includes boba, milk and other allowed categories. Changing these groupings should be one mapping change with a test for every category and a restricted account.
- **Counts and scores** · `useMyRankings({ sort: 'score', limit: 50 })` and `useWantToTry()` are paged. Deduplicate by Bev ID. A ranking takes precedence over a bookmark. Until the remaining pages arrive, show provisional counts and **Load more drinks**. With a filtered chart, no matches on page one still permits loading page two. Keep retry separate from an empty result. Zero is a score. An unavailable score stays unavailable.
- **Custom shelves** · Only an editable list returned by the current user’s list index maps to `list-<id>`. Fetch detail only on selection, check `canEdit` and match the ID again. A URL alone grants nothing. Preserve membership order on the shelf and server score order in You. Avoid a per-drink lookup. The server remains responsible for access control.
- **Chart math** · Use `rankingsOnShelf` and `chartWindow`. Keep the backend’s order through ties and filter before numbering. Position within a bucket cannot order the whole set. Format scores using `formatScore` and the existing score colors. Never persist chart selections as rankings.

## Verification record

**December 18, 2026** · Application code through [856d202d](https://github.com/mbwiller/bevi/commit/856d202d) on the feature base above. The application, API, ranking, dashboard, scripts and shared tests produced 4,471 passing tests. Thirty-three API tests require a running Supabase stack and were skipped locally.

| Check | Result |
|---|---|
| `npm run typecheck`, Expo route generation, `npm run gen:components -w app`, design rebuild and palette parity | Passed. The generators left the tracked output current. |
| `npm test -w app -- --runInBand --watchman=false --silent` | 289 suites, 2,865 tests passed. Includes Gather and Classic, protected routes, same-drink photo changes, usuals, undo, historical venue links, theme changes and marker refresh. |
| `npm test -w packages/api`, `npm test -w packages/ranking` and `npm test -w founders-dashboard` | API 591 passed and 33 skipped. Ranking 591 passed. Dashboard 39 passed. |
| `npm run test:scripts` and `node --experimental-strip-types --test shared/test/*.test.mjs` | 379 script tests and 6 shared tests passed. |
| `npm run bundle:smoke -w packages/ranking`, `npm run vectors -w packages/ranking -- --check` and `npm run vectors:pgtap -- --check` | All passed. The last command checks generated fixtures. It does not run database tests. |
| `npm run catalog:validate` and `node app/scripts/gen-privacy-text.mjs --check` | 390 catalog rows and 390 profiles, zero errors, seven existing alias warnings. Privacy text matched. |
| Expo Doctor, web export, `node scripts/check-bundle.mjs` and iOS export | 20/20 Expo Doctor checks passed with the repository’s advisory version check split out. Web bundle passed the production guard. Hermes bundle built and passed the test-only and web-only marker scan. |
| Local Chrome, current capabilities | 85 checks across all five tabs and six palettes at widths from 320 to 1024. Verified Classic and reload, post photos, order changes, usuals, log and undo payloads, a post’s exact place, the directions URL, search, drink detail, recommendation, suggested preparation and ranking receipt. |
| Local Chrome, earlier capabilities | 10 checks. The app omitted private order and venue highlight reads, hid unavailable options and made one ordinary `submit_ranking` call. |
| Transfer rehearsal | The binary `app/` and `design/` patch applied to a separate Git index initialized from the exact feature base. Its tree matched the integrated tree byte for byte. Reversing it restored the original tree. A future main may need conflict resolution. |

**Test boundaries.** The browser ran the actual exported app and client against a loopback HTTP fixture, with synthetic responses for Auth, PostgREST and Storage. The test intercepted outbound directions and verified the latitude and longitude. No external page was opened. The browser fixture is separate from the app. For repeatable automation use the committed Jest tests below. For end-to-end verification use the walkthrough with a disposable local database. No live accounts, database, third-party map tiles, native binary, TestFlight release or background notification delivery were tested locally.

The backend, API, shared contract and ranking files are unchanged from [b50c4a84](https://github.com/mbwiller/bevi/commit/b50c4a845793b9c02f57910ec033df9162e800cf). The upstream [database and Edge Function CI](https://github.com/mbwiller/bevi/actions/runs/49987820057/job/154085722065) and [older-backend CI](https://github.com/mbwiller/bevi/actions/runs/49987820057/job/154085726382) passed there. Those jobs ran on the dependency PR. This integration has its own local results above. Rerun both workflows on an adoption PR if the backend or API changes.

## Maintenance and verification

The app consumes native components and JSON tokens. The [design-system guide](../design/system/project/components/ScreenGather/README.md) and [reference preview](../design/system/project/components/ScreenGather/preview.html) explain the visual treatment. Keep the component generators and [BevImage specification](../design/system/project/components/BevImage/README.md) in sync when changing artwork. The HTML reference stays independent.

**To add a palette**, start in `design/system/src/gather.json`, use an unused stable ID and supply every existing semantic role. Review the light/dark assignment in [resolveTheme](src/theme/index.ts), including status bar, secondary text, system UI, score colors, focus and action foregrounds. Update the palette-count assertion, the picker if its grid changes, and the design-system preview. Don’t reuse an existing preference ID for a different layout. To retire a theme, decide whether saved devices should migrate or use the default.

**To rebuild**, use Node 22 from the repository root. The design system has its own development dependencies. The copy step is for intentional token changes only. For an unchanged tree, replace the copy with `cmp` to check parity.

```sh
(cd design/system && npm install --no-package-lock && npm run build)
cp design/system/project/gather.json app/src/theme/gather.json
(cd app && ../node_modules/.bin/expo customize tsconfig.json)
npm run gen:components -w app
git diff --check
npm run typecheck
npm test -w app -- --runInBand --watchman=false features/gather MapAvatars.test.tsx features/usage/__tests__/measure.test.ts
npm test -w app -- --runInBand --watchman=false
npm test -w packages/ranking
npm run bundle:smoke -w packages/ranking
npm run vectors -w packages/ranking -- --check
```

**To inspect bundles**, use the local development configuration in the ignored environment file. Run the following from `app/`. Point test exports at a disposable local instance and check that a test account can sign in. An iOS JavaScript export tests bundling only. Use the [device checklist](../docs/ios-device-checklist.md) before considering release.

```sh
../node_modules/.bin/expo export --platform web --max-workers 2
node scripts/check-bundle.mjs
../node_modules/.bin/expo export --platform ios --max-workers 2 --output-dir "$(mktemp -d)"
```

| Regression test | What should fail if the integration breaks |
|---|---|
| [Appearance](src/features/gather/__tests__/Appearance.test.tsx) | Token parity, representative 4.5:1 contrasts, Automatic, Classic, persistence, invalid settings, slow reads, write retry and the five route IDs |
| [Feed](src/features/gather/__tests__/GatherFeed.test.tsx) | Author timeline, score and reply target, same drink across multiple events, story navigation and opening the right comments after dismissal |
| [Shelf model](src/features/gather/__tests__/shelfModel.test.ts) | Age filtering, score zero, duplicates, custom order, saved-only entries, ties, deleted selection and the second chart group |
| [Shelves and You](src/features/gather/__tests__/ShelvesAndYou.test.tsx) | Screen-to-screen routing, permissions, unknown URLs, profile actions, pagination and newly created accounts |
| [App shell](src/__tests__/shell.test.tsx) and [BevImage](src/components/__tests__/BevImage.test.tsx) | Protected navigation, both sets of tab names, the original destinations and the shared cutout behavior |
| [Native map pins](src/features/places/__tests__/MapAvatars.test.tsx) and [web markers](src/features/places/__tests__/BevdCanvas.web.test.tsx) | A new light palette replaces iOS marker snapshots and grouped artwork while preserving the camera. Check the web marker lifecycle and fallback list. |
| [Client wrappers](src/features/usage/__tests__/measure.test.ts) | Returning the API object through the asynchronous ownership check must allow the private list read and produce no usage event. |

### Device acceptance checklist

- [ ] Test a fresh sign-in and a signed-out link. Switch accounts. Confirm no prior account’s private shelf, chart or post remains. Only appearance is device-wide.
- [ ] At a narrow width, standard width and tablet width, switch all palettes. Try large text, dark mode, a hardware keyboard and VoiceOver. Check 44-point controls, the theme sheet’s Done button, status bar, focus, safe areas and score labels.
- [ ] Exercise search, creation, barcode, a photo-free rank, a photo rank where supported, a re-rank, a draft and undo. Confirm one current score, the expected event history, event-specific comments and the two deletion actions.
- [ ] Test optional list support, unavailable or revoked lists, a restricted account, missing icons and a failed second page. Retry and confirm no duplicate drink. Check normal list tabs, custom editing and sharing.
- [ ] Test an empty feed, a photo post, a removed post while the story is open, discussion dismissal, block/report and Explore. Confirm the rank screen needs no prototype data.
- [ ] Test a real Google map on an authorized web origin and Apple Maps on iPhone. Change Chai to Matcha after panning. Confirm the viewport, selected place and personal pins remain correct. Check a place without a website and two branches of the same chain. Verify directions in the receiving app.
- [ ] On a compatible phone test location denied, foreground-only access and separately opted-in reminders. Confirm a successful log silences the day. Check that opting out stops monitoring and signing out clears private UI.
- [ ] Save a usual, open it from Shelves, customize one post, undo a quick log and confirm the saved order and score are unchanged. On the earlier capability set confirm ordinary ranking still works and unsupported prompts stay hidden.
- [ ] Toggle Classic, relaunch, return to Gather and retry login and navigation. Log the commit, platform and any gaps. Review with Matt for app/design changes. Bring in Arjun if the scope expands into the contract or backend.
