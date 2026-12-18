[Playbook](README.md) · [Roadmap](ROADMAP.md) · [Previous](09-social-and-personal.md) · [Next](11-catalog-and-creators.md)

# Places, orders and reliable logging

**Proposal guide.** See [maps](03-map-and-reminders.md) and [drink orders](02-logging-and-orders.md) for what exists. The links to order controls, nearby reminders and place highlights below use the [pending PR stack](README.md#open-work-in-dependency-order). Confirm which parent changes are available before extending them.

Use the same fixture across these projects. Make two nearby branches with identical names. Branch A lists the drink, branch B has only a directory entry. Give a viewer a saved drink, an unrelated ranked drink and a private oat-milk usual for that ranked drink. Add one place with unknown hours, one near the coverage boundary, one closed at the chosen time and a second account with no location permission. Include a packaged soda without a shop.

## Branch menus, prices and seasonal availability

**First version.** At one branch, show whether a drink is listed and when the listing was last confirmed. Work from [venue types](../../shared/src/types.ts), [venue client](../../packages/api/src/venues.ts), [curation](../../scripts/venues/curation-core.ts) and the [place sheet](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/BevdPlaceSheet.tsx). A directory match, a chain assortment and a verified branch listing support different claims.

| Evidence | Show | Avoid |
|---|---|---|
| Only a directory match | Name, validated branch address, directions if available | Inventing a menu from nearby visits |
| Chain listing | “Listed by this chain” with a source if permitted | Assuming both branches have it today |
| Dated branch confirmation | “Listed at this location” and date | Guaranteeing availability |
| Expired or disputed evidence | “Check with the store” and a verified outbound action if present | Boosting the pin or sending a saved-item alert on expired evidence |

1. Define permitted sources and who can review changes. Start with a small curated pilot. Store a stable branch ID, canonical Bev ID, evidence kind, observation time, optional end date and moderation state. Keep source history separate from the current serving projection.
2. If prices become useful, include currency, amount in minor units, portion basis, observation date and whether it is estimated. Keep the catalog price tier independent. Compare only compatible sizes and currencies. Omit the comparison when the serving is ambiguous.
3. Add optional fields or a separate read in the contract. Resolve merges and visibility before pagination. Use the same freshness rule for detail, saved-item highlighting and reminder eligibility. Cache expiry must respect the earliest affected end date. A scheduled refresh alone can lag past an item's season.
4. Test a limited summer SKU, midnight in the branch time zone, price missing, two sizes, a recent correction and an expired claim. Verify older clients still read the previous assortment. Disable the new badge and retain the base venue and directions on a failed import.

**Maintain.** Track the fraction of pilot listings with evidence still inside the chosen freshness window. Review a sample of corrections. Retire a source if re-verification is unreliable or its usage terms no longer cover the display. Never infer stock from someone’s photo.

## Hours and place corrections

The existing [shared hours parser](../../shared/src/hours.ts), [importer](../../scripts/venues/import-core.ts) and [SQL hours evaluator](../../supabase/migrations/20261102000400_venues_read.sql) agree on a limited grammar. Unknown hours are expected. Keep a distinct “Hours unknown” state. A source timestamp and a parsed weekly rule do not establish holiday hours.

- Extend one rule at a time. For an overnight interval, test the late evening and the next morning, including Sunday into Monday. Agree on inclusivity at closing time, exceptions, daylight changes and local time zone. Update TypeScript, SQL, importer and [test double](../../app/src/testing/fakeApi) together. Recompute affected known/unknown flags.
- Add **Suggest a correction** for an incorrect address, permanent closure, missing listing or wrong hours. Reuse the signed-in reporting pattern in [SafetyFlow](../../app/src/features/safety/SafetyFlow.tsx) with an explicitly supported venue target. Keep suggested changes private for review. A report should never directly hide a branch or rewrite a public menu.
- Test [venue reads](../../supabase/tests/27_venues_read.test.sql), [venue data](../../supabase/tests/29_venues_data.test.sql) and [client mapping](../../packages/api/test/venues.test.ts). For a confirmed closure, remove new directions and reminder eligibility, keep historical labels meaningful and invalidate active pins. A mistaken change needs a reversible decision record.

## Compare nearby places

Start with **two or three selected branches** in the current session. On the map sheet add Compare and on the fallback list expose the same action. Reuse [place links](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/placeLinks.ts), [discovery](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/useDiscoverPlaces.ts) and [personal highlights](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/highlights.ts). Keep the selected branch IDs stable across panning. A map position, provider result order or display name is never the identity.

Show evidence, hours, distance when available, relevant items and one directions action per branch. Label straight-line distance. Add travel times only with an approved route source, an agreed travel mode, expiry and request budget. With no position, compare by branch, hours and menu. Open directions exclusively on tap.

**Test and maintain.** Branch A and B may have the same name yet distinct menus. Verify a selected item that disappears after a refresh, two rapid searches returning in reverse order, web provider failure, keyboard selection and returning from another app. Keep directions usable independently. Remove the comparison entry if it gives stale evidence or causes disproportionate map calls. A group version should share selected public branches only, never the creator’s live position or private matches.

## Larger maps and new cities

1. Split tests into the curated assortment map and broader place lookup. [The catalog viewport](../../shared/src/api.ts) uses NYC bounds. [The later place-search migration](../../supabase/migrations/20261119193000_venue_search.sql) widened storage support. Inspect the effective definition of each query and importer before changing a boundary. Avoid globally relaxing a constant to add one area.
2. For personal history, use [the bounds-aware design](08-scaling-and-reliability.md#maps-reminders-and-gather). Return visible clusters or bounded pins with an explicit indication of more results. Scope by viewer, friends and filter. Cancel old searches and enrich just the viewport or visible list rows. Paginate visits separately.
3. Pilot a neighborhood with known expected branches, a reference time zone and an approved source. Reconcile external identifiers across providers. Review ambiguous address matches by hand. Keep source attribution, terms, refresh cadence and fallback explicit. Verify [place search](../../packages/api/src/places.ts), [the provider function](../../supabase/functions/places) and [import tests](../../scripts/venues/import-core.test.ts).
4. Compare coverage, duplicated branches, missing menus, median and tail viewport cost, calls per pan, and the oldest visible visit. Verify a person can pan to an older place even after more than 1,000 other venues have appeared. If quality drops, stop admitting the new region’s menu results while retaining valid saved visits and directory search.

## Reminder preferences and quiet hours

The pending [nearby flow](03-map-and-reminders.md#optional-nearby-suggestions-on-supported-devices) is optional and local to an installation. Extend [preferences](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/preferences.ts), [decision rules](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/rules.ts) and [delivery](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/reminders.ts) together. First allow people to **narrow** the existing delivery window or pause reminders. A preference migration should never expand an old grant.

Combine the current account, chosen mode, platform support, explicit permissions, settings pause, local day, available activity evidence, proximity, movement, eligible places and the shared per-installation limit. Re-evaluate after awaits and immediately before delivery. Suppress on ambiguity. A saved-item reminder should lose eligibility when the last matching item is removed. Do not add a server-side trail of movement to coordinate devices.

Run [reminder tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/__tests__/reminders.test.ts) with a fixed clock for midnight, overnight quiet hours, travel, daylight changes, two overlapping callbacks, a log completed in flight and simultaneous general and saved alerts. Verify the actual OS settings, entry event, opt-out and signed-out state on a compatible build. If delivery becomes unreliable, stop registration and remove scheduled work through the supported native path. Preserve map browsing and other notification preferences.

## Log a usual from a venue

Use [order rules](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/DRINK-ORDERS.md), [usual actions](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/UsualActions.tsx), [QuickLog](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/QuickLog.tsx) and [place sheet](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/BevdPlaceSheet.tsx). The action records a drink in Bevi. A purchase or store order would be a separate product.

1. After the viewer opens a branch, intersect their **own** available presets with canonical, eligible drinks on the current branch’s menu. Do this privately. Never add preset data to responses other people can read.
2. On “Log my usual here,” open a review showing the drink, preparation, selected branch and post audience. Preselect only the current preparation. Confirm the venue. Never inherit an earlier caption, photo, order price or historical score.
3. Recheck the ranking, branch, preset revision, audience and server support at confirmation. A successful submit makes one occasion. Undo removes only that occasion. If the ranking is gone, offer the explicit ranking flow. If an order write is unavailable, keep the text for the user.
4. If a preparation repeats during the same active session and no identical preset exists, try a dismissible **Save as usual** suggestion. The pending explicit action already handles identical saves. Do not add background observation to discover repeats. Respect the current limit of 30 and zero sweetness or no ice.

Test a menu change while the sheet is open, a preset edited elsewhere, missing location, denied permission, duplicate tap, expiration and account switch. Run [usual tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/__tests__/UsualsScreen.test.tsx) and [order SQL tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/supabase/tests/77_drink_orders.test.sql). Measure taps to a correct repeat and accidental edits to rankings. If shortcuts cause confusion, remove them and keep the existing composer.

## Interrupted posts and drafts

[Drafts](../../app/src/features/drafts/storage.ts) currently expire after seven days. Web skips local photo bytes. The pending quick-log receipt is held in memory. [Occasion writes](../../supabase/migrations/20261210000800_tasting_posts.sql) have an owner-scoped request ID. Main ranking and re-ranking need a separate operation identity before durable retry is safe.

| Point of interruption | Next screen | Safe action |
|---|---|---|
| Before upload | Editable draft with any missing-photo warning | Reattach missing assets and review |
| Uploaded but not yet sent | Local draft with attachment state | Check ownership and lifetime. Reserve again if necessary. |
| Sent, response lost | “Checking whether it posted” | Ask an owner-only status read for the same intent. Never infer success from an identical note or drink. |
| Committed | Link to the existing event | Restore that receipt. Do not create another post. |
| Definitely rejected | Recoverable editor with reason | Correct invalid input. Start a new intent if the payload changed. |
| Unknown, expired or different account | Neutral pending or unavailable view | Keep automatic submission off. Hide another person's local state. |

First build **manual reconciliation**. Define a stable operation ID, account, operation kind, payload comparison, committed result, retention window and behavior after deletion. Ensure the server can distinguish a retry from an intentional second post. Keep the deduplication window at least as long as the offered retry period. Prevent stale retries from recreating an event after Undo. Couple upload expiry and reference checks to that period.

Run [draft tests](../../app/src/features/drafts/__tests__/storage.test.ts), [tasting tests](../../packages/api/test/tastings.test.ts) and the [ranking write checks](BENCHMARKS.md#ranking-writes). Kill the app before send, after commit and before receipt display. Simulate two devices. Test full storage, an expired photo and sign-out. Retire any unattended retry first if duplicate events appear. Keep a way to inspect potentially committed work.

## Private log audience

This is a product and data-model decision. A safe first delivery would support an **owner-only occasion** for a previously ranked drink, with no effect on the visibility of the existing preference. A private ranking would have larger implications for personal lists, taste comparison, recommendations and leaderboards. Explain that difference before showing either choice.

Define a new write that rejects unsupported privacy semantics. Consider a separate owner-only record and private media storage if current event or public media paths cannot enforce the boundary. Do not write a regular feed event and attempt to hide it in the app. List every projection including the legacy feed family, Explore, single post, profile, location, comments, push, images, counts, founder reports and exports. Decide what deletion and later sharing mean. A change from private to public needs a new explicit confirmation.

Verify as the owner, a follower, an unrelated account, a blocked viewer and a legacy client. Use fixture URLs and test both direct media and cached reads. Test sign-out, deletion, old backend and a client update halfway through editing. Any unauthorized disclosure blocks launch. Disable new private writes if necessary, preserve protected reads and never downgrade existing content to public.

[Playbook](README.md) · [Maintenance](MAINTENANCE.md) · [Next](11-catalog-and-creators.md)
