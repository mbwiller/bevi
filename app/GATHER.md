# Gather in the Bevi app

**Branch**  `ui/gather` in [mbwiller/bevi](https://github.com/mbwiller/bevi/tree/ui/gather) · [Compare with main](https://github.com/mbwiller/bevi/compare/main...ui/gather) · [Try the visual reference](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html) · [Reference details](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/HANDOFF.md) · [Other designs](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md)

This branch is for the real Expo app. It starts at [0b01fa3](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) and carries the app and its design-system changes together. Neither prototype branch is a prerequisite. Leave the HTML gallery, its voting link, sample people, photos and demo scoring outside the app.

[![The exported Expo web app in Chai with a photo post, category shelves and personal rankings](../design/gather/preview.png)](../design/gather/preview.png)

**What you are looking at** · The app running locally at 393 × 852 with synthetic people, scores and posts. The drink artwork comes from Bevi. [Photo credits](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/README.md#credits) · [Theme picker](../design/gather/appearance.png) · [Feature and maintenance playbook](https://github.com/mbwiller/bevi/tree/docs/feature-playbook/docs/feature-playbook)

**Five-minute review** · Open Feed, switch themes with the sparkle button and filter by an author. Open a post photo and reply. In Shelves choose Café → See rankings in You → select a bar → open the highlighted Bev. From You open your name for Profile and stats. Tap Rank and look up an arbitrary drink or start a new one. Return to Settings → Appearance → Classic Bevi and verify the old tabs still work.

## Continue in a new agent session

> Work on Gather in mbwiller/bevi. Read ajit/README.md, AGENTS.md, app/CLAUDE.md, app/GATHER.md and the current diff against origin/main. Work from ui/gather on a fresh review branch. Preserve the existing data contract and ranking flow, all visibility rules and Classic Bevi. Review the visible result against the standalone Gather prototype. Regenerate the component index and run typecheck and app tests in band. Report what ran and what still needs device testing. Keep main and hosted services untouched. Do not release or merge.

## Check out the implementation

Use a clean Bevi clone. Choose a new sibling directory and local branch name. An explicit fetch works even if this clone usually tracks only main.

```sh
git fetch origin refs/heads/main:refs/remotes/origin/main
git fetch origin refs/heads/ui/gather:refs/remotes/origin/ui/gather
git worktree add -b review/gather ../bevi-gather-app origin/ui/gather
cd ../bevi-gather-app
git diff --stat origin/main...HEAD
npm ci
```

Use the repo's Node 22 setup. If the clone uses sparse checkout, include the app, design, packages, shared and the other workspaces. Follow [local setup](../ajit/SETUP.md) for the local Supabase stack and [example variables](.env.example) for the ignored `app/.env.local`. A worktree has its own ignored files. Never commit environment values. The app needs a configured backend for interactive use. Jest uses the repo's isolated test double automatically.

```sh
npm start -w app -- --web
```

For an existing iOS development build use the normal Expo dev server. This branch does not require a new native module. There is no production toggle, schema migration, API addition, or special data seed to install.

## Appearance and fallback

- Open **Settings → Appearance**. Automatic uses Chai in light mode and Midnight in dark mode. Pick Chai, Matcha, Blueberry, Hibiscus, Ube or Midnight to stay on one palette. **Classic Bevi** restores the previous layout and default light/dark colors on this device.
- `src/theme/Appearance.tsx` owns the preference. Only the choice ID is stored in AsyncStorage under `bevi.appearance.v1`. An unknown preference falls back to the default. Late reads cannot undo a tap. The app remains usable if storage fails.
- `src/app/_layout.tsx` mounts the provider around the existing app without changing the session guard, routes or status bar rules. `src/theme/index.ts` maps the palette to standard app tokens. Outside that provider, isolated components still render their Classic baseline.
- Edit [the palette source](../design/system/src/gather.json), rebuild `design/system` and mirror `project/gather.json` to `app/src/theme/gather.json`. The Gather tests check parity and label contrast. Existing base tokens and score math are unchanged.

## Adoption and rollback

Keep `ui/gather` intact as a reference. To evaluate the entire change, branch from current main and use `git diff origin/main...origin/ui/gather` to review just the feature. Check for new changes in root layout, tab chrome, profile, feed and lists. Prefer an ordinary PR from the tested feature branch after owner review. For a new integration branch, bring across the feature commits in chronological order, beginning with the design-system commit. Do not bring in `prototype/gather` or `prototype/bevi-ui-explorations`.

To try the existing app without losing work, select Classic Bevi. To change the default for new devices, adjust `DEFAULT_APPEARANCE` in the provider and update the default-choice tests. A stored user choice still wins. For a complete rollback after a future release, revert the integration commit through review. The only new persisted state is the device appearance ID. There is no data rollback.

### Bring the design to a newer base

The safest starting point for a future review is a clean worktree on the current main branch. The following dry run inspects the **net** feature diff. It leaves both shared branches unchanged. A clean apply is only a text check.

```sh
git log --reverse --oneline origin/main..origin/ui/gather
git diff --name-status origin/main...origin/ui/gather
git worktree add -b review/gather-current ../bevi-gather-current origin/main
cd ../bevi-gather-current
git diff --binary origin/main...origin/ui/gather | git apply --check
```

After the team chooses to adopt it, integrate the feature in that new review worktree, keeping the source branches intact. For the complete branch, use the repository’s ordinary reviewed merge workflow. For a single combined change on the new branch, the same diff piped to `git apply --index` stages the exact result if the check passed. Inspect `git diff --cached` before committing. For a partial port, use the table below instead. Always resolve changes to behavior against the current destination. Keep newer routes, subscriptions and mutations. Never copy an older root layout wholesale.

| Step | History to inspect | Reuse boundary |
|---|---|---|
| 1. Design system | [8f43e32](https://github.com/mbwiller/bevi/commit/8f43e32) | Palette data, metrics, screen guide and generators. Include the final cutout support from step 5 when using illustrated shelves or scores. |
| 2. Theme and shell | [24cfa25](https://github.com/mbwiller/bevi/commit/24cfa25) | Provider, theme mapping, settings, picker and navigation. For colors alone keep existing tab labels and existing screens. Preserve a path back to Classic. |
| 3. Feed | [ac6dbd2](https://github.com/mbwiller/bevi/commit/ac6dbd2) | Author strip, photo viewer, reply affordance and card styling. Check the final versions of the cards and tests in step 5. |
| 4. Shelves and You | [cf0e8a0](https://github.com/mbwiller/bevi/commit/cf0e8a0) | Shared shelf model, scoped queries, chart, profile entry and list navigation. The two screens link to each other. Redirect those links deliberately if porting only one. |
| 5. Final integration | [105f2ba](https://github.com/mbwiller/bevi/commit/105f2ba) | Final component name `GatherRankings`, shared image primitive, phone spacing, story dismissal, zero scores, partial pages, Classic and Gather shell tests. Use files from the branch tip for any extraction. |

The base contract is `3.27.0`. Ranking is `1.10.0`. The separate work through [#424](https://github.com/mbwiller/bevi/pull/424) is independent. At `3c469b3` it also touched `src/app/_layout.tsx`, `src/__tests__/shell.test.tsx`, `src/components/FeedPost.tsx`, `src/features/feed/FeedPostItem.tsx`, `src/features/feed/useFeedPostActions.tsx` and the generated component index. If that stack lands first, preserve its order details, post actions, reminder startup and route protection. Regenerate the index, then test both paths together. This branch does not include those pending features.

## Screen and data map

Paths below are relative to `app/`. The visible labels come from [TabBar](src/components/TabBar.tsx). The original five route IDs remain stable for links, redirects, back navigation and a switch to Classic.

| User action | Start here | Keep working |
|---|---|---|
| Feed → Everyone, Explore or a person | [FeedScreen](src/features/feed/FeedScreen.tsx) · [FeedPeople](src/features/gather/FeedPeople.tsx) · [feed hooks](src/api/hooks/feed.ts) | `/feed` and `?segment=explore`. Everyone uses the caller’s feed. The strip shows up to 18 distinct authors in first-seen order from loaded pages. A selected person loads their permitted timeline. Explore keeps its own cursor, read-only cards and Follow action. Period picks live in Explore and the empty feed. |
| Open a photo, like or reply | [FeedPost](src/components/FeedPost.tsx) · [FeedPostItem](src/features/feed/FeedPostItem.tsx) · [PhotoStories](src/features/gather/PhotoStories.tsx) · [actions](src/features/feed/useFeedPostActions.tsx) | Use the event ID for comments, likes and post actions. Use the tasting ID for its photos. A Bev ID alone cannot identify a re-rank. The viewer steps through loaded photos and waits for `Sheet.onClosed` before opening comments on that event. An author avatar filters posts. Stories do not expire or create extra records. |
| Shelves → My shelves | [Lists route](src/app/%28tabs%29/lists/index.tsx) · [Shelves](src/features/gather/Shelves.tsx) · [ShelfCard](src/features/gather/ShelfCard.tsx) · [BevImage](src/components/BevImage.tsx) | `/lists`, `/lists?tab=shelves&shelf=cafe`. Tap a shelf title for the collection or a drink for detail. The preview shows up to three drinks. The leading plus creates a named list. The list icon reaches the previous Lists surface. |
| Saved items, recommendations and custom lists | [useShelves](src/features/gather/useShelves.ts) · [NamedListsScreen](src/features/lists/NamedListsScreen.tsx) · [WantToTryTab](src/features/lists/WantToTryTab.tsx) | `?tab=saved` opens the searchable Want to Try pane. The old `bevd`, `want`, `recommended` and `top` links still work. New goes to `/lists/named`. Edit goes to `/list/[id]` with existing list permissions. |
| Rank any drink | [Search](src/features/search/SearchScreen.tsx) · [creation](src/features/create-bev/CreateBevWizard.tsx) · [ranking](src/features/ranking/RankFlow.tsx) | `/add` retains catalog and people search, barcode scanning and **Can’t find it? Add a new Bev**. Keep duplicate checks, real comparisons, draft recovery, photo capability checks, undo and conflict handling. The demo’s fixed picker and score shortcuts have no role here. |
| Map | [Map route](src/app/%28tabs%29/map/index.tsx) · [places screen](src/features/places/BevdMapScreen.tsx) · [native map](src/features/places/BevdCanvas.tsx) · [web list](src/features/places/BevdCanvas.web.tsx) | `/map` on this base uses native pins and a web list with the same place sheet. Interactive web maps and branch directions are separate in [#409](https://github.com/mbwiller/bevi/pull/409). No illustrated demo route or new location request. |
| You → Rankings | [Profile route](src/app/%28tabs%29/profile/index.tsx) · [You](src/features/gather/You.tsx) · [GatherRankings](src/features/gather/GatherRankings.tsx) · [ScoreChart](src/features/gather/ScoreChart.tsx) | `/profile?tab=rankings&shelf=cafe`. A row selects a group of six and brings the chart back into view. A bar changes selection. The highlighted readout opens `/bev/[id]`. The count is `stats.bevdCount`. |
| You → My posts or full profile | [ActivityList](src/features/profile/ActivityList.tsx) · [Settings](src/app/settings/index.tsx) | `?tab=posts` uses the existing self activity list. Open your identity for `?tab=activity` or `?tab=taste`, edit/share, followers and stats. Other people’s profiles stay separate. Settings remains reachable in either layout. |

### Data invariants and common mistakes

- **Historical post vs current ranking** · A post displays its historical note and score. A later re-rank may change the chart and leave that post intact. Keep the existing separate delete-post and remove-ranking actions. A post photo can coexist with a catalog icon. Do not substitute a catalog image for someone’s uploaded photo in the story viewer.
- **Shelf membership** · [shelfModel.ts](src/features/gather/shelfModel.ts) groups by the existing category taxonomy. Alcohol requires `canSeeAlcohol === true`. Unknown categories stay hidden. Soda includes diet soda. Café includes coffee and tea. More drinks includes boba, milk and other allowed categories. Changing these groupings should be one mapping change with a test for every category and a restricted account.
- **Counts and scores** · `useMyRankings({ sort: 'score', limit: 50 })` and `useWantToTry()` are paged. Deduplicate by Bev ID. A ranking takes precedence over a bookmark. Until the remaining pages arrive, show provisional counts and **Load more drinks**. With a filtered chart, no matches on page one still permits loading page two. Keep retry separate from an empty result. Zero is a score. An unavailable score stays unavailable.
- **Custom shelves** · Only an editable list returned by the current user’s list index maps to `list-<id>`. Fetch detail only on selection, check `canEdit` and match the ID again. A URL alone grants nothing. Preserve membership order on the shelf and server score order in You. Avoid a per-drink lookup. The server remains responsible for access control.
- **Chart math** · Use `rankingsOnShelf` and `chartWindow`. Keep the backend’s order through ties and filter before numbering. Position within a bucket cannot order the whole set. Format scores using `formatScore` and the existing score colors. Never persist chart selections as rankings.

## Maintenance and verification

The app consumes native components and JSON tokens. The [design-system guide](../design/system/project/components/ScreenGather/README.md) and [reference preview](../design/system/project/components/ScreenGather/preview.html) explain the visual treatment. Keep the component generators and [BevImage specification](../design/system/project/components/BevImage/README.md) in sync when changing artwork. The HTML reference stays independent.

**To add a palette**, start in `design/system/src/gather.json`, use an unused stable ID and supply every existing semantic role. Review the light/dark assignment in [resolveTheme](src/theme/index.ts), including status bar, secondary text, system UI, score colors, focus and action foregrounds. Update the palette-count assertion, the picker if its grid changes, and the design-system preview. Don’t reuse an existing preference ID for a different layout. To retire a theme, decide whether saved devices should migrate or use the default.

**To rebuild**, use Node 22 from the repository root. The design system has its own development dependencies. The copy step is for intentional token changes only. For an unchanged tree, replace the copy with `cmp` to check parity.

```sh
(cd design/system && npm install --no-package-lock && npm run build)
cp design/system/project/gather.json app/src/theme/gather.json
npm run gen:components -w app
git diff --check
npm run typecheck
npm test -w app -- --runInBand --watchman=false features/gather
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

### Device acceptance checklist

- [ ] Test a fresh sign-in and a signed-out link. Switch accounts. Confirm no prior account’s private shelf, chart or post remains. Only appearance is device-wide.
- [ ] At a narrow width, standard width and tablet width, switch all palettes. Try large text, dark mode, a hardware keyboard and VoiceOver. Check 44-point controls, the theme sheet’s Done button, status bar, focus, safe areas and score labels.
- [ ] Exercise search, creation, barcode, a photo-free rank, a photo rank where supported, a re-rank, a draft and undo. Confirm one current score, the expected event history, event-specific comments and the two deletion actions.
- [ ] Test optional list support, unavailable or revoked lists, a restricted account, missing icons and a failed second page. Retry and confirm no duplicate drink. Check normal list tabs, custom editing and sharing.
- [ ] Test an empty feed, a photo post, a removed post while the story is open, discussion dismissal, block/report and Explore. Confirm the rank screen needs no prototype data.
- [ ] Toggle Classic, relaunch, return to Gather and retry login and navigation. Log the commit, platform and any gaps. Review with Matt for app/design changes. Bring in Arjun if the scope expands into the contract or backend.
