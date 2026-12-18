[Feature playbook](README.md) · [Previous](02-logging-and-orders.md) · [Next](04-ranking-and-recommendations.md)

# Map discovery, personal pins and nearby reminders

[Roadmap](ROADMAP.md) · [Menus, new cities, corrections and quieter alerts](10-places-and-logging.md)

**Goal.** Help someone choose a drink at a real branch, understand why it is relevant and get there. A map must remain useful when the person declines location access, a map provider fails or menu data is incomplete.

## Locate the right surface

**Main and Gather at this snapshot.** The [Map route](../../app/src/app/%28tabs%29/map/index.tsx) opens [BevdMapScreen](../../app/src/features/places/BevdMapScreen.tsx). The [native canvas](../../app/src/features/places/BevdCanvas.tsx) uses `react-native-maps`. The [web canvas](../../app/src/features/places/BevdCanvas.web.tsx) shows place rows. Both open [BevdPlaceSheet](../../app/src/features/places/BevdPlaceSheet.tsx). [Map helpers](../../app/src/features/map) also exist. Trace the route before changing a renderer. Gather’s illustrated walk is a design example.

**Pending stack.** [#409](https://github.com/mbwiller/bevi/pull/409) expands the interaction, [#410](https://github.com/mbwiller/bevi/pull/410) adds native task support and [#411](https://github.com/mbwiller/bevi/pull/411) introduces nearby suggestions. [#412](https://github.com/mbwiller/bevi/pull/412) and [#414](https://github.com/mbwiller/bevi/pull/414) define and implement place signals. [#418](https://github.com/mbwiller/bevi/pull/418) displays them. [#419](https://github.com/mbwiller/bevi/pull/419) adds the separate saved-drink reminder. Use the pinned files below to reconstruct their combined behavior after branches move.

## Discover a branch, inspect it and open directions

1. [Map screen](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/BevdMapScreen.tsx) owns scope, visible region, query, selection and deep links. Keep You, Friends and Discover distinct. A change of scope invalidates incompatible selection. Use venue IDs, including when multiple branches have the same name.
2. [Discovery](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/useDiscoverPlaces.ts) combines directory search with in-view catalog data where covered. It checks NYC bounds for the catalog and omits stale placeholder results. Preserve an explicit search-area action, deduplicate by branch in [mapPlaces](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/mapPlaces.ts) and keep camera updates in [mapCamera](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/mapCamera.ts). Avoid a network search on every drag frame.
3. [Native](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/BevdCanvas.tsx) and [web](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/BevdCanvas.web.tsx) share pin and sheet semantics. Web map configuration reads `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` and `EXPO_PUBLIC_GOOGLE_MAP_ID`. Use the repository’s ignored local configuration. Keep the list usable on a missing key or provider rejection, including a late failure. Verify attribution, grouped pins, selection, accessible labels, zoom, keyboard focus and long addresses.
4. [PlaceActions](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/PlaceActions.tsx) and [placeLinks](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/placeLinks.ts) separate directions, an external map listing and the venue website. Directions target validated branch coordinates. The listing uses a name and address or the coordinates. A Bevi venue ID cannot substitute for a Google Place ID. Keep missing or invalid actions unavailable. Never open an arbitrary website supplied by a card without the existing URL checks.
5. Preserve a user’s selection when returning from directions. Verify a known branch, invalid coordinates, two nearby locations of one chain, a directory-only store and a missing website. Tapping a pin should first expose the store, its evidence and available actions.

## Personal map signals

Use [the contract](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/src/orders.ts), [API](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/api/src/placeSignals.ts), [SQL](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/supabase/migrations/20261217000200_personal_place_signals.sql), [hook](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/api/hooks/venueHighlights.ts) and [label builder](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/highlights.ts). Require `venueHighlightsEnabled`. Scope caches to the viewer, batch visible IDs up to `MAX_HIGHLIGHT_VENUES` (100 here) and allow a plain place row when there is no evidence.

| Signal | What the label may say | Refresh after |
|---|---|---|
| Saved | Visible, unranked Want to Try items appear on a branch or chain menu. A listing does not confirm stock. | Save, unsave, rank, catalog merge or menu update |
| Friends | Distinct, still-visible followed people currently Loved a drink at that branch. A visit alone is insufficient. | Follow, unfollow, block, rating or location change |
| Prediction | Name the unranked menu drink and mark the estimate. Require viewer eligibility and at least 0.25 confidence at this snapshot. The score belongs to the drink. | Ranking, taste feedback, hide action or refreshed snapshot |

For nearby saved results, filter menu evidence *before* limiting by distance. Search from a rounded center. On the phone, verify distance and the presence of a real matching item again. Check restrictions after every refresh. If a user removes their last matching bookmark, discard the badge and update monitoring. Avoid exposing a stale result from another account.

## Optional nearby suggestions on supported devices

The pending feature uses region events and local notifications. A location grant for Map does not opt anyone into background reminders. General suggestions and saved-drink alerts are independent settings. Both share a **single daily limit per installation**. A user with two phones has two installations. Region delivery depends on the OS. There is no promise of an alert every day.

| Stage | Files and rule to preserve |
|---|---|
| Enable | [Settings](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/NearbySetting.tsx), [preferences](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/preferences.ts), [native config](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/app.config.ts) and [plugin](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/plugins/withRegionMonitoring.js). Ask for notification and background location permissions from an explicit action. Denial leaves ordinary map browsing available. A second failed opt-in must preserve the first choice. |
| Register | [Task](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/task.ts) and [reminders](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/reminders.ts) own startup, account and cleanup. Recheck ownership after network work. Stop monitoring on sign-out, loss of permission, opt-out or pause. Do not prompt on refresh. Keep web implementations inactive. |
| Choose places | [Rules](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/rules.ts) use nearby cafés and shops within 2 km for setup, cluster nearby branches, keep a neighborhood exit trigger and at most 19 entry regions. Saved-menu evidence gets priority. Refresh regions when the user leaves the area or saved items change. |
| Decide | On a background event, use fresh position, the current local day and the 10:00–18:59 local window. Recheck proximity within 300 m, movement, known closure, session, mode, notification pause and foreground state. A setup candidate can be closed earlier. Suppress a known closed branch at delivery. |
| Suppress | Check latest personal post and latest ranking creation. A repeat log counts. Score re-spacing alone does not. If activity, storage, consent, proximity or session cannot be established, stay quiet. Serialize overlapping callbacks and reserve the local day before sending. |
| Open | Keep lock-screen text generic and omit coordinates, drink names and account data from payloads. Re-evaluate the current account, saved matches, availability and permissions on open. A stale notification falls back to safe browsing. |

**Native boundary.** TaskManager, location background configuration and the plugin change native capabilities. A JavaScript update alone cannot add them to an old binary. Review runtime fingerprint, permission wording, disclosure and compatible build before testing. Keep web and unsupported runtimes free of background setup. Go through [the device checklist](../ios-device-checklist.md). Never store raw location trails to evaluate the feature.

### Test and maintain

- On the relevant branch run `npm test -w app -- --runInBand --watchman=false 'features/(places|map|notifications)'` and `npm test -w packages/api`. Inspect [map tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/__tests__/BevdMapScreen.test.tsx), [web tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/places/__tests__/BevdCanvas.web.test.tsx), [reminder tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/__tests__/reminders.test.ts), [activity tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/notifications/nearby/__tests__/activity.test.tsx) and [pgTAP 78](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/supabase/tests/78_personal_place_signals.test.sql).
- On a compatible phone try a fresh install, denial, limited permission, enabling only one mode, enabling both, pausing and disabling during lookup. Simulate an active day, blank day, midnight, clock change, overlapping regions, bad fix, known closure, account switch and a saved drink that disappears. Use synthetic data and local controls. Check the OS permission and monitoring state as well as the visible toggle.
- Track fallback reliability, requests per viewport and selection correctness in a test harness. Review menu freshness and duplicate branches before treating low coverage as weak personalization. If reminders misfire, first disable registration and stop existing monitoring with a compatible update. Leave opt-ins off and the map useful. If pins are wrong, withdraw the badge and retain plain places.

## Future place features · proposals

| Opportunity | How to add it | Proof and maintenance |
|---|---|---|
| **Open now with evidence** | Expose known operating hours and last verification beside directions. Use an explicit unknown state. Let people report a closed branch for review. | Test holidays, overnight hours, missing hours and time zones. Expire old claims. Keep unknown distinct from closed. |
| **Plan a shortlist** | Let someone compare two or three saved places in the current viewport with branch-specific drinks and distance. Hand off directions only on tap. | Start without persisted routes or tracking. Show straight-line distance honestly. Add travel time only with an approved source. Test stale selections and denied location. |
| **Expand coverage** | Review [venue tooling](../../scripts/venues), geography constraints, attribution, licensing, address normalization and menu freshness. Pilot one area and compare coverage against a curated fixture. | Reconcile duplicate place IDs, cache invalidation and out-of-area behavior. Retain a directory-only fallback. Avoid implying all cities have catalog coverage. |
| **Choose reminder preferences** | Add optional quiet hours or selected venue types only after a product decision. Version local preferences and keep existing users at their prior consent. | Test travel, daylight changes, upgrades, opt-out and repeated delivery. Prefer fewer alerts if an intent cannot be verified. |

[Feature playbook](README.md) · [Previous](02-logging-and-orders.md) · [Next](04-ranking-and-recommendations.md)
