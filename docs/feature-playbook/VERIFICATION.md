[Feature playbook](README.md) · [Gather in Expo](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) · [Standalone design](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/HANDOFF.md) · [All prototypes](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md)

# Gather handoff checks · 18 December 2026

**What this verifies.** A contributor can open both public design references without a login and build the separate Expo implementation. The app source uses real Bevi routes and data hooks. Browser interaction checks used deliberately synthetic local API responses through the exported web app. No production users, credentials, migrations, votes, hosted deployments or physical phones were used.

## Reproducible revisions

| Reference | Pinned revision | Scope compared with main |
|---|---|---|
| Baseline | [0b01fa3](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) | Main at verification, contract 3.27.0 |
| Expo implementation | [c647bb9](https://github.com/mbwiller/bevi/commit/c647bb9efc49353c5afcf078cc1c4d4c6e00fab7) | 57 files under `app/`, `design/system/` and `design/gather/`. No runtime dependency, lockfile, contract or migration change. |
| Independent Gather reference | [87b45dd](https://github.com/mbwiller/bevi/commit/87b45dd5d0f124f238bfebad413b83853825b579) | 36 files under `design/prototypes/gather/` |
| Gallery | [d5f8e6a](https://github.com/mbwiller/bevi/commit/d5f8e6aae014d3e2ebb166718a9011508fd395a0) | 164 files under `design/prototypes/ui-explorations/`. Its ancestry predates the current app. Take only the study files from this reference. |

Each feature diff passed `git diff --check` and `git apply --cached --check` against a temporary index read from the baseline. The gallery uses a three-dot diff from its common ancestor. A separate text comparison with the [#424 snapshot](https://github.com/mbwiller/bevi/tree/3c469b3c1951438e5f4542655cb7bbbf9419b2fd) found six overlapping files with no textual conflicts. No combined build of Gather and the pending stack was tested. Repeat the check when either side changes.

## Results and reproduction

| Check | Result |
|---|---|
| Fresh Git archive of the Expo revision, Node 22.24.0, `npm ci --offline --no-audit --no-fund` and `npm ls --depth=0 --offline` | Passed using a populated package cache. Use ordinary `npm ci` on a new machine. |
| Expo route generation from `app/` via `../node_modules/.bin/expo customize tsconfig.json` and root `npm run typecheck` | Passed, including the fresh archive. |
| `npm run gen:components -w app` and `(cd design/system && npm run build)` | Generated index and design outputs checked. App and design-system Gather JSON matched. |
| `npm test -w app -- --runInBand --watchman=false features/gather` | 4 suites, 23 tests passed, including the clean install. |
| `npm test -w app -- --runInBand --watchman=false` | Final run passed all 276 suites and 2,703 tests. Initial old-tab and old-feed expectations in three suites were updated. Classic has its own navigation assertion. React test-renderer `act` warnings still appeared. |
| `npm test -w packages/ranking`, bundle smoke and vector parity | 40 files, 567 tests passed. `npm run bundle:smoke -w packages/ranking` and `npm run vectors -w packages/ranking -- --check` passed. Synthetic harness checks are described in [the ranking chapter](04-ranking-and-recommendations.md). |
| `npm test -w packages/api` | 542 passed and 31 skipped. Live stack coverage was unavailable. |
| `npm test -w founders-dashboard` | 39 tests passed. |
| `npm run catalog:validate` | 390 Bevs and 390 flavor profiles, zero errors, seven ambiguous alias warnings. |
| Web and iOS Expo exports with placeholder settings | Both passed. `node scripts/check-bundle.mjs` in `app/` passed on web. The fresh install produced matching web JavaScript. iOS was a JavaScript bundle export only. |
| From each prototype directory, `node build.mjs` and `node check.mjs` | Standalone passed 116 browser checks. Gallery passed 3,019, including all 305 screen layouts at 320 and 390 px and touch checks at 320, 390 and 430 px. The generated HTML matched Git. The local checks reported no external requests or runtime errors. |

The 61 route IDs in the [design index](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md#design-index) matched all 61 IDs exercised by the gallery interaction tests. Each indexed renderer was found in its linked source.

For setup and commands see [app/GATHER.md](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) and [the delivery checklist](07-delivery.md). Run the standalone tests in Chrome with an isolated profile. The gallery’s ballot covers the first 30 choices. The other designs and alternate are available for review and comparison. No live ballot submission is part of these tests.

### Repeat the interaction checks

1. Open [Gather](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html) in a signed-out browser and select Matcha. Open [the gallery](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#gallery) and check the 60 cards, [alternate 31B](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#pour-everyday/feed), [Loop and Club side by side](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#compare/loop,club/feed) and [Midnight rankings](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#gather/profile/midnight). These shared URLs also passed logged-out checks.
2. For the Expo web review, use a local account with a visible friend, two distinct photo posts, an eligible assortment of ranked and saved drinks and a list. Verify Feed, Shelves, You, Rank and Map on Chai, Matcha, Midnight, Blueberry, Hibiscus and Ube. The local interaction run checked all five tabs on each palette at widths from 320 to 1,024 px, with no browser exceptions or external requests.
3. Open a post and close the story, select a shelf, follow **See rankings in You**, change the filter and open My posts. Switch to Classic and reload. Use Settings → Appearance to switch back, then Rank → **Add a new Bev**. Check the [reference screenshot](https://github.com/mbwiller/bevi/blob/ui/gather/design/gather/preview.png) for the visual result. The pictured names and scores are examples.

## Evidence still needed before release

- Run the current branch against a disposable local database with actual account, authorization, storage and photo flows. Verify both old and current server behavior. No hosted backend state was inferred from these checks.
- Walk iPhone and TestFlight behavior on the intended runtime, including VoiceOver, safe areas, gestures, keyboard, photo library, camera, modal handoff, permissions and real network loss.
- If another stack lands first, integrate in a separate owner-reviewed branch. Check that new route guards, post actions, order fields and native startup tasks remain present. Run the full suites and device walk on that exact combined commit.
- Review changes and release separately. These checks did not open a PR or change main.
