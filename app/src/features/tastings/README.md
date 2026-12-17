# Separate occasions, one preference ranking

Quick log is available from Add a Bev, a drink's detail and its Bev'd menu.
Log again posts immediately with the current score. It never copies the last
caption, photos or location. Add details opens the composer before posting.
A short receipt lets the user open or undo the new post. While the app is
running, an uncertain response keeps the original request for a manual retry
even if the user changes screens. No offline posts are queued.

Log tasting is independent of re-ranking and requires the drink to have been
ranked once. A log records its own caption, up to three photos, time and optional
venue, with the score/bucket at that time. It never writes preferences,
comparisons, ranking events, recommendation outcomes, map locations, streaks or
points. A stable request ID keeps a response-lost retry from creating twice.

When drinkOrdersEnabled is true, Customize drink records an optional preparation
on the post. Options are separate from the caption, so Skip caption still posts
them. Use this order starts a fresh composer with only those options. Choices
in a ranking draft survive a restart for up to seven days. An older backend
requires removing them explicitly before posting. A response-lost retry keeps
the original details and request ID frozen until confirmation or cancel.

History and feed display each post's snapshot. Captions can be edited per post;
deleting a post removes only it and its engagement. The existing re-rank action
is still explicit and changes the one preference ranking. Removing that ranking
retains the old ranking-post deletion semantics while leaving separately logged
occasions. Map aggregation continues to describe current rankings/locations.
Post subscriptions apply to an independently logged post; re-ranking adds no new
post push and preserves engagement on earlier posts.

At cutover, existing posts freeze only the details still available then. They are
marked legacySnapshot and labelled Details saved at migration. Earlier captions,
venues and scores cannot be reconstructed. Newly inserted ranking posts snapshot
their final transaction's venue; later caption/location/preference changes do not
rewrite those posts. Scores in post snapshots are historical, while detail/list
scores remain the current preference.

Visibility follows the feed/profile/explore rules, with blocks and age eligibility
on every read; ownership protects edits/deletes. Account deletion cascades records
and queues their physical media cleanup. The worker uses Storage API deletes,
skips catalog/ranking/remaining-post references and retries5 times. Release setup
must deploy tasting-media-cleanup, configure TASTING_CLEANUP_WEBHOOK_SECRET and
matching Vault tasting_cleanup_webhook_token/tasting_cleanup_function_url, then
verify a real uploaded photo is deleted. Until configured, the queue remains
pending; after5 failed attempts an administrator must inspect/retry the dead letter.

Evaluation must distinguish tasting_posts.kind=occasion from a preference change.
These records are consumption observations, not new rating conversions or evidence
that recommendation quality improved. Verify repeat logging, a re-rank, caption
independence, post deletion, blocked/minor views and physical cleanup on native/web
release builds. Tests and PRs do not establish production deployment or device behavior.

My usuals keeps up to 30 private preparations on the account, including
as-served drinks. Save from a ranking result, a repeat composer or a past
tasting. Log again shares that preparation in a new post. Customize opens a
composer for one post. An opaque preset ID and revision are checked against
the signed-in account and drink before prefilling. Edit usual and Remove on
the protected My usuals screen affect only the saved preparation. A drink
without a current ranking can be ranked again or removed from My usuals.
