[Feature playbook](README.md) · [Previous](01-design-and-social.md) · [Next](03-map-and-reminders.md)

# Adding, ranking, quick logs, customization and usuals

[Roadmap](ROADMAP.md) · [Venue orders, interrupted submissions and private logging](10-places-and-logging.md#log-a-usual-from-a-venue)

**Goal.** Someone can find or add any drink, place it on their personal list and remember what they ordered next time. Repeating yesterday’s drink should never force a new comparison or create another catalog entry.

**Where the code lives.** [Ranking](../../app/src/features/ranking), [tasting history](../../app/src/features/tastings/README.md), [drafts](../../app/src/features/drafts/storage.ts) and [post photos](../../app/src/features/feed/PostPhotoEditor.tsx) exist on the baseline. [Contract 3.28](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/DRINK-ORDERS.md), [order storage](https://github.com/mbwiller/bevi/pull/413), [quick log](https://github.com/mbwiller/bevi/pull/415), [customization](https://github.com/mbwiller/bevi/pull/416) and [usuals](https://github.com/mbwiller/bevi/pull/417) were pending. The [stack’s tasting notes](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/README.md) describe the combined behavior.

## Model the action before touching a screen

| Someone wants to… | Write | Keep unchanged |
|---|---|---|
| Try a previously unranked Bev | Initial ranking and, on a capable backend, a ranking post | The shared catalog item unless creation is necessary |
| Change their mind | Explicit re-rank using comparisons and current bucket size | Older event snapshots on the history path |
| Have the same drink again | One idempotent tasting occasion using the current score | Preference, comparisons, streaks, points, recommendation conversions and current map location |
| Change the photo or caption | Edit only the selected post under its existing permissions | Other posts, catalog art and unrelated scores |
| Remember their usual preparation | An owner-only preset on the pending stack | Existing posts, location, caption, photos and ranking |
| Finish onboarding | Existing private onboarding write | Public feed and repeat-post counts |

### Main · find, create and rank

1. Start at [SearchScreen](../../app/src/features/search/SearchScreen.tsx) → [SearchPanel](../../app/src/features/search/SearchPanel.tsx). Preserve recents, people, existing drink detail, scanning, pagination and **Can’t find it? Add a new Bev**. See [identity and barcode rules](05-catalog-and-media.md) before changing creation.
2. [CreateBevWizard](../../app/src/features/create-bev/CreateBevWizard.tsx) owns the creation steps. Resolve likely duplicates before creating. A milk substitution, ice setting or cup size generally belongs to a single order. A different packaged SKU or genuinely distinct recipe may merit catalog review. Do not mint a new ID for a preference.
3. [RankFlow](../../app/src/features/ranking/RankFlow.tsx) owns the gut check, comparisons, notes, draft and result. The [ranking hooks](../../app/src/api/hooks/rankings.ts) own mutation and cache behavior. Send every comparison and the expected bucket size. Handle stale placement through the existing conflict flow. Respect the [ranking guide](04-ranking-and-recommendations.md).
4. Capability checks belong at both the UI and API. `rankingPhotosEnabled` gates ranking-time photos. `postPhotoEditingEnabled` and valid asset IDs gate editing a specific post. A photo-free write can use the stable legacy path. If a user selected media and the server lacks support, explain it and retain their work. Require explicit removal before submitting a reduced write.
5. Exercise [draft storage](../../app/src/features/drafts/storage.ts) with slow and failed writes, a launch into another account, expiration and an unchanged note. Current limits include seven days, twenty ranking drafts and a 1 MiB per-image guard. Keep an old storage reader or an explicit discard path on schema change. Do not persist live request credentials, temporary signed links or another person’s draft.

### Pending repeat in two taps

[QuickLogRail](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/QuickLogRail.tsx) asks for six recently ranked drinks. [QuickLog](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/QuickLog.tsx) is reused by the add screen, drink detail and ranked-list actions. Retain the current availability check, including an existing tasting client and backend capability. Keep **Log again**, **Add details** and **Re-rank** distinguishable.

- Read the receipt synchronously before sending. Scope it by owner, Bev and usual revision. Two copies of a row must share the same request while pending. A retry after a lost response resends the original inputs and request ID.
- The receipt is held in the query cache. A user can switch screens and retry while it remains there. It is not a durable offline queue. Success offers an open-post action and 15 seconds to undo. Undo removes the returned post ID only. On failure keep a clear retry and reconcile against history.
- Confirm that a repeat does not advance a recommendation conversion or change placement. A removed ranking prevents a new repeat until the user re-ranks. Test a second tap before render, another screen, a failed receipt removal, sign-out in flight and a second account on the device.

### Pending · customize one order

The [shared validator](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/src/orders.ts) defines limits. The [order component](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/OrderField.tsx), [formatting](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/order.ts), [API helpers](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/api/src/orders.ts) and [database migration](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/supabase/migrations/20261217000100_drink_orders.sql) must agree.

| Field | Accepted shape at the snapshot | Edge case to test |
|---|---|---|
| Sweetness | Integer 0 through 100 | 0% must survive edit, draft, submit and display. An omitted value stays unspecified. |
| Ice | `none`, `light`, `regular` or `extra` | No ice and no selection mean different things. |
| Milk and size | Trimmed single-line strings up to 40 and 24 Unicode code points respectively | A long label, whitespace and multibyte characters |
| Toppings and extras | Trimmed single-line strings up to 80 and 100 code points respectively | A newline or unknown field is rejected consistently. |

A customization is visible to the post’s audience. Make that clear before posting. `drinkOrdersEnabled` controls availability. A nonempty order and its photos belong to the same transaction. Preserve the order when someone skips a caption. An unsupported ordered write must surface a typed error. Never silently submit a plain drink after a failed ordered write.

**Adding a field.** Determine whether it is private or public, and whether older validators would reject it. Agree on semantics and bounds in the contract. Add matching SQL validation, serialization, mapping, old-backend behavior, app and FakeApi tests. Update draft parsing, ranking result, tasting editor, feed, detail, usuals and any suggestion logic. Gate the field until all required writers/readers support it. Consider a new optional contract capability for strict old readers.

### Pending · My usuals

The [usuals screen](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/UsualsScreen.tsx), [actions](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/UsualActions.tsx) and [query hooks](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/api/hooks/usuals.ts) use private preparations associated with an account. The snapshot caps them at 30. An identical save is idempotent. A replacement or removal must match the observed revision. Re-fetch after a conflict and ask the user to review the current version. Reusing a preset copies only the preparation. Confirm the order’s wider visibility when it becomes a post. Never infer permission from a preset ID in a URL.

**Verification and maintenance.** Run `npm test -w app -- --runInBand --watchman=false 'features/(drafts|ranking|tastings|create-bev|feed)'`. On the stack, include [QuickLog tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/app/src/features/tastings/__tests__/QuickLog.test.tsx), [order API tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/packages/api/test/orders.test.ts), [order database tests](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/supabase/tests/77_drink_orders.test.sql) and [shared rules](https://github.com/mbwiller/bevi/blob/3c469b3c1951438e5f4542655cb7bbbf9419b2fd/shared/test/orders.test.mjs). Run the live API test only against the local stack. Review duplicate event IDs, stale revisions, undone posts, privacy and unsupported errors with test data. For rollback, remove the new entry points and keep old readers and stored preparations. Do not destroy existing orders to hide a UI problem.

## Future options · validate before building

| Option | Implementation outline | Acceptance and exit |
|---|---|---|
| **Order again from a place** | Offer eligible usuals only after explicit place selection. Join by actual Bev and menu listing. Prefill the preparation and let the user confirm the location for this occasion. | No implied inventory, automatic location reuse or accidental post. Fall back to the regular composer on stale menus. |
| **Create once from a repeated modification** | Show a private suggestion to save the displayed order after the user intentionally repeats it. Start in the current session, with no added tracking. | Confirm identical saves, dismissed suggestions, blank orders and the limit. Remove the suggestion if it distracts from logging. |
| **Recover interrupted submissions** | First build a user-triggered reconciliation screen using a stable request identity and owner-authorized status. Durable retries need an agreed retention policy, media lifetime, idempotency window, cancellation and sign-out cleanup. | Simulate app kill after commit, expired media and changed accounts. Never auto-post stale content. Retain the existing manual retry until every state is safe. |
| **Log privately** | A new audience selection needs a contract and database design before any toggle. Apply it to feed, detail, comments, notifications, photo access, recommendations, deletion and old clients. | A follower must be unable to infer a private log by URL, image, count or alert. Withhold the option until the whole read/write path honors it. |

[Feature playbook](README.md) · [Previous](01-design-and-social.md) · [Next](03-map-and-reminders.md)
