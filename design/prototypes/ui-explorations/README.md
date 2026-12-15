# Bevi — ten UI directions

**[Open the interactive gallery](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html)** · **[Compare Quiet + Journal](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#compare/quiet,journal/feed)**

Ten distinct visual explorations for Bevi, with five core screens per direction and a clickable ranking flow. Arjun and Matt can open the links in a browser without signing in, installing anything or merging a PR.

Everything lives on `prototype/bevi-ui-explorations`. These are independent HTML prototypes, outside the app bundle and production design system.

[![All ten Bevi UI directions](previews/overview.png)](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html)

## The directions

| | Direction | What changes | Open |
|---|---|---|---|
| 01 | **Quiet** | Warm neutrals, fine dividers, open space and a familiar feed. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#quiet/feed) · [Image](previews/01-quiet.png) |
| 02 | **Field** | Sage paper, humanist type and dated tasting-journal entries. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#field/feed) · [Image](previews/02-field.png) |
| 03 | **Journal** | Serif story titles, an editorial masthead and thoughtful captions. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#journal/feed) · [Image](previews/03-journal.png) |
| 04 | **Index** | A compact numbered ledger, large aligned scores and small photos. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#index/feed) · [Image](previews/04-index.png) |
| 05 | **Studio** | Large personal photographs and quiet metadata, with an icon beside the score. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#studio/feed) · [Image](previews/05-studio.png) |
| 06 | **Afterhours** | Dark graphite, comfortable contrast and a restrained lime accent. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#afterhours/feed) · [Image](previews/06-afterhours.png) |
| 07 | **Pebble** | Soft lilac, larger rounded cards and a floating navigation dock. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#pebble/feed) · [Image](previews/07-pebble.png) |
| 08 | **Cobalt** | A single blue accent and a tidy two-column browsing grid. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#cobalt/feed) · [Image](previews/08-cobalt.png) |
| 09 | **Social** | People-first statements, a warm palette and an offset activity timeline. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#social/feed) · [Image](previews/09-social.png) |
| 10 | **Focus** | One post at a time, oversized type and explicit next/previous controls. | [Prototype](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#focus/feed) · [Image](previews/10-focus.png) |

## Take a quick tour

1. Open a direction from the gallery. Switch between **Feed, Lists, Discover, Map and Profile** in the review toolbar.
2. Like a post and save its Bev. Open **Lists → Want to Try** to see the saved item.
3. Tap **+**. Choose a Bev, give a gut check, make a comparison and optionally add a caption and photo. A completed regular ranking creates a separate sample feed post, including when you rank the same Bev again.
4. Use **Compare** to inspect two directions on the same screen. Both sides share likes, saved Bevs and new sample posts. On a narrow screen, swipe the comparison horizontally.
5. Use **Copy link** to share the current direction or comparison. The link shares the view; it does not include local photos or interactions. **Reset demo** clears the sample activity.

Every post keeps the Bev icon with its score. When a post has a personal photo, that photo is the main media. The onboarding quiz is not part of these prototypes and does not create posts.

## Scope of the demo

- People, captions, counts and venues are fictional. Beverage names and artwork illustrate the catalog.
- Scores and recommendations are fixed presentation examples. The ranking flow demonstrates the interaction; it does not implement or evaluate the production recommendation or ranking algorithms.
- The map is a clickable illustration, with three sample venues; it does not request location access.
- Likes, saves, comments, ranks and selected photos exist only in memory in this browser tab. Reloading or resetting clears them. File selection is local; there is no upload or API request.
- Fonts, pictures, icons, scripts and CSS are embedded in `index.html`. The artifact works offline after downloading. The web preview is provided by the public [GitHub HTMLPreview viewer](https://github.com/htmlpreview/htmlpreview.github.com), separate from Bevi’s deployment.

## Open locally

If the preview service is unavailable, the static images above remain viewable on GitHub. Download [`index.html`](index.html) using GitHub’s **Download raw file** control, then double-click it. No development server is needed.

To edit the prototypes, check out this branch and run:

```sh
node design/prototypes/ui-explorations/build.mjs
```

The build uses Node built-ins only. It embeds the source, local photos/fonts and selected existing Bevi icons into the standalone HTML. No npm dependencies are added.

| File | Purpose |
|---|---|
| `src/data.js` | Ten design descriptions, fictional content and UI icon paths. |
| `src/screens.js` | The ten feed compositions, shared screens and ranking sheets. |
| `src/styles.css` | Independent prototype tokens, layouts and responsive review workspace. |
| `src/app.js` | Gallery, comparison, deep links and local-only interactions. |
| `build.mjs` | Generates the portable `index.html`. |
| `check.mjs` | Real-browser smoke checks using Chrome’s protocol and Node built-ins. |
| `previews/` | Browser-captured images for review directly on GitHub. |

## Validation

The completed run passed **293 browser assertions** using Chrome for Testing 158.0.8127.18 (Chromium headless shell): all 50 screens at desktop, 390px and 320px widths, with no runtime errors or network requests from the standalone artifact. The feed designs, shared screens, comparison view and ranking sheets were also reviewed visually.

Run the browser checks with an installed Chrome:

```sh
node design/prototypes/ui-explorations/check.mjs
# Also regenerate the individual feed captures:
node design/prototypes/ui-explorations/check.mjs --screenshots
```

Set `BEVI_PROTOTYPE_CHROME` to the Chrome executable if it is not in the default macOS location or available as `google-chrome` on Linux. A `chrome-headless-shell` executable is also supported and was used for the completed run. The script uses an isolated temporary browser profile and removes it after the run.

Coverage includes all ten directions × five screens, desktop and narrow phone layouts, likes, saved lists, rankings with photos, search and category filters, comments, map selection, comparison links, keyboard dismissal and reduced motion. It also checks for runtime errors and unintended network requests.

These checks cover the standalone prototype. They do not validate the production Expo app, native iPhone behavior or backend integration.

## Credits

- Drink artwork: existing [Bevi beverage icon library](../../beverage-icons/), including the coffee and matcha style references. These prototypes do not change or approve catalog icons.
- Iced-coffee photograph: [Sóc Năng Động on Pexels](https://www.pexels.com/photo/iced-coffee-glass-on-wooden-table-36745917/).
- Matcha photograph: [Sóc Năng Động on Pexels](https://www.pexels.com/photo/refreshing-iced-matcha-latte-on-glass-table-36517077/).
- Photographs are used under the [Pexels license](https://www.pexels.com/license/). Sample cafe names do not identify the photographed venues or imply endorsement.
- Inter: [Google Fonts](https://fonts.google.com/specimen/Inter), [SIL Open Font License](assets/Inter-OFL.txt).
- DM Sans: [Google Fonts](https://fonts.google.com/specimen/DM+Sans), [SIL Open Font License](assets/DM-Sans-OFL.txt).
- Georgia and the monospace face use system fonts. UI symbols are inline SVG paths.
