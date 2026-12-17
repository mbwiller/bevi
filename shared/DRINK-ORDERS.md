# Drink orders and map highlights, contract 3.28

The fields and methods in this release are optional. Keep both version floors.
On a backend without the new capabilities, hide the corresponding controls.
A missing optional read returns no results. A requested order must never be
dropped to retry a write against an older RPC.

## A preparation belongs to a post

A quick log uses the existing idempotent tasting write for a previously ranked
Bev. Only an explicit re-rank changes the preference. A nonempty `DrinkOrder`
travels with a ranking, re-ranking or tasting in the same transaction and has
the post's audience. Onboarding continues to produce no posts. An omitted or
empty order leaves the ordinary paths alone.

An order contains optional ice level, integer sweetness percentage, and
single-line, trimmed milk, size, toppings and extra modifications. See
`ORDER_TEXT_LIMITS` for bounds in Unicode code points. Omission is different
from 0% sweetness and no ice. There is no new catalog Bev, change to the
ranking formula or new analytics event.

## Usuals

An account can save 30 private preparations, including multiple variations
of a ranked drink. Identical saves are idempotent. Replacement and removal
check the observed revision to avoid silently undoing another device's edit.
Removing a ranking disables repeat logging until the drink is ranked again.
Removing a usual leaves the posts and ranking intact. Reusing a preparation
does not reuse a location, photo, caption or historical score.

## Places

Use the branch's listed assortment for Want to Try and predicted ratings.
A menu or chain listing is not a stock check. Friend favorites use current
Loved rankings placed at this exact branch by people the viewer follows who
are still visible. A predicted rating is for one named unranked drink and
requires the same viewer minimum as Bev detail and at least 0.25 confidence.
Missing evidence yields no badge.

The nearby saved lookup only needs a rounded center and the signed-in viewer.
It filters the saved menu before limiting by distance, so unrelated shops
cannot crowd out a match. Region setup can pass `forMonitoring: true` so
a café closed during setup can still trigger a check after it reopens.
Regular queries exclude known closures. Background delivery must still check
fresh local distance, consent, activity, hours and the device's shared daily cap. No
location or saved item needs to be included in a notification payload.
