[Feature playbook](README.md) · [Next](02-logging-and-orders.md)

# Gather, shelves, social and the design library

[Roadmap](ROADMAP.md) · [Pinning, collaborative lists, recaps and community picks](09-social-and-personal.md)

**Choose by task.** Start with [the Expo handoff](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md) to work on the real app, [the standalone guide](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/HANDOFF.md) to change the chosen demo, or [the design index](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md#design-index) to adapt any of the 61 variations. Only the Expo implementation changes an app. Each reference is isolated in Git.

## Choose a design without committing to a redesign

| Product question | Side-by-side review | Port the smallest useful interaction |
|---|---|---|
| Can a post invite conversation without hiding the drink? | [Loop and Club](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#compare/loop,club/feed) | In [FeedPost](../../app/src/components/FeedPost.tsx) keep a compact icon and score with the main photo. In [FeedPostItem](../../app/src/features/feed/FeedPostItem.tsx) wire the reply affordance to the existing comments action. |
| Does the chart help someone find their favorite soda? | [Signal and Gather](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#compare/signal,gather/profile/chai) | Test the chart together with an accessible ranking list. Keep original order, exact values, score zero and tie handling. |
| Can the layout handle a can, a cocktail and a café drink? | [Pour and Pour Everyday](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#compare/pour,pour-everyday/feed) | Try the same layout with a missing brand, no venue, no photo, a long flavor and ordinary packaged drinks. A shop should be optional. |
| Do people recognize the same app across tabs? | [Choose a Gather palette](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#gather/themes) | Use a single theme provider. Verify Feed, Shelves, Rank, Map, You and Settings under one preference. Do not hard-code a separate green ranking page. |

**Method.** Record the study ID, screen, palette and interaction to borrow in the change description. Locate the renderer and style entry in the [gallery source map](https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md). Trace the real data and action in the destination screen. Make the change in the design system first, regenerate it and port only the selected behavior. Keep the app’s native controls, accessibility, routes, permissions and test doubles. A guide to applying a clean diff, the implementation commits and the integration points lives in [app/GATHER.md](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md).

For a standalone change use the corresponding branch, edit its source and regenerate `index.html`. Run `node build.mjs` then `node check.mjs` inside the relevant prototype directory. Repeat the build and inspect the resulting diff. Test the shared preview logged out. Do not exercise a real ballot in tests. The public, sign-in-free poll can discourage repeats but cannot prove one human voted once. Keep poll results separate from product telemetry.

## Gather design branch review

**Question.** Can people log an arbitrary drink, find it later and start a conversation with fewer wrong turns? Compare against Classic on identical data. Have reviewers find a drink outside the sample list, rank it, open a saved shelf, discover what the highlighted score means and return to a friend’s post. Record completions, wrong turns and accessibility obstacles manually. If users confuse a post with a current ranking or cannot find creation, change the labels or entry point before release.

1. **Feed.** Everyone, Explore and author filters use separate query identities. A photo opens an event-specific viewer. Switching author, blocking someone, deleting an event or losing access must never leave a reply aimed at another event. Restore the previous interaction if the modal sequence loses replies. Keep Explore’s read-only contract.
2. **Shelves.** Use the [shelf model](https://github.com/mbwiller/bevi/blob/ui/gather/app/src/features/gather/shelfModel.ts) for built-in groupings and private list membership. Never infer age from a category choice. Fetch an owned custom list once it opens. Save new collections through the named-list editor. If a list endpoint is unavailable, retain ranked and saved items.
3. **Rank and Map.** Keep the real [search panel](../../app/src/features/search/SearchPanel.tsx) and [map route](../../app/src/app/%28tabs%29/map/index.tsx). Refer to the [logging guide](02-logging-and-orders.md) and [place guide](03-map-and-reminders.md) before combining pending branches. Verify scanner, keyboard, permissions and the bottom bar on a phone.
4. **You.** The score view shows current personal preferences, six at a time. My posts shows historical events. Tapping the identity opens the full profile. Keep edit, share, followers, points, settings and taste comparison reachable. Do not expose a viewer’s private filters on another person’s profile.

**Maintenance.** Compare a regular account, a restricted account, an empty account and more than one page of results. Toggle all six palettes, Automatic and Classic, reopen the app, and switch accounts. Test 320-point width with long names, dark mode, increased text and a screen reader. Refresh screenshots using synthetic accounts. Keep the selected layout reversible through Appearance. For a complete rollback use a reviewed revert of the UI changes. There is no Gather schema to undo.

## Extend the community features already in main

### Post history and conversation

The authoritative references are [tasting semantics](../../app/src/features/tastings/README.md), [feed queries](../../app/src/api/hooks/feed.ts), [API mapping](../../packages/api/src/feed.ts) and [post actions](../../app/src/features/feed/OwnPostSheet.tsx). Before editing a card, write down which identity each action accepts.

| Key | Meaning | Safe uses |
|---|---|---|
| Feed event ID | One visible post | Replies, likes, notifications, reports and post removal |
| Tasting ID | One historical snapshot | Tasting photo edits, including two posts about the same drink |
| Bev ID | One catalog item | Detail, bookmark, current preference, explicit rank change or removal |
| Actor ID | A person visible to this viewer | Filter, follow, profile, report and block |

A ranking occasion and a separate repeat log can share a Bev. Avoid deduplicating the history view by Bev. Legacy feed functions preserve the older view for installed clients. Retain the history RPC fallbacks. **Delete post** removes that event and its engagement. **Remove ranking** changes preferences and removes associated ranking posts. Independent occasion posts have separate semantics. Verify action copy and the resulting feed, list and profile after each mutation. Keep onboarding private.

### Named lists and sharing

Use [NamedListsScreen](../../app/src/features/lists/NamedListsScreen.tsx) for creation and [NamedListScreen](../../app/src/features/lists/NamedListScreen.tsx) for detail. Route all edits through the [list client](../../packages/api/src/namedLists.ts). The [link builder](../../app/src/features/lists/namedListLink.ts) sends a list ID and share token. Keep links out of diagnostics. Test owner, invited viewer, stranger, removed link, disabled sharing, age limits and a signed-out cold start. Check another account after sign-out. The edit affordance follows the returned permission and the server enforces it. Invalidate detail and index after changes.

### Taste comparison, discovery and progress

Start in [TasteComparisonScreen](../../app/src/features/profile/TasteComparisonScreen.tsx), [People](../../app/src/features/people) and [leaderboards](../../app/src/features/leaderboard). The current comparison experience calls out small overlap using `TASTE_COMPARISON_MIN_OVERLAP` in [shared types](../../shared/src/types.ts). Avoid a strong match claim from one common beverage. A server-denied comparison must clear old rows. Preserve the user’s own filter independently of the other person’s page. Keep personal rank, community score and popularity distinct.

## Candidate experiments · product decision required

| Opportunity | Smallest build and necessary boundary | Evaluate, maintain and stop |
|---|---|---|
| **Pick a drink together** | From comparison, offer a short common shortlist based on items both people explicitly share. Begin with intersecting two consented lists. New shared state requires authorization, expiry, block checks and contract review. | Test revocation while open, no overlap, account deletion and simultaneous edits. Measure time to an agreed choice in a study. Remove the entry point if it implies access to private saves. |
| **Private taste recap** | Start with a personal, time-bounded summary from complete eligible events. A full-period aggregate needs server support. Label partial history and avoid reconstructing old scores that were never stored. | Verify time zones, edited posts, deletion, repeats and limited backfill. Count distinct drinks separately from occasions. Keep recap private by default and disable incomplete periods. |
| **Better list organization** | Try local shelf ordering and pinned drinks first. Scope preferences by account and durable IDs. Add a versioned server preference only if cross-device sync is wanted. | Reconcile renamed/deleted lists, sign-out, ties and new categories. Offer reset to default order. Keep server score order inside rankings. |
| **More useful community picks** | Extend [BevOfPeriod](../../app/src/features/feed/BevOfPeriod.tsx) or [Top](../../app/src/features/lists/TopTab.tsx) with an explicit time window, eligibility and minimum support. Use authorized aggregates and distinguish rising interest from top rated. | Test one-user spikes, ties, sparse categories, age restrictions and calendar boundaries. Suppress sparse segments. Fall back to the existing period. |

**Checks.** Run `npm test -w app -- --runInBand --watchman=false 'features/(feed|lists|profile|people|safety|gather)'` and `npm test -w packages/api`. Exercise [comparison](../../supabase/tests/55_compare_tastes.test.sql), [lists](../../supabase/tests/57_named_lists.test.sql), [history](../../supabase/tests/59_tasting_posts.test.sql), [photo edits](../../supabase/tests/75_edit_post_photos.test.sql) and [legacy compatibility](../../supabase/tests/76_stack_rollout_compatibility.test.sql) on the local database whenever a data path changes.

[Feature playbook](README.md) · [Next](02-logging-and-orders.md)
