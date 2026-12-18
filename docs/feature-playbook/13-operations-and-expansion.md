[Playbook](README.md) · [Roadmap](ROADMAP.md) · [Previous](12-ranking-experiments.md) · [Maintenance](MAINTENANCE.md)

# Accounts, trust, expansion and operations

This chapter turns longer-term ideas into decisions and testable first steps. Check [chapter 6](06-accounts-and-operations.md) for what the baseline already provides. Treat every new data source, audience, account route, paid action and platform as a separate decision. A design mock can answer many of the product questions before any data is collected.

## Recovery reminders and support

**First version.** Add a short, dismissible explanation for existing users under [Account](../../app/src/app/settings/account.tsx). Open [the existing recovery flow](../../app/src/features/auth/RecoveryScreen.tsx) only after an explicit action. Explain that generating a replacement invalidates the old code. Never imply the person actually saved it. An optional reminder is useful without knowing the code or storing a screenshot.

1. Reuse [the username-only model](../../app/src/features/auth/RECOVERY.md). Keep the current-password confirmation, saved-code reset and help path for people without a code. Do not automatically rotate a code on sign-in. Never put credentials, codes or password fields into analytics, crash reports, drafts, URLs or support messages.
2. If a status is required, design a narrow owner-only response for whether a current code exists and when renewal may be needed. Never expose a status on public username lookup. Missing support means unknown. Keep ordinary authentication available.
3. Match the existing admission, expiry, retry and completion rules in the [Edge core](../../supabase/functions/account-recovery/core.ts) and [database tests](../../supabase/tests/60_account_recovery.test.sql). Use synthetic local accounts to test dismissal, cancellation before issue, rotation, transient failure, uncertain response, account deletion and a previously expired reservation.
4. Review the reminder after support inquiries. Remove the prompt first if users unexpectedly replace their only code. A malfunction in recovery itself needs the backend owner and [release runbook](../../DEVELOPMENT-ARJUN.md). Never relax identity checks to keep an optional prompt online.

## Privacy controls and account lifecycle

**First version.** Make settings describe what a ranking, repeat post, named list, private draft and saved order mean. Compare the [privacy copy](../../app/public/privacy.md) with the [tasting semantics](../../app/src/features/tastings/README.md) and [feed regression](../../supabase/tests/03_feed_no_saves.test.sql). The phrase about saving a Bev appearing in a friend’s feed is ambiguous. A Want to Try save or follow does not create a feed event in that test. Verify the intended product wording and describe posting and bookmarking separately.

| Proposed addition | Minimum design | Test and retirement rule |
|---|---|---|
| Visibility preview | Show actual audience, location, modifications and photos before posting. Use current backend capabilities. | Check a missing capability, cached draft, audience change, removed field and blocked account. Suppress unsupported choices. |
| Private profiles | Define requests, existing followers, discoverability, link behavior and visibility of old posts before changing the relationship model. Add server enforcement across profiles, feed families, comparison, counts, maps, media and push. | Verify both sides of a follow, denial, block and downgrade on installed clients. Never reopen protected records during rollback. |
| Personal export | Begin with a list of data categories and a mock archive. Define identity recheck, owner-only download, expiry, cancellation, deletion races and which records belong to another person. | Exclude codes, credentials, unrelated content and internal moderation data. Test duplicate requests, expired access and deletion. Stop creating exports if ownership or coverage is unclear. |
| Import an existing list | Accept a small, documented bounded format in a preview. Match by canonical ID or reviewed product match. Allow explicit resolution of ambiguous rows. | First import only to a private named list, respecting its size limit. Never synthesize ratings or history. Test malformed data, duplicates, restricted items, retry and cancellation. Provide undo scoped to additions from that import. |

For each change update the Markdown disclosure and regenerated privacy text in a reviewed feature change. Verify cleanup across accounts, including cached images, queued diagnostics, share links, exports and any derived analytics. Keep ability to sign out and [delete an account](../../app/src/app/settings/delete-account.tsx) independent of these enhancements.

## Report receipts and moderation

The [content reports client](../../packages/api/src/reports.ts), [catalog report sheet](../../app/src/features/bev/ReportSheet.tsx) and [internal bug flow](../bug-workflow.md) have different audiences. A consumer report should never expose an internal engineering thread or reviewer identity.

Start with a local confirmation after a successful report. If people need history, add an authenticated read scoped to the submitter with a small set of public states and a bounded time range. Keep staff comments, other reporters and any action on another user out of the response. Avoid showing a hidden post again in the receipt. Recheck report ownership at each page and after an account switch.

For new target types, extend the contract, [SafetyFlow](../../app/src/features/safety/SafetyFlow.tsx), [operator rules](../../supabase/CLAUDE.md) and moderator workflow together. Test a repeated report, blocked target, deleted content, deleted submitter, an access change while open and a previous backend. Check [content reports](../../supabase/tests/41_blocks_and_reports.test.sql) and [Explore](../../supabase/tests/42_report_explore.test.sql). A status endpoint can be withdrawn while the original reporting and blocking actions stay usable.

## Inbox summaries and fewer interruptions

[Inbox](../../app/src/features/notifications/NotificationsScreen.tsx), [preferences](../../app/src/features/notifications/NotificationSettingsScreen.tsx), [push routing](../../app/src/features/notifications/push/pushRoute.ts) and [sender](../../supabase/functions/send-push/sender.ts) are the starting points. The existing inbox already groups some activity. Prototype a **read-only in-app summary** first. Use the authorized inbox rows and label incomplete periods. Confirm that a summary helps people reach relevant posts with fewer taps.

If a scheduled digest is approved, give it its own explicit choice, time zone and cadence. Define one delivery identity per account, device policy, window and digest type. Recheck pause, permissions, session, access and original notification settings at enqueue and send. On open, resolve the destination under the current account. Suppress a digest when nothing remains. Keep [nearby reminders](10-places-and-logging.md#reminder-preferences-and-quiet-hours) on their separate local path.

Verify [notification behavior](../../supabase/tests/46_notifications.test.sql), [push](../../supabase/tests/47_push_notifications.test.sql) and [sender tests](../../supabase/functions/send-push/test.ts) with a collapsed like, deleted comment, late receipt, two devices, opt-out during processing and a daylight change. Roll back by stopping new digest creation, expiring unsent jobs and preserving inbox access. A delivered notification cannot be recalled.

## Dashboard and product decisions

Use [the existing measurement guide](06-accounts-and-operations.md#add-one-dashboard-measure-end-to-end) for the full path. The shared definitions distinguish device observations, server milestones, impressions and coverage gaps. The following questions are useful **only if the necessary fields exist in the version tested**.

| Question | Proposed calculation or study | Guard against |
|---|---|---|
| Does a shorter starter set help? | Compare first and third distinct ranking milestones in comparable mature signup cohorts. Check onboarding steps in the instrumented subset separately. | Counting repeat logs, backfilled history or incomplete seven-day windows |
| Do people find the right product? | Pair the reviewed search fixture with a manual selection study. Use existing eligible search and interaction observations only where defined. | Treating a click as a correct match or collecting raw queries and barcodes |
| Is quick logging useful? | Observe time to an accurate repeat, mistaken preference changes and undo in a moderated test. Add a dashboard rate only if the requisite events exist and are approved. | Conflating occasions, first ranks and re-ranks |
| Are recommendations improving? | Compare later eligible actions after visible impressions within a stated mature follow-up window. Use held-out comparison separately. | Counting generated lists as views or inferring causation from observed conversion |
| Is the service healthy? | Use a local benchmark and existing aggregate operational measures. Label unknown periods. | Treating opt-in app events as a census or JS reports as native crash rates |

Build a small fixture with known results in [dashboard fixtures](../../founders-dashboard/test/fixtures.ts). Test non-admin denial, chart, table and CSV agreement, no data, late events, role loss and expired coverage. Coordinate [shared definitions](../../shared/src/analytics.ts), [report SQL](../../supabase/migrations/20261210001400_founder_analytics_reports.sql), [client](../../packages/api/src/analytics.ts) and [view](../../founders-dashboard/src/view.ts). Recheck [report cost](../../supabase/tests/63_founder_analytics_cost.test.sql).

Keep usage sharing and error reports independently off by default. A new event requires an explicit decision on purpose, allowlisted fields, consent, queue limits, retention and deletion. Make collection failure independent of the product action. Suppress an incorrect panel and exports until reconciled. The [analytics notes](../../shared/ANALYTICS.md) describe existing responsibilities. Confirm the ongoing workspace and hosting owner with the founders.

## Credits and entitlements

**Decision first.** Measure provider calls, human acceptance, rejected results, storage cost and support effort before proposing any paid behavior. Start with fake balances and an unpriced prototype. No purchase flow is authorized by this guide.

- **Generation allowance.** If approved, use a server ledger with signed-in ownership, distinct grant, reserve, consume and release operations, an immutable reference to the generation attempt and idempotency for each transition. Define how failure, abandonment, cancellation and moderation affect the allowance. Do not deduct twice on retry. Reconcile stuck reservations with job status before releasing them.
- **Subscriptions.** Define entitlements independently of purchase UI. Agree on free capabilities, platform support, restoration, renewal, cancellation, refund, offline grace, account change, deletion and support. Confirm the current platform rules and an owner-approved payment architecture at implementation time. Keep core ranking, existing posts, recovery, deletion and safety accessible if billing is unavailable.
- **Partner placements.** Current [privacy copy](../../app/public/privacy.md) states that there are no ads. Revisit that commitment before any pilot. If approved, start with a clearly labeled, separate placement with start and end dates, eligible geography, moderation and a removal control. Exclude personal taste data, private orders, precise location and raw viewer records. Never change organic ratings, ranking points, predictions or community awards in return for placement.

Test simultaneous requests for a last credit, duplicate and out-of-order state changes, disabled provider, stale entitlement, refund, account switch, restoration and blocked content. Reconcile ledger and job totals with synthetic entries. A rollback stops new purchases or promotions and preserves previously earned access, receipts and support handling. Assign an operational owner before any real transaction.

## Browser journeys and release platforms

1. Add a small web journey suite beside [the current export checks](../../.github/workflows/app.yml). Use an isolated local backend or controlled request doubles for synthetic accounts. Test direct share URL → sign-in → intended item, browse → add → rank, saved list → detail, repeat → undo where supported, and sign-out → different account. Wait for accessible state changes. Assert persisted results after reload and confirm test data cannot enter a distributable bundle.
2. For [#281](https://github.com/mbwiller/bevi/pull/281), verify the current signing capability, [web association file](../../app/public/.well-known/apple-app-site-association), path matching, website response and a compatible installed build. Test opening from another app while signed in and out, after onboarding and with revoked access. Keep the working website fallback.
3. For a new platform such as Android, begin with a support decision and a native-module inventory. Verify [app configuration](../../app/app.config.ts), session storage, camera/scanning, file conversion, image permissions, maps, notification registration, background tasks, linking, update channels and account deletion. Create a device matrix and an independent build and release plan. An npm command alone cannot establish device support.
4. For motion or a redesign, check keyboard, VoiceOver, labels, focus restoration, text scaling, reduced motion, dark mode, small screens and degraded network with long lists. Keep [the iOS checklist](../ios-device-checklist.md) and [Gather verification](VERIFICATION.md) separate. A new native permission, entitlement or module needs the matching build.

Record the tested channel, build ID, runtime fingerprint, web revision, schema and known unsupported flows. Disable unsupported entry points on previous runtimes. Preserve an older reader and a safe web route when support changes.

[Playbook](README.md) · [Release and maintenance handbook](MAINTENANCE.md)
