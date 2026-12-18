[Playbook](README.md) · [Roadmap](ROADMAP.md) · [Previous](08-scaling-and-reliability.md) · [Next](10-places-and-logging.md)

# Shelves, friends and personal history

**These are proposed extensions.** For the existing Feed, comparison, list and Gather behavior, use [chapter 1](01-design-and-social.md). A designer can prototype the flows with synthetic data before a decision to build. Changes to what another person can see or edit need explicit agreement on audience, retention and revocation.

## A small test group

Use three synthetic accounts. Robin owns a list. Sam follows Robin and has a shared-list link. Lee is unrelated and lacks eligibility for alcohol. Give Robin and Sam two overlapping Bevs, a third Bev with different preferences, two private saves and separate posts for the same Bev. Include one discontinued or merged product. Exercise both directions of a block and an account switch on one installation.

**Invariant across every experiment** — after losing access, an open sheet, deep link, cached count, image preview and notification destination should all agree that the content is unavailable. Use [blocks](../../packages/api/src/blocks.ts), [query keys](../../app/src/api/keys.ts), [profile hooks](../../app/src/api/hooks/profile.ts) and [the app test API](../../app/src/testing/fakeApi/FakeApi.ts) to reproduce the transition. Verify returned data independently of UI controls.

## Pin and order shelves

**First version.** Let a person keep Café above Soda and pin one named list. Start as an account-scoped preference on the device. This is useful even if cross-device sync never ships. For Gather, begin with [shelf grouping](https://github.com/mbwiller/bevi/blob/c647bb9efc49353c5afcf078cc1c4d4c6e00fab7/app/src/features/gather/shelfModel.ts), [the directory](https://github.com/mbwiller/bevi/blob/c647bb9efc49353c5afcf078cc1c4d4c6e00fab7/app/src/features/gather/Shelves.tsx) and [the loading hook](https://github.com/mbwiller/bevi/blob/c647bb9efc49353c5afcf078cc1c4d4c6e00fab7/app/src/features/gather/useShelves.ts). For Classic, make a separate decision on placement in [Lists](../../app/src/features/lists).

1. Choose permanent keys for built-in groups and use list IDs for named lists. Store a format version, ordered keys and optionally pinned keys. Never key by localized name, row number, share token or account display name.
2. On each render take the current eligible groups, apply unique saved keys which still exist, and append other eligible groups in default order. Treat partially loaded groups as unknown. Do not erase their preferences because one page failed.
3. Support Move up, Move down and Reset with accessible labels. Dragging can be an additional control. Keep shelf order independent from the server's ranking order and the ordering of items inside a named list.
4. For later synchronization, add an owner-only preference with a revision, validate every referenced list, bound the payload and define a two-device conflict flow. A failed remote save should leave the previous server preference intact.

**Keep it working.** Simulate rename, removal, category migration, restricted user, app reinstall and two accounts. A newly eligible shelf appears without changing saved order. Check a slow second page on [the Gather tests](https://github.com/mbwiller/bevi/blob/c647bb9efc49353c5afcf078cc1c4d4c6e00fab7/app/src/features/gather/__tests__/ShelvesAndYou.test.tsx). Fall back to default order if the preference is unreadable. Compare time to reopen a favorite list against Classic.

## Choose a drink together

**First version.** Two people choose lists they are willing to share for this task. Show up to three common candidates with plain reasons such as “On both selected lists.” Each can open the normal drink detail. A match must never create a ranking, publish a post or reveal the rest of either person’s saves.

- Start with [taste comparison](../../app/src/features/profile/TasteComparisonScreen.tsx), [named lists](../../packages/api/src/namedLists.ts) and [the list contract](../../shared/src/api.ts). Existing list links allow a signed-in viewer to read a shared list. Use this mode only when **both people can already read both entire lists** and understand that visibility. If the promise is “only see matches,” design a new server-side projection first.
- For a matches-only session, use an expiring pair of confirmed participants and two selected list IDs. Restrict writes to selection of one’s own list. Resolve canonical Bev IDs, intersect current membership, enforce both viewers’ eligibility and return only the common visible summaries. Do not return exclusion counts, original list names, private scores or the other person's ordering.
- Start with deterministic ordering by an agreed neutral criterion and a stable tie-breaker. Empty overlap can offer ordinary browsing. A future group choice can use one replaceable selection per participant per session. Publishing an aggregate, adding more participants or retaining selections needs a separate decision.

**Verify and maintain.** A revoked share, expired invitation, block or deleted account closes the result. A shared drink removed in another session disappears on refresh. Test zero overlap, aliases and no eligible drinks. Measure time to an agreed choice in a moderated study. Withdraw the session entry and expire outstanding sessions if participants cannot predict what others will see.

## Collaborative lists

Today [NamedListsApi](../../shared/src/api.ts) permits owner writes, up to 20 lists per account and 200 drinks per list. Sharing a link does not invite an editor. Preserve these semantics for old clients and all existing links.

| Role proposed for a new capability | Allowed | Reserved for the owner |
|---|---|---|
| Signed-in link reader | Browse eligible items under current link rules | All changes |
| Invited contributor who accepts | Add an eligible item or propose removal under the agreed policy | Sharing, invitations, final ordering, deletion |
| Owner | Manage contributors, remove items, order and revoke | Owner transfer is a separate decision |

Start with **suggest an addition**. Store a pending suggestion against a list, canonical Bev and contributor. Require active membership at submission and approval. One approval transaction checks current visibility, the 200-item limit and duplicate membership. Two approvals of the same drink produce one entry. Existing owner-only [move semantics](../../app/src/features/lists/NamedListScreen.tsx) use a destination Bev ID. Preserve them after concurrent insertions.

Test simultaneous approval and revocation, a full list, already-added item, declined invitation, account deletion and a block. Use [list SQL tests](../../supabase/tests/57_named_lists.test.sql) and [client tests](../../packages/api/test/namedLists.test.ts). Before adding direct editing, define how membership interacts with an owner turning sharing off. Default to revoking pending access when uncertain. Retire by disabling invites, resolving open suggestions and retaining owner access.

## Friends as a discovery filter

Start in [People](../../app/src/features/people/FindPeopleScreen.tsx), [social queries](../../app/src/api/hooks/social.ts) and [drink detail](../../packages/api/src/bevs.ts). Test an explicitly selected set of followed people as a temporary filter. Show eligible Bevs with a bounded visible preview of the supporting friends. Keep the source of the recommendation clear. A private preference for whose taste to follow should remain visible only to its owner.

Use the [paging plan](08-scaling-and-reliability.md#complete-pages-and-fewer-requests) before supporting large networks. A server join should verify the current following relationship and the visibility of each supporting ranking. Return small, separately paged previews. Remove evidence on unfollow, block, profile removal or rating deletion. Leave organic predictions and public leaderboards unchanged. Test an empty network, a single eligible friend, all blocked, repeated occasions, and one friend following a thousand accounts. Compare ability to find an interesting new drink. Revert to unfiltered discovery if the evidence becomes stale.

## Private recap and a yearly goal

A useful first recap answers “What did I try this month, and what did I come back to?” Start with [Taste Profile](../../app/src/features/profile/tasteReadout.ts), [stats](../../packages/api/src/stats.ts), [tasting history](../../app/src/features/tastings/README.md) and [the existing profile tests](../../app/src/features/profile/__tests__/TasteProfileTab.test.tsx).

| Proposed label | Count | Do not infer |
|---|---|---|
| Drinks in my posts | Distinct canonical Bevs with at least one eligible surviving post in the window | All drinks ever consumed or a first-ever try |
| Repeat logs | Surviving occasion posts only | Extra ratings, score changes or streak credit |
| My current favorites | Highest current personal rankings with a stable tie-breaker | What the user preferred on an earlier date |
| First-time rankings | Earliest eligible first-rank events with documented complete coverage | A time derived from the latest re-rank or a historical snapshot saved at migration |

Define a local calendar period as a start instant inclusive and an end instant exclusive. Choose and display the time zone. Compute the complete aggregate on the server for the owner. Return coverage and a small set of authorized covers. If complete first-time history is unavailable, omit that metric. Use an existing list for drill-down only if the scope and time window match. Keep the recap private. A shareable image requires a separate preview and consent step with no people, locations or captions by default.

A first **yearly goal** can be a private count of distinct non-alcoholic categories tried or an optional catalog exploration target. Choose a definition the aggregate can support. Show progress and allow pause or removal. Avoid goals tied to volume consumed, punitive resets or automatic reminders. Test a new account, daylight changes, a leap year, incomplete historical coverage, a deleted post, a merged product and multiple logs on one day. Recompute affected periods after deletion. Hide uncertain cards and retain ordinary history and Taste Profile.

## Community picks and seasonal boards

[Bev of the day and week](../../app/src/features/feed/BevOfPeriod.tsx), [category Top](../../app/src/features/lists/TopTab.tsx) and [user standings](../../packages/api/src/leaderboard.ts) already have distinct meanings. A monthly trend would be a new metric. Start with “most newly ranked this month” using distinct eligible people per canonical Bev, a stated reporting time zone, a minimum sample agreed by the owners and a deterministic tie-breaker. If first-ranking data is incomplete, use a label that matches the actual events.

Test one person posting repeatedly, a removed account, restricted categories, ties, a new month, a sparse neighborhood and a category with no eligible results. Place the new window beside the existing filter behind an optional read. Suppress unreliable segments. A slow query should omit the new section. If initially calculated on demand, measure its plan before adding a materialized summary. Verify refresh time and deletion effects after every schema or ranking change.

## Feed refresh and sharing

**New posts while reading.** First refetch just the beginning of [the feed](../../app/src/features/feed/FeedScreen.tsx) on foreground and show a “New posts” button if the newest eligible event changed. Keep the current scroll anchor, open post and draft reply. On tap, reconcile by event ID and reset the page cursor. Preserve Explore’s separate eligibility and ordering. Only consider a subscription if the foreground version misses an agreed freshness target. A future invalidation signal can trigger the normal authorized read without carrying post contents.

**Share one post.** Begin with an internal navigation link to [PostScreen](../../app/src/features/feed/PostScreen.tsx). Verify a fresh read for each opener and provide a neutral unavailable view after revoke, block or deletion. No private image, author name or caption in link parameters or a public preview. Confirm the [link and device requirements](06-accounts-and-operations.md#moderation-notifications-and-links). A link gives directions to an item. Access is evaluated separately.

**Ongoing checks.** Test duplicate invalidations, ten offline minutes, a deleted top row, rapid switching between authors and a reply open during refresh. Measure additional calls and dropped scroll positions. Remove proactive refresh if it harms scrolling, or remove the sharing action if privacy cannot be demonstrated. Keep manual refresh and authorized in-app post detail.

[Playbook](README.md) · [Feature checks](07-delivery.md#checks-to-select-from) · [Next](10-places-and-logging.md)
