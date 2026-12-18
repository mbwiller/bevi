# Gather design handoff

[Try it](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html) · [Source map and palette links](README.md#agent-handoff) · [Expo integration](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) · [All directions](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md) · [Feature playbook](https://github.com/mbwiller/bevi/tree/docs/feature-playbook/docs/feature-playbook)

## Which branch to use

| Branch in mbwiller/bevi | Purpose | Path |
|---|---|---|
| `ui/gather` | The real Expo implementation, based on Bevi main. Start here to review or adopt it. | [app/GATHER.md](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) |
| `prototype/gather` | This self-contained reference, based on [0b01fa3](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16). | `design/prototypes/gather` |
| `prototype/bevi-ui-explorations` | Complete comparison gallery. The reference was extracted from [8ac2922](https://github.com/mbwiller/bevi/commit/8ac2922cf5077e61c81d7978602fb1029dd1fa6a). | `design/prototypes/ui-explorations` |

The branches are independent. The app can ship without either HTML folder. Fetch an explicit ref into a clone that only tracks main, then use a clean worktree. Pick unused sibling paths.

```sh
git fetch origin refs/heads/prototype/gather:refs/remotes/origin/prototype/gather
git worktree add --detach ../bevi-gather-reference origin/prototype/gather
git fetch origin refs/heads/ui/gather:refs/remotes/origin/ui/gather
git worktree add -b review/gather ../bevi-gather-app origin/ui/gather
```

For a design-only import, from a clean destination branch where the folder is absent, run `git restore --source=origin/prototype/gather -- design/prototypes/gather` and inspect `git status`. The folder contains a browser study. To evaluate the real UI use the second worktree. Keep the two histories separate.

## Brief for a new agent

> Continue the Gather work in the Bevi app. Read ajit/README.md, AGENTS.md, app/CLAUDE.md and app/GATHER.md on ui/gather, then compare the implementation against design/prototypes/gather/HANDOFF.md on prototype/gather. Review the diff from current main and the existing tests before changing code. Use the real BeviApi hooks and the Expo app’s established screens. Preserve the ability to search for or create any supported Bev and rank it. Use the gallery only for visual reference. Keep changes on a review branch. Report tests and any missing device coverage. Do not merge, deploy, or change the backend.

## What defines Gather

- **Loop × Club for Feed.** People form a horizontal rail. Selecting a person filters the conversation. The post has one clear author, optional caption, personal photo, compact drink identity with icon and score, and a reply affordance. A post without a photo is still a complete post. The person and the drink remain separate destinations.
- **Shelves for collections.** A shelf has a name and up to three representative Bevs on a physical ledge. The label and the score or saved mark stay under the right drink. Opening the shelf reveals the rest. A member can appear on a category shelf and a personal list. Saved and ranked are different states.
- **Signal for You.** A compact identity header precedes Rankings and My posts. Choose a shelf. Select a bar or row to highlight it and change the readout, then activate the readout for detail. At most six bars fit in one group. Selecting rank seven advances the chart to the next group without renumbering the rows. Back to top resets the selection. A shelf with no scores has a way to rank a drink.
- **One palette.** Feed, Shelves, Rank, Map, You and the sheets inherit one choice. The gallery toolbar, sample phone bezel, clipboard actions and reset belong to the reviewer.

[![Chai reference](previews/chai.png)](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/chai)

## Source to app mapping

Paths in the right column are relative to `app/src/`. Follow the route to its feature. The named files describe the existing integration points, even if the presentation moves.

| Study source | App route or component | Preserve |
|---|---|---|
| [phone.js](src/phone.js), [app.js](src/app.js) | `components/TabBar.tsx`, `app/(tabs)/_layout.tsx`, `app/_layout.tsx` | Keep `feed`, `lists`, `add`, `map`, `profile` as route IDs. Signed-out links go through the existing session gate. |
| [gatherFeed and gatherPost](src/gather.js) | `features/feed/FeedScreen.tsx`, `FeedPostItem.tsx`, `components/FeedPost.tsx` | `useFeed`, unread notifications, People, Explore, pull to refresh, pagination and failure states. Never grant Explore a write action it lacks. |
| [stories.js](src/stories.js), [sheets.js](src/sheets.js) | `features/feed/useFeedPostActions.tsx`, `PostCommentsSheet.tsx`, `OwnPostSheet.tsx`, `PostPhotoEditor.tsx` | Keep event-specific replies, like state, actor links, reporting, blocking and ownership checks. Never turn a story into a separate upload or an expiring record. |
| [gatherShelves and gatherEditor](src/gather.js) | `app/(tabs)/lists/index.tsx`, `features/lists/NamedListsScreen.tsx` and `NamedListScreen.tsx` | Real ranked and saved items, named-list permissions, private/shared state, editing, removing and reordering. Retain Bev’d, Want to Try, For you, Top, filters and search. |
| [gatherProfile](src/gather.js), [signalScores](src/components.js) | `app/(tabs)/profile/index.tsx`, `features/profile/ActivityList.tsx`, `api/hooks/rankings.ts` | Current personal scores, activity, taste, edit and share, followers, following, points and settings. Never substitute a personal chart for another person’s profile. |
| [discover.js](src/discover.js), [sheets.js](src/sheets.js) | `features/search/SearchScreen.tsx`, `SearchPanel.tsx`, `ScanBevScreen.tsx`, `features/create-bev/CreateBevWizard.tsx` | Real search, recents, popular, people, barcode entry and creation. If absent from the catalog, **Can’t find it? Add a new Bev** goes through duplicate checks and creation before ranking. |
| [Rank sheet](src/sheets.js) | `features/ranking/RankFlow.tsx`, `GutCheck.tsx`, `Compare.tsx`, `NoteStep.tsx`, `RankResult.tsx` | Use `useSubmitRanking` and `useRerankBev`, keep optional media gated by `rankingPhotosEnabled`, and retain drafts, conflict handling and undo. Onboarding remains private. |
| [map.js](src/map.js) | `features/places/BevdMapScreen.tsx`, `BevdCanvas.tsx`, `BevdCanvas.web.tsx`, `BevdPlaceSheet.tsx` | The Gather app base uses native pins and a web place list. [#409](https://github.com/mbwiller/bevi/pull/409) separately proposes web maps and directions. Preserve consent and the existing list fallback. The illustration and sample walk are examples only. |

### Data rules that prevent subtle bugs

1. Use `FeedItem.id` as the post key and for comments and likes. A re-rank can yield a second event for the same Bev. Display a post’s historical score and note from that event. Use the tasting’s own ID for media changes. Removing a post and removing a current ranking have separate consequences.
2. Shelves and the Signal readout use the current ranking keyed by Bev ID. Respect server score order, including ties. Zero is a valid score. Never calculate a score from a bar height, bucket position or the demo’s comparison shortcut. Use `formatScore` and `scoreColor`.
3. Build the age filter from `lib/categories.ts` and the authenticated profile. Hide all alcoholic categories until explicitly permitted. Soda includes diet soda. Café includes coffee and tea. Keep every other allowed category accessible. Review a change to Boba grouping as a product decision.
4. A private list is keyed by its ID, never its name. `api.lists` is optional. Use existing list query keys and check `canEdit`. A list item may have a saved/ranked flag without a numeric score. Join only to known scores and request more pages as necessary. Avoid a detail query for every Bev.
5. Distinguish a partial page from a complete list. Keep already loaded rows on a failed next page. Don’t show invented totals, friends, posts, venues or timestamps. Never make the caller’s own saved items visible on another person’s profile.

## Color and layout

[themes.json](src/themes.json) is the machine-readable source of the study’s six palettes. [themes.css](src/themes.css) describes their effect. The preview opens the chooser. Without a selected palette the underlying example is Chai. That is a review default, independent of a production release decision.

| Token in the study | Meaning |
|---|---|
| `paper`, `panel`, `wash` | Background, raised reading surface and tinted conversation or shelf |
| `ink`, `foreground`, `secondary` | Strong contrast, main text and supporting labels. Midnight has a light foreground. |
| `pour`, `on-pour` | Active action and the text or glyph on it |
| `pop`, `ring`, `rim` | Selected chart bar, portrait accent and divider |

Use the design-system mirror and app theme for production. Keep the system font, safe areas and dense-text scaling. At 393pt use app gutters and a 44pt minimum target. At 320pt allow horizontal scrolling for crowded controls. Preserve non-color selection indicators and names for the chart bars. A palette change restyles existing navigation, never overwrites a draft or submits a ranking.

[![Six color choices](previews/themes.png)](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/themes)

## Reproduce and verify

Run from the reference worktree with Node 22+ and a local Chrome. The tests exercise a temporary browser profile. [README](README.md#rebuild-and-test) lists the environment overrides. To rebuild screenshots, add `--screenshots` to the second command.

```sh
node design/prototypes/gather/build.mjs
node design/prototypes/gather/check.mjs
git diff --exit-code -- design/prototypes/gather/index.html
```

- Try `#gather/themes`, `#gather/lists/matcha` and `#gather/profile/midnight`. Check color consistency, browser history, copy link and reset. Hash links never include the sample post, selected image or private note.
- On a narrow phone, open a friend’s photo, advance it, close it and tap Shelves. Create a shelf and inspect the ranked versus saved states. Toggle palettes after selecting a bar. Verify that the filter survives.
- In the app, repeat with a fresh account, an age-restricted account and one with multiple pages. Test an unlisted Bev, a photo-free ranking, a re-rank with a photo, delete-post versus remove-ranking, a missing icon and a slow page. Compare a user’s activity with their latest score. Check VoiceOver and a hardware keyboard.
- Use [the app guide](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) for the actual checks and differences. The browser study never signs in, writes to a database, or requests a real location. Test results for it cannot establish app behavior.
