# Gather for Bevi

**[Detailed agent handoff](HANDOFF.md)** · [Real Expo branch](https://github.com/mbwiller/bevi/tree/ui/gather) · [Expo integration guide](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md)

**[Open Gather and choose a theme](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html)** · [Agent handoff](#agent-handoff) · [All 60 directions](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#gallery) · [Gallery source](https://github.com/mbwiller/bevi/tree/prototype/bevi-ui-explorations/design/prototypes/ui-explorations)

Gather pairs Loop’s photos with Club’s conversations, puts drink collections on illustrated shelves and brings Signal’s ranking chart into You. This branch adds only `design/prototypes/gather/`. Opening the HTML requires no account, server, install or API keys. You can also download [index.html](index.html) and open it offline.

[![Gather in Matcha with the photo feed, three shelves and the Top six view of You](previews/matcha.png)](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/matcha)

## Take a minute to explore

1. In **Feed**, tap Maya to filter the stream. Open a photo, go to the next story and reply. The reply follows that post. Return to **Everyone**.
2. In **Shelves**, choose **Café → See rankings in You**. Pick a bar or a row, then tap the highlighted drink for details. Choose **New** on Shelves to assemble a collection.
3. Tap **+ Rank**. Pick a sample drink, compare it and try a photo. Rank it again to see two posts with one current score. Open **Map** to try the illustrated walk.
4. Use **Themes** to change colors and **Copy link** to share the screen and palette. No sample activity goes in the link. **Reset** clears your demo changes.

This is an interactive design reference. The drinks, people, scores, walks and actions are examples. A personal photo stays in this browser tab. Reloading clears your changes. The production **+ Rank** path must keep catalog search and **Can’t find it? Add a new Bev**. The sample picker is deliberately small.

## Six palettes

| Palette | Color direction | Open a screen |
|---|---|---|
| **Chai** | Cream and terracotta | [Feed](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/chai) · [Shelves](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/lists/chai) · [You](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/chai) |
| **Matcha** | Sage and lime | [Feed](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/matcha) · [Shelves](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/lists/matcha) · [You](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/matcha) |
| **Blueberry** | Sky and cobalt | [Feed](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/blueberry) · [Shelves](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/lists/blueberry) · [You](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/blueberry) |
| **Hibiscus** | Blush and berry | [Feed](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/hibiscus) · [Shelves](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/lists/hibiscus) · [You](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/hibiscus) |
| **Ube** | Lilac and plum | [Feed](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/ube) · [Shelves](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/lists/ube) · [You](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/ube) |
| **Midnight** | Ink and mint | [Feed](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/feed/midnight) · [Shelves](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/lists/midnight) · [You](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/midnight) |

[![Gather in Chai with warm feed, shelves and rankings](previews/chai.png)](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/chai)

## Agent handoff

Read [HANDOFF.md](HANDOFF.md) for the screen-by-screen mapping, data rules, git steps and acceptance cases. The app changes live independently on [ui/gather](https://github.com/mbwiller/bevi/tree/ui/gather).

**Start from the latest Bevi main.** Use this branch as a design reference. Copying the folder into another branch adds the demo and leaves the running app unchanged. To bring the design to users, implement the chosen screens in Bevi’s existing Expo components with real data and tests.

From a Bevi clone, fetch a read-only reference without changing your working tree.

```sh
git fetch origin refs/heads/prototype/gather:refs/remotes/origin/prototype/gather
git worktree add --detach ../bevi-gather-reference origin/prototype/gather
```

| Need | Source |
|---|---|
| Feed, default and custom shelves, selected ranking, filters, My posts | [gather.js](src/gather.js) and [gather.css](src/gather.css) |
| Photo stories and replies | [stories.js](src/stories.js) and [stories.css](src/stories.css) |
| Signal score bars, readout, feed actions, artwork and shared controls | [components.js](src/components.js) and [components.css](src/components.css) |
| Discover and the empty result | [discover.js](src/discover.js) |
| Ranking, comments, details and navigation sheets | [sheets.js](src/sheets.js) |
| Sample neighborhood and walk | [map.js](src/map.js) and [map.css](src/map.css) |
| Color values, picker, per-component colors | [themes.json](src/themes.json), [themes.js](src/themes.js) and [themes.css](src/themes.css) |
| Five-tab shell, viewer and local actions | [phone.js](src/phone.js), [app.js](src/app.js) and [review.css](src/review.css) |
| Sample data only | [fixtures.js](src/fixtures.js) |

### Rebuild and test

Run from the root of the Gather worktree with Node 22 or newer. The builder reads drink artwork from the same repository. Edit the source files, then regenerate the self-contained HTML.

```sh
node design/prototypes/gather/build.mjs
node design/prototypes/gather/check.mjs
git diff --exit-code -- design/prototypes/gather/index.html
```

The test runs Chrome in a temporary profile. Set `BEVI_PROTOTYPE_CHROME` to an installed Chrome or Chrome Headless Shell if needed. Pass `--screenshots` to capture reference screens. Set `BEVI_PROTOTYPE_PREVIEWS` to choose a scratch output directory. No npm install is required.

The starting point is [gallery revision 8ac2922](https://github.com/mbwiller/bevi/tree/8ac2922cf5077e61c81d7978602fb1029dd1fa6a/design/prototypes/ui-explorations). The standalone viewer omits gallery navigation, other designs and voting. It keeps the six theme choices and the screen links.

## Credits

- Drink artwork: existing [Bevi beverage icon library](../../beverage-icons/), including the coffee and matcha style references. These prototypes do not change or approve catalog icons.
- Iced-coffee photograph: [Sóc Năng Động on Pexels](https://www.pexels.com/photo/iced-coffee-glass-on-wooden-table-36745917/).
- Matcha photograph: [Sóc Năng Động on Pexels](https://www.pexels.com/photo/refreshing-iced-matcha-latte-on-glass-table-36517077/).
- [Iced orange juice photo by Sóc Năng Động on Pexels](https://www.pexels.com/photo/refreshing-orange-juice-with-ice-on-table-32751734/).
- The three photos above use the [Pexels license](https://www.pexels.com/license/).
- [Two drinks by Szobota Zsuzsi on Unsplash](https://unsplash.com/photos/person-holding-two-iced-coffee-drinks-tg5xstPR_qY).
- [Diet Coke by Quilia on Unsplash](https://unsplash.com/photos/diet-coke-can-lAgnkVogtfo).
- [Iced matcha by ANNIE HATUANH on Unsplash](https://unsplash.com/photos/hand-holding-a-glass-of-iced-matcha-latte-ugvTv1-25ys).
- [Topo Chico by Jonathan J. Castellon on Unsplash](https://unsplash.com/photos/topo-chico-glass-bottle-RZ_gG1--6dI).
- These four photos use the [Unsplash license](https://unsplash.com/license). Sample café names do not identify the photographed venues or imply endorsement.
- Inter: [Google Fonts](https://fonts.google.com/specimen/Inter), [SIL Open Font License](assets/Inter-OFL.txt).
- DM Sans: [Google Fonts](https://fonts.google.com/specimen/DM+Sans), [SIL Open Font License](assets/DM-Sans-OFL.txt).
- The street map, sample shops, illustrated faces and theme cups are original demo illustrations. UI symbols are inline SVG paths.
