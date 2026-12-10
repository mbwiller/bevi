# Beverage icon production checkpoint

## Generic drink coverage — 2026-12-09

Added the 10 missing Generic catalog icons: Thai, wintermelon, honeydew and oolong milk teas with boba; strawberry fruit tea and mango green tea with boba; house Chardonnay, Pinot Grigio, Prosecco and rosé served in unbranded glasses. **All 21 Generic catalog rows now have authored art.** Repository coverage is **348 of 381**, with 33 entries still pending; starter coverage remains 40 of 43. This is repository coverage, not a verified live-backend count.

The two recipe modules are `scripts/icons/families/generic-milk-fruit-teas.mjs` and `scripts/icons/families/generic-served-wines.mjs`. Each records inspected serving references, representative choices and uncertainty. Milk colors follow the observed preparation; strawberry keeps the red-to-gold fruit-tea layers. Wine glasses carry pale gold, straw, salmon and sparkling-flute cues without fabricated brands or labels. Shared primitives, the original prototype, all 338 existing SVG/PNG asset hashes and all human verdicts are unchanged.

[Full batch](review/generic-drinks-2026-12-09.png) · [small tiles, light 1](review/generic-drinks-2026-12-09-sizes-light-1.png) · [light 2](review/generic-drinks-2026-12-09-sizes-light-2.png) · [dark 1](review/generic-drinks-2026-12-09-sizes-dark-1.png) · [dark 2](review/generic-drinks-2026-12-09-sizes-dark-2.png). Inspected all ten at 40/56/96/155 px with 8% tile padding; exact reviewed hashes are in `review/review.json`. All ten remain `needs-review`; `icons:report` shows 338 Good and 10 not yet sorted. A person must grant the final aesthetic verdict.

Validation passed: pinned-renderer build, `node scripts/icons/validate.mjs` (348), Pillow `review.py` (348), publisher dry run (348 matching safe SVGs; no writes), and `npm run icons:report`. Full review sheets were regenerated locally; dated batch sheets are committed while historical overview/size snapshots are retained. No native/browser app review, live catalog reconciliation, upload or production publication was performed. The existing `icons-sync` workflow publishes only after a reviewed merge to main.


## Recoup hydration — 2026-11-16

Added Lemon Lime + Ginger, Watermelon Blood Orange + Ginger, and Pineapple Passionfruit + Ginger: US 12 fl oz slim cans, root category `sports`. Catalog now 381 rows; icon collection 338 authored / 43 pending. Exact manufacturer can images and user screenshot inspected; original vector recipes in `scripts/icons/families/recoup.mjs`. Large and 40/56/96/155 px light/dark review: `review/recoup-2026-11-16.png`; reviewed hashes in `review/review.json`. Final aesthetic approval remains pending. All 335 existing PNG and portable SVG hashes are unchanged (three editable GT’s masters have only Node floating-point serialization differences).

Live publication verified: three active canonical UUIDs, twelve search aliases, three flavor profiles, three public content-addressed SVGs. Published using `publish_bev_icons` with the existing live rows retained: inserted 3, unchanged 335, deleted 0. `search_bevs` verified for Recoup, each full flavor, and Recoup hydration; every result has an icon. Public SVG bytes verified against manifest SHA256. No app release required; app already reads backend icon paths. The append-only generated catalog migration captures the catalog addition for fresh databases.

Validation: catalog validate (381; seven existing ambiguous-alias warnings), seed migration check, icon validate (338), icon publisher dry-run, scripts typecheck, scripts tests (338), local database reset and pgTAP suite (1,802) all pass. Initial full tests exposed hardcoded catalog totals, updated in the catalog/profile/taxonomy and graph fixture tests. No browser/device session verified.


## Redraw 01, 2026-11-15: 19 icons from the Needs work queue

19 icons from batches 12 and 13 were redrawn from their real packages. Matt sorted all 19 Good in the swipe tool the same day, so the collection stands at 224 good and 111 need work (`REVIEW.md`). These 19 are reference examples for the redraws that follow.

| New recipe module | Icons |
|---|---|
| `redraw-white-claw-truly.mjs` | White Claw Black Cherry, Mango, Natural Lime; Truly Wild Berry, Lemonade |
| `redraw-high-noon-cutwater.mjs` | High Noon Peach, Watermelon; Cutwater Lime Margarita, Vodka Mule |
| `redraw-diet-coke-flavors.mjs` | Diet Coke Feisty Cherry, Ginger Lime, Twisted Mango, Zesty Blood Orange |
| `redraw-starbucks-doubleshot.mjs` | Doubleshot Energy Coffee, Energy Vanilla, Espresso & Cream |
| `redraw-energy-siblings.mjs` | Alani Nu Mimosa, Bang Rainbow Unicorn, Celsius Cucumber Lime |

- The old recipes were removed from `refreshments-12.mjs` (12) and `canned-coffee-refreshments-13.mjs` (7). The other 316 portable SVGs are byte-identical, so no other icon returns to the deck.
- Method: one module per brand group; each icon drawn from a downloaded front packshot, compared with it side by side, and checked at 40 and 56 px beside Good icons of the same can shape. Package choices, references and simplifications are in each record.
- Choices a reviewer should know: Bang Rainbow Unicorn and High Noon are drawn as the current cans (High Noon now reads "VODKA SELTZER"; the catalog name is still "Vodka Soda"); Truly Lemonade is the current black 12 oz can; the White Claw and Truly cans are 72 units wide and the Diet Coke cans 66, though all are 12 oz sleek cans.
- Not redrawn: `starbucks-doubleshot-original`. No product of that name was found; the row is either a duplicate of Espresso & Cream or the discontinued cafe drink. Its rejected icon is unchanged until the catalog question is settled.
- The Starbucks Siren and the Espresso can's lettering are vectorised from the packshots; the Diet Coke wordmark comes from the 2018 logo vector on Wikimedia Commons. Each module's header says so.
- Rebuilding on Node 26 changes the last float digit in three `svg/gts-kombucha-*.svg` masters; their portable SVGs and PNGs are unchanged.

## Human review, 2026-11-14: 205 good, 130 need work

Matt sorted all 335 icons in the swipe tool (`npm run icons:swipe`). The result is in `REVIEW.md`, generated from `verdicts/matt.json`. No notes were recorded with the verdicts.

- **205 are Good** and are the reference examples for all new work.
- **130 need work** and form the redraw queue. Every icon of the two latest batches is in it (`refreshments-12.mjs`, 30 of 30; `canned-coffee-refreshments-13.mjs`, 30 of 30), with 14 of 20 in `classic-soda-expansion.mjs`, 7 of 8 in `juice-final-expansion.mjs` and 7 of 10 in `hydration-expansion.mjs`. 22 recipe modules are entirely Good.
- The manifest `status` of every record is still `needs-review`. The verdict files, not the manifest, hold the approval.

Redraws come from the queue in `REVIEW.md` and are held to the standard in the skill's "The quality bar" section, as is every new drink.

## Latest batch: 30 soda, coffee, tea, smoothie and wine icons, 2026-11-14

**335 drafts authored; 43 catalog entries remain. 40 of 43 starters covered.**

Added four historical Diet Coke flavor cans (Ginger Lime, Zesty Blood Orange, Twisted Mango and Feisty Cherry), Hires Root Beer, Diet RC Cola, Mountain Zevia and Waterloo Lime; Health-Ade Pink Lady Apple, Lipton Green Tea Citrus and Diet Snapple Peach Tea; five Starbucks Doubleshot packages; STōK Not Too Sweet, Chameleon Black, illy issimo Cappuccino, RISE Nitro Original Black/Oat Latte, Kitu Super Coffee Mocha, Bulletproof Vanilla and Death Wish Cold Brew; Naked Protein Zone/Berry Blast, Bolthouse Green Goodness, Odwalla Superfood; Barefoot Cabernet Sauvignon, Josh Cellars Chardonnay and a generic served Cabernet glass. Exact packages and serving form are recorded in `scripts/icons/families/canned-coffee-refreshments-13.mjs`.

All 30 package/serving references were inspected; full artwork and 40/56/96/155px light/dark sheets are in `review/batch-13-2026-11-14-01.png`, `review/batch-13-2026-11-14-sizes-light.png` and `review/batch-13-2026-11-14-sizes-dark.png`. Reviewed hashes are in `review/review.json`. New assets remain `needs-review`; final aesthetic approval and device review are pending. Build and validation pass for 335 authored assets. The production publisher dry run and live sync will be checked before/after merge.

Historical Diet Coke cans represent the discontinued 2018 US flavor line; they were not replaced with current flavors. Starbucks Vanilla is mapped to the documented 15 fl oz Energy Vanilla package, while Starbucks Espresso and Espresso & Cream use 6.5 fl oz cans. The other 43 pending rows remain in `coverage.json`; no artwork was assigned to an unresolved identity in this batch.

## Previous batch: 30 soda, energy, seltzer, beer and cocktail icons, 2026-11-14

**305 drafts authored; 73 catalog entries remain. 40 of 43 starters covered.**

Added 10 diet sodas plus Sprite Cherry; all three remaining 5-hour Energy variants; CELSIUS Cucumber Lime, Alani Nu Mimosa and Bang Rainbow Unicorn; White Claw Black Cherry/Mango/Natural Lime and Truly Wild Berry/Lemonade; Pacifico Clara and Dos Equis Lager Especial; Jack & Coke, High Noon Watermelon/Peach and Cutwater Lime Margarita/Vodka Mule; and Tito’s Soda Lime as a served highball. The starter 5-hour ENERGY Original now has an icon.

Deferred GHOST Energy x FaZe Berry because the inspected FaZe Berry product is G FUEL, while GHOST’s FaZe products use different names. Deferred White Claw Lime because its catalog has a separate Natural Lime and the brand’s “Lime” listing does not establish a distinct product. Both questions are in `identity-issues.json`; no substitute artwork was assigned. Three starters remain unresolved: Starbucks Frappuccino Mocha, Lipton Iced Tea and Tiger Sugar Brown Sugar Boba Milk Tea.

Inspected all 30 package/serving references and reviewed full artwork plus 40/56/96/155px tiles on light and dark surfaces. Batch sheets `review/batch-12-2026-11-14-01.png`, `review/batch-12-2026-11-14-sizes-light.png` and `review/batch-12-2026-11-14-sizes-dark.png`; `review/review.json` records exact hashes. New assets remain `needs-review`; final aesthetic and device review are pending. Build, SVG validation and review-sheet generation pass. Main’s current pipeline reads icons from the backend and publishes the full manifest when this change merges; no app export script exists in this main revision. Production sync and live catalog counts will be recorded after merge.

## Previous batch: 20 beer and refreshment icons plus Diet 7UP, 2026-11-13

**275 drafts authored; 103 catalog entries remain. 39 of 43 starters covered.**

Added 7 beer bottles, 3 beer cans, 8 refreshment products and both Hata Kosen Ramune 200mL glass bottles in `beer-expansion.mjs`, `beer-cans-expansion.mjs`, `refreshment-expansion.mjs` and `ramune.mjs`. Added Diet 7UP as a separately requested extra in `diet-seven-up.mjs`; its current US package is branded 7UP Zero Sugar, and the source records that catalog-to-package naming distinction. The wrong-brand Kimura 410mL Ramune photo was rejected; both Ramune references show the exact Hata Kosen Original and Melon package.

Inspected all21 package references and reviewed large artwork plus40/56/96/155px light/dark tiles with8%padding. Corrected the Ramune glass fill/pattern rendering before final review. `review/batch-11-2026-11-12-01.png` through `-05.png` and three `batch-11-large-2026-11-12` sheets show the batch; `review/review.json` records per-asset hashes. All254 prior asset hashes are unchanged. Final aesthetic approval and interactive device review remain pending; new records stay needs-review.

All eight Jarritos catalog drinks—Mandarin, Lime, Fruit Punch, Pineapple, Grapefruit, Guava, Tamarind and Watermelon—already have manifest icons. The automatic icons-sync job publishes the complete manifest on merge, so all eight ship with this batch. Icon build/validation, publisher dry run, typecheck and Expo web export pass locally. On the updated main base, a full local suite run had three 30-second timeouts in existing feed/comment tests; 1,119 app tests passed. Main CI is green; this rebased PR must pass its own CI before merge. No catalog contract or backend code changes in this batch; production reconciliation comes from the publish report.

## Latest batch: 20 Fresca, soda and juice icons, 2026-11-12

**254 drafts authored; 124 catalog entries remain. 39 of 43 starters covered.**

Prioritized both catalog Fresca drinks: Original Grapefruit Citrus and Black Cherry Citrus, each matched to its exact manufacturer original non-prebiotic US12oz can. Turquoise fan/scallop pattern, white/teal center and separate yellow/red flavor bands retained. Added three family recipes: `fresca.mjs` (2), `soda-final-expansion.mjs` (10), `juice-final-expansion.mjs` (8).

Other additions: 7UP Original, Reed’s Original Ginger Beer, Dr Pepper Cherry, Mountain Dew Code Red, Shasta Cola/Grape, Coca-Cola Vanilla/Vanilla Zero Sugar/Cherry Zero Sugar, Caffeine Free Diet Coke, Minute Maid Lemonade, V8 Original Vegetable Juice, historical V8 V-Fusion Strawberry Banana, Ocean Spray Cranberry Cocktail/Cran-Grape/Cran-Raspberry, Juicy Juice Apple and Hi-C Flashin’ Fruit Punch. Manufacturer references preferred; exact retailer fallback documented. Current Original7UP US revision explicitly selected; historical V-Fusion label sourced instead of substituting renamed current Blends. Reference photos individually inspected; lettering/illustrations are simplified vectors.

Deferred Zevia Mountain Twist (Mountain Zevia identity), Mountain Dew Spark (catalog Cherry Citrus versus Raspberry Lemonade), and DietRC (historical Diet versus current Zero Sugar) in durable identity issues, using other ready products to complete20. No guessed identities assigned artwork; earlier deferred queue retained.

Reviewed large artwork and40/56/96/155px light/dark tiles with8%padding. Refined Shasta/CodeRed/V-Fusion lettering fit, removed retailer DrPepper size overlay, and retained distinct Fresca flavor colors. Sheets `review/batch-10-2026-11-12-01.png` through `-04.png` plus two `batch-10-large-2026-11-12` sheets; exact reviewed hashes in `review/review.json`. All234 prior master/portableSVG/PNG hashes unchanged. Final aesthetic approval and interactive device review pending; records remain needs-review.

Build, validation, export freshness, app drift checks and release checks are recorded with final results in the release PR. No contract, backend, dependency or photo precedence changes. Counts describe repository catalog; live Postgres reconciliation remains pending.

## Latest batch: 20 classic soda icons, 2026-11-11

**234 drafts authored; 144 catalog entries remain. 39 of 43 starters covered.**

Added `scripts/icons/families/classic-soda-expansion.mjs`: A&W Root Beer/Cream Soda, Canada Dry Ginger Ale, Sunkist Orange, Crush Orange/Grape, Squirt, RC Cola, IBC Root Beer, Stewart’s Root Beer/Orange ’n Cream, Bundaberg Ginger Beer, Faygo Redpop/Rock & Rye, Barq’s Root Beer, Mug Root Beer, Vernors Ginger Soda, Big Red, Coca-Cola de Mexico, Boylan Original Birch Beer.

All20 exact reference images independently downloaded/visually inspected. Actual package families preserved:20oz PET A&W/Crush/Sunkist,24oz Faygo PET,12oz cans,12oz long-neck glass and12.7oz Bundaberg stubby ring-pull glass. Manufacturer sources used except documented retailer fallback for Barq’s, Mug, Vernors, Big Red and Mexican Coke. No literal retail size annotations or photo backdrops included. Brand lettering/fine illustration are original simplified vectors.

Researched remaining Tiger Sugar starter: catalog classic_milk_tea name conflicts with the café’s separate signature brown-sugar fresh-milk and tea-latte choices. Retained a new durable needs-identity-resolution record; did not guess which serving to draw. Other deferred identities remain unchanged.

Reviewed large renders and40/56/96/155px light/dark tiles at8%padding; refined Squirt/Vernors lettering, RC footer fit, cap colors and Bundaberg ring-pull. All214 previously shipped asset hashes remain unchanged. Sheets `review/batch-09-2026-11-11-01.png` through `-04.png` and `review/batch-09-large-2026-11-11-01.png` / `-02.png`; exact hashes in `review/review.json`. All new icons remain needs-review for final aesthetic approval; no browser/device session performed.

Build,234-asset validation and app export freshness passed. Release checks: isolated npm ci, npm run typecheck, npm test, ranking bundle:smoke/vectors check, Expo web export with CI placeholder config and bundle scan; final results/publication recorded in PR. No contract, database, dependency or precedence changes. Live Postgres reconciliation remains pending.

## Latest batch: 20 energy icons, 2026-11-11

**214 drafts authored; 164 catalog entries remain. 39 of 43 starters covered.**

Added `scripts/icons/families/energy-expansion.mjs` with Celsius Arctic Vibe, Peach Vibe, Kiwi Guava, Wild Berry and Cola (5); Alani Nu Breezeberry, Cosmic Stardust and 2026 Witch’s Brew (3); Bang Star Blast, Peach Mango and Blue Razz (3); Reign Melon Mania and Razzle Berry (2); GHOST Cherry Limeade and Sour Patch Kids Redberry (2); NOS Original, Rockstar Original, GURU Organic Original, C4 Frozen Bombsicle and Full Throttle Original (5).

Individually downloaded and inspected all exact references. Manufacturer first, retailer fallback for NOS/Reign/GHOST. Alani front views explicitly checked after side-panel candidates; Reign Razzle Berry single-can photo supplements supplier case image. Historical Reign/Redberry catalog identities retained with dated supporting product evidence; no current gummy/Sour Punch/Hydration substitution. Celsius uses exact manufacturer image family with 2023 directory dates. Catalog size unspecified; selected US12oz slim or16oz formats documented per recipe.

Reviewed all artwork large and at40/56/96/155px on light/dark tiles with8%padding. Refined GURU wordmark fit, GHOST logo/flavor separation and Witch’s Brew script. Sheets `review/batch-08-2026-11-11-01.png` through `-04.png` and `review/batch-08-large-2026-11-11-01.png` / `-02.png`; exact reviewed hashes in `review/review.json`. All194 prior assets unchanged. Final aesthetic approval and web-device review remain pending; records stay needs-review. No new unresolved identities assigned artwork; prior deferred queue preserved.

Build,214-asset validation, app export freshness and review-sheet generation passed. Release validation commands: `npm ci`, `npm run typecheck`, `npm test`, ranking `bundle:smoke` and `vectors -- --check`, Expo web export with CI placeholder configuration plus bundle scan. Exact results and publication status recorded in the release PR. No database, contract, dependency or app precedence changes; live Postgres reconciliation remains pending.

## Production release: 94 additional icons, 2026-11-10

**194 authored icons; 184 catalog entries remain; 39 of 43 starters covered.**

Integrated the locally authored, reference-checked batches onto current main. All 100 existing production SVG/PNG hashes are preserved, including the four recovered starter masters. Added 94 missing icons from nine family modules: starter-smoothies (6 new; its two already-shipped siblings remain owned by smoothie-starters), tea-expansion (10), juice-expansion (10), served-drinks (8), water-expansion (10), sparkling-bottles (10), hydration-expansion (10), sparkling-expansion (10), soda-expansion (20).

Exact reference evidence, package choices and uncertainty remain in each recipe. Retained original inspected hashes and batch-review records in review/review.json. OLIPOP explicitly uses the 9g-fiber package. Historical/representative retail packaging is documented. Catalog Tropicana Original/No Pulp overlap remains an open identity note; existing production Original retained. No metadata/database changes, photo replacement, contract edits, or unrelated backend work included. App precedence remains photo > UUID icon > category art.

Final aesthetic status remains needs-review; user explicitly authorized production publication. Release tests and deployment result are recorded in the PR.

## Latest batch: 4 recovered starters, 2026-11-04

**100 drafts authored; 278 catalog entries remain. 39 of 43 starters covered.** No new research. This batch recovers four starter icons that were authored in the batch-3 branch `design/beverage-icon-pilot` (PR #148) and never reached `main`: PR #160 expanded the collection 30 → 96 from the pre-batch-3 base and did not pick them up, so these four products sat in `coverage.json` as `needs-reference` while finished, reference-checked artwork for them already existed.

- `juice-starters.mjs`: Tropicana Orange Juice Original (1).
- `smoothie-starters.mjs`: Jamba Mango-a-go-go and Bolthouse Farms Strawberry Banana (2).
- `cafe-milk-tea.mjs`: Kung Fu Tea Classic Milk Tea (1).

The recipes were copied from the batch-3 modules with only the already-authored siblings removed; `scripts/icons/style.mjs` and `export-app.mjs` are byte-identical between the two branches, so the shared primitives are unchanged. Every rebuilt `svg`, `portable-svg` and `png` hash matches the hash batch 3 recorded on 2026-11-01, which proves this is the same artwork that was reviewed then rather than a redraw. All 96 pre-existing asset hashes are unchanged.

**Starbucks Frappuccino Mocha was deliberately not recovered.** Batch 3 drew it as the bottled US 13.7 fl oz glass bottle, but the catalog row carries leaf `blended_coffee` with `frapp|frappe|mocha frappuccino` aliases and no bottled qualifier, and `identity-issues.json` already defers it on exactly that café-versus-bottled ambiguity. Drawing the bottle would turn an unresolved identity into an apparently verified one, so the deferral stands and the starter count is 39, not 40.

Full-size artwork and a 40/56/96/155px sheet were visually inspected for all four. Open aesthetic notes, recorded in `review/review.json`: the Jamba white spiral reads as an ambiguous loop at 96/155px with no wordmark present (it is fine at 40/56px); Kung Fu Tea is drawn without pearls although the catalog category is `boba`, per batch 3's note that toppings are customizable and the official card shows no pearl layer; and Tropicana Original is drawn as flagship Pure Premium No Pulp while the catalog also carries separate `-no-pulp` and `-some-pulp` rows. Records remain `needs-review`; final aesthetic approval and native-device review are still pending.

Built and validated all 100 assets, regenerated contact sheets, exported 4 app SVGs and UUID entries, and passed export freshness plus the app icon tests. Original prototype unchanged; live Postgres inventory reconciliation still pending.

## Previous batch: 28 researched variants, 2026-11-02

**96 drafts authored; 282 catalog entries remain. 35 of 43 starters covered.** Added 28 individually researched icons in four disjoint family modules:

- `jarritos-variants.mjs`: Lime, Fruit Punch, Pineapple, Grapefruit, Guava, Tamarind and Watermelon (7).
- `lacroix-variants.mjs`: Coconut, Berry, Mango, Passionfruit, Cran-Raspberry, Lemon, Orange, Key Lime, Pure and Peach-Pear (10).
- `energy-variants.mjs`: Red Bull Sugarfree/Tropical/Watermelon, Monster Zero Ultra/Mango Loco/Pipeline Punch/Khaotic and Celsius Sparkling Watermelon (8).
- `kombucha-batch.mjs`: GT’s SYNERGY Gingerade, Trilogy and Guava Goddess (3).

All exact reference images were downloaded and independently visually inspected. Manufacturer images are preferred, with retailer/supplier fallbacks and artwork revision uncertainty documented per product. Distinct Jarritos liquid colors, glass tint and photographed open/capped states are preserved. LaCroix preserves flavor-specific washes, brushwork and headers; an exact older Cran-Raspberry can is documented rather than substituting current Razz-Cranberry packaging. Energy variants have independently checked patterns, typography and can sizes; Red Bull editions are not recolored Original cans. Kombucha bottles retain silver pointed labels, flavor flower art and distinct warm/rainbow/pink finishes; marketing halos are excluded.

Monster Peachy Keen was deferred because the catalog calls it Juice while the manufacturer identifies Ultra/zero sugar. Celsius Watermelon replaced it in this batch. The conflict is retained in `identity-issues.json`, bringing the durable deferred-identity record count to six. No artwork is assigned to unresolved UUIDs.

Coordinator reviewed all new renders and the 40/56/96/155px light/dark tiles with 8% padding; refined the Trilogy rainbow lettering and Gingerade ornamental rings. All 68 prior reviewed PNG/portable-SVG hashes remain unchanged. Supplemental previews are `review/large-batch-02-2026-11-02-01.png` through `-04.png`; exact reviewed hashes are appended to `review/review.json`. Final aesthetic approval and native-device review remain pending, so records remain `needs-review`.

Built and validated all 96 assets, regenerated contact sheets, exported 28 app SVGs and UUID entries, and passed export freshness plus all **99 app icon tests**. Original prototype remains unchanged; live Postgres inventory reconciliation is still pending. Icon publication uses the dedicated `design/beverage-icons-catalog` branch with Arjun Cheema <arjuncheema@live.com>; GitHub confirmed author/committer account `acheema5`. The initial commit publishes the prior 38 additions and skill; this batch follows separately.

## Previous batch: 29-icon catalog expansion, 2026-11-02

**68 drafts authored; 310 catalog entries remain. 34 of 43 starters covered.** Added 29 individually researched icons in four disjoint recipe modules, using the existing shared primitives and asset locations:

- `gatorade-batch.mjs`: Lemon Lime, Fruit Punch, Orange, Cool Blue, Glacier Freeze, Fierce Grape, Zero Lemon Lime and Zero Grape (8).
- `coffee-batch.mjs`: Dunkin bottled Original/Mocha/French Vanilla and La Colombe Original/Mocha/Vanilla/Oat Milk (7).
- `tea-batch.mjs`: AriZona Green/Sweet/Peach/Raspberry/Diet Green and Pure Leaf Sweet/Lemon (7).
- `juice-batch.mjs`: Simply Orange/Lemonade/Limeade/Apple/Grapefruit and Welch’s Concord Grape/White Grape (7).

All 29 references were downloaded and visually inspected independently. Manufacturer evidence is used where available; documented retailer fallbacks cover unavailable manufacturer artwork. Family workers owned disjoint recipes; the coordinator integrated, built and reviewed the combined batch. Each record retains source URLs, inspection date, package choice and simplifications. Distinct can, carafe, contoured PET, coffee-bottle and handled gallon silhouettes follow their own references.

Notable explicit package choices: Gatorade uses 28oz contoured bottles, with an older lower label retained for Fruit Punch and distinct Zero wraps; La Colombe plain dairy/oat rows use documented current unflavored Everyday packages; Simply Orange uses the manufacturer 46oz Pulp Free package, Apple the current Winter Edition label, other Simply flavors 52oz, and Welch’s 64oz. Fine lettering and illustration details are simplified original vectors. Final aesthetic approval and native-device review remain pending; records stay `needs-review`.

Five identities were deferred and are retained with inspected candidate evidence in `identity-issues.json`: four Starbucks Frappuccino rows have unresolved café-versus-bottled serving identity, and AriZona Half & Half has unspecified formulation while the inspected bottle says LITE. No artwork is assigned to those UUIDs. They remain in pending coverage; substitutes with clear identities filled this batch.

Reviewed all new renders and 40/56/96/155px light/dark tiles with 8% padding. Refined juice caps, fruit/lettering fit, Orange-specific seal wording and La Colombe arc spacing. Supplemental batch previews: `review/large-batch-2026-11-02-01.png` through `-04.png`. Exact reviewed hashes are appended to `review/review.json`. All 39 previously reviewed PNG/portable-SVG hashes remain unchanged.

Built and validated all 68 assets; regenerated full and batch review sheets; exported 29 app SVGs and UUID map entries; export freshness and all **71 app icon tests passed**. Original prototype remains unchanged. Live Postgres reconciliation is still pending. Future catalog batches default to roughly 20–30 products, prioritizing remaining starters and related families; do not guess identities to meet the count.

## Energy drinks and Zero Sugar batch: 2026-11-02

**39 drafts authored; 339 catalog entries remain. 30 of 43 starters covered.** Added Dr Pepper Zero Sugar to `scripts/icons/families/dr-pepper.mjs` and Monster Energy Original, Celsius Sparkling Orange and Alani Nu Hawaiian Shaved Ice in `scripts/icons/families/energy-starters.mjs`. SVG masters, portable SVGs, PNGs and app exports remain alongside the existing collection.

Individually inspected all four product references. Monster follows the manufacturer 16oz black/green-claw can with green pull tab. Alani follows the manufacturer 12oz purple/pink tropical package with vertical script, strawberries, coconut halves, leaves and hibiscus. Celsius follows the documented retailer 12oz white/silver Orange can with orange/gray C, orange slice and black lower band; manufacturer artwork downloads returned 403 and the retailer packaging revision date is unverified. Dr Pepper Zero Sugar uses the inspected black/burgundy football-season can, distinguished from both Original and Diet. Each recipe records its evidence and simplifications.

Reviewed the four renders against references and the shared style, including 40/56/96/155px light/dark sheets. Corrected the Alani wordmark placement and Zero Sugar neck/base treatment. Brand lettering, symbols and fine illustrations are simplified original vector interpretations. Final aesthetic approval and native-device review remain pending; records remain `needs-review`.

Built and validated all 39 assets, regenerated review sheets, exported the four app SVGs/UUID mappings and passed export freshness plus all 42 app icon tests. Prior reviewed asset PNG/portable-SVG hashes remain unchanged. Live Postgres reconciliation remains pending. Next starter priorities include Tropicana and Welch’s juices, 5-hour Energy (resolve Original flavor), RTD coffees, smoothies, teas and branded boba.

## Mountain Dew batch: 2026-11-02

**35 drafts authored; 343 catalog entries remain. 26 of 43 starters covered.** Added Mountain Dew Original, Diet Mountain Dew and Mountain Dew Baja Blast in `scripts/icons/families/mountain-dew.mjs`, beside the existing family recipes. All three use individually inspected current US 12 fl oz retailer can photos, with the full MOUNTAIN DEW name rather than legacy MTN lettering. Original has green mountain/forest art, Diet has silver/snowy mountain art, and Baja Blast has teal surf, lime slices and a yellow base strip. Manufacturer pages were consulted first; direct manufacturer artwork retrieval returned 403/404, so the recipes retain inspected retailer evidence.

Compared all three renders with their product photos and the shared style, then inspected 40/56/96/155px light/dark sheets. Refined the wordmark widths to preserve readable first letters within the can face. Brand lettering, scenery and fine package details are simplified original vector interpretations. Final aesthetic approval and native-device review remain pending; records remain `needs-review`.

Built and validated all 35 assets; regenerated review sheets; exported the three portable SVGs into `app/public/bev-icons/` and regenerated UUID mappings. Export freshness check and all 38 app icon tests passed. Live Postgres inventory reconciliation remains pending. Next starter priorities include Dr Pepper Zero Sugar, juices and energy drinks, plus the branded-boba pilot below.

## Dr Pepper batch: 2026-11-02

**32 drafts authored; 346 catalog entries remain. 23 of 43 starters covered.** Added Dr Pepper Original and Diet Dr Pepper in `scripts/icons/families/dr-pepper.mjs`. Each uses its own visually inspected Kroger US 12 fl oz packshot, including the observed seasonal football graphics. The manufacturer products page returned 403. Original uses burgundy halftone artwork and a white 23 badge; Diet uses a silver face, burgundy bands and a Diet badge. Pinned-font brand lettering is simplified; final aesthetic approval and native-device review remain pending.

Reviewed both renders against their references and the shared style at 40/56/96/155px on light/dark surfaces. Built and validated all 32 assets, regenerated review sheets, exported both app icons and UUID mappings, and passed the app drift test (35 tests). Live Postgres reconciliation remains pending. Next starter priorities include Mountain Dew and Diet Mountain Dew, plus the branded-boba pilot below.

The maintained skill is now discoverable through `.agents/skills/bevi-beverage-icons`; invoke `$bevi-beverage-icons` in this repository. The following checkpoint records the earlier 30-icon batch.

2026-10-31. **30 reference-checked draft icons authored; 348 catalog entries remain.** 21 of 43 starters are covered. The original 12 received positive user feedback; the next 18 were added in this batch. Records remain `needs-review` for final approval and native integration. Live Postgres inventory reconciliation is still pending; the inspected Neo4j database has no beverage nodes.

Open [the review gallery](index.html) or the overview sheets: [1](review/overview-01.png), [2](review/overview-02.png), [3](review/overview-03.png). Gallery controls filter by drink/brand/family, change tile size and switch light/dark/checkerboard surfaces. Individual cards link to masters, PNGs and product evidence. The gallery's markup, links and script syntax were checked; interactive browser execution was unavailable. The artwork itself was rasterized and visually inspected.

## Original 12

- Jarritos Mandarin — clear glass, orange soda, open serving as in manufacturer photo.
- Generic Matcha Latte with Boba — unbranded glass, pale green milk tea, ice and pearls.
- FIJI Natural Artesian Water — 500mL square PET bottle.
- OLIPOP Vintage Cola — explicitly selected 9g-fiber US 12oz formula; catalog formulation remains ambiguous.
- Pure Leaf Unsweetened — US 18.5oz PET bottle, black cap and green/black label.
- Red Bull Original — US 250mL / 8.4oz slim can.
- Spindrift Lemon, Grapefruit and Raspberry Lime — each checked against its own 2026 manufacturer can image.
- Topo Chico Original — 12oz mineral-water bottle with yellow cap/label, green-tinted glass.
- Vita Coco Original — 1L carton, blue cap.
- Yakult Original — US 80mL cream bottle with red foil cap.

## Added in batch 2

- Coca-Cola Classic, Diet Coke and Coke Zero Sugar — US 12oz cans, individually inspected current color/lettering treatments.
- Pepsi, Diet Pepsi and Pepsi Zero Sugar — US 12oz cans with the current roundel wordmark; distinct blue, silver and black finishes.
- Sprite and Sprite Zero Sugar — green US 12oz cans with white and black lettering respectively.
- Fanta Orange — US 12oz can with angular blue/white mark and orange illustration.
- Starry Lemon Lime — explicitly selected US 16oz sleek can; Starry Zero Sugar — US 12oz standard can. The format difference follows the inspected manufacturer references.
- LaCroix Pamplemousse and Lime — independently inspected 12oz cans; custom script and flavor-specific brushwork.
- bubly Lime — green 12oz can with yellow-green bubbles and white wordmark.
- Liquid Death Mountain Water Still — white/navy/gold US 19.2oz tallboy, simplified melting skull and blackletter.
- S.Pellegrino Original — US 500mL green-glass bottle, shoulder medallion, blue lower label and red star.
- La Marca Prosecco — 750mL DOC bottle with silver foil and blue labels. The manufacturer image filename contains “DemiSec,” but its visible label and linking page identify flagship DOC; this discrepancy is recorded in the recipe.
- Generic Margarita — unbranded classic on-the-rocks lowball, pale cloudy liquid, ice, salt rim and lime garnish; one documented serving, not a frozen variation.

Workers owned disjoint family modules. A separate visual reviewer compared all 16 new soda/water icons to their source photos and reviewed every small-size sheet. The coordinator reviewed the wine/cocktail family and the combined gallery. Refined Fanta letter fit, Liquid Death lettering/skull, LaCroix script, Starry letter proportions, silver foil and the lime garnish. Manufacturer and retailer photos are reference evidence; only original vector artwork and exports are committed.

## Files and repeatable commands

- `scripts/icons/style.mjs`: shared rendering primitives, version `bevi-dimensional-v1`.
- `scripts/icons/families/*.mjs`: editable product recipes and durable reference evidence. These are the source of truth for authored icons. Do not edit generated assets or manifest directly.
- `svg/`: editable SVG masters with text.
- `portable-svg/`: outlined text, no font dependency. Use these for portable SVG delivery; use as external images, or namespace IDs per instance if inlining.
- `png/`: transparent 600 × 780 exports generated from the outlined SVGs.
- `manifest.json`: UUID → assets, hashes, references, package choices and review status. Font hashes and renderer version record the export environment.
- `coverage.json`: remaining catalog UUIDs/slugs and starter flags. Inventory regeneration never overwrites authored references in the family modules.
- `review/`: full overview, small-size light/dark sheets and the visual-review record.

From the repository root:

```sh
npm install --prefix /tmp/bevi-icon-tools --cache /tmp/bevi-icon-npm-cache --no-save @resvg/resvg-js@2.6.2
node --experimental-strip-types scripts/icons/build.mjs
node scripts/icons/validate.mjs
python3 scripts/icons/review.py
```

Pillow is available in the current Python environment. Export uses explicitly listed macOS Arial/Georgia/Times fonts and records hashes. No runtime dependency was added to the app. Another OS needs an equivalent pinned font setup; existing outlined SVGs/PNGs remain portable.

Validation passed for 30 unique catalog mappings, complete authored/pending partition of 378 IDs, reference metadata, output hashes, parseable SVGs, transparent corners/nonempty pixels, dimensions and byte-identical PNG regeneration from outlined SVGs without fonts. Original `index.html` still matches its frozen SHA256.

Visual review covered all 30 icons and 40/56/96/155px square tiles with 8% padding on light and dark backgrounds. Fine lettering remains supplementary at small sizes. Package lettering that wraps beyond the can face is intentionally clipped to its body, matching the inspected source. Final aesthetic approval of the new 18 and Expo/native behavior remain pending. The original 12 assets and root prototype are unchanged. No database, app or photo metadata was changed.

## Resume here

1. Inspect all three overview sheets and per-product evidence before extending a family. Preserve the original prototype and existing approved direction.
2. Complete the remaining branded-boba pilot: Tiger Sugar Brown Sugar Boba Milk Tea. Kung Fu Tea is another pending starter; both require actual café-specific serving references.
3. Prioritize the 22 remaining starters in `coverage.json`: Dr Pepper / Mountain Dew variants, juices, energy drinks, RTD coffees, smoothies, teas, boba, Gatorade and GT's Gingerade. None is claimed complete by this batch.
4. Assign disjoint UUID/slug groups. Add family modules exporting `records`; keep shared primitives coordinator-owned. Research each exact package instead of recoloring from a category assumption.
5. Rebuild, validate, inspect overview and small-size sheets, then update `review/review.json` with the exact reviewed hashes. Keep references and unresolved choices in recipes, not the generated inventory.
6. After each batch run `npm run icons:publish -- --dry-run` and commit `design/beverage-icons/`; merging to `main` publishes it through `icons-sync`. The app picks a Bev's image as photo > icon > category art, so real photos are never replaced (see the README's "Publish to the backend").

All resumed worker output is integrated into four new family modules (`colas`, `citrus-sodas`, `sparkling-starters`, `wine-cocktail`). No hidden worker batch remains to recover. The full reusable skill remains in `skill/SKILL.md`.

## Bloom Sparkling Energy — 2026-12-09

Added nine flavors of Bloom Nutrition Sparkling Energy (Crisp Apple, Strawberry Watermelon, Shirley Temple, Raspberry Lemon, Glacier Crush, Peach Mango, Cherry Lime, Juicy Orange, Strawberry Shortie): US 12 fl oz sleek cans, category `energy`, leaf `performance_energy`. Catalog now 390 rows; icon collection 347 authored / 43 pending. Each icon was drawn from the manufacturer's single-can packshot; the wordmark comes from the manufacturer's flat vector logo. One module per flavor (`scripts/icons/families/bloom-energy-*.mjs`), all sharing one inlined can and mark kit. Review sheet: `review/bloom-sparkling-energy-2026-12-09.png`. The paginated `review/overview-*` and `sizes-*` sheets were not regenerated.

Validation: catalog validate (390), seed migration check, icon build and validate (347), icon publisher dry run.
