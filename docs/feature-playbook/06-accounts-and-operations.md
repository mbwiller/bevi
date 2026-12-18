[Feature playbook](README.md) · [Previous](05-catalog-and-media.md) · [Next](07-delivery.md)

# Accounts, safety, measurement and release operations

[Roadmap](ROADMAP.md) · [Product decisions and implementation plans](13-operations-and-expansion.md) · [Release checklist](MAINTENANCE.md#release-record)

**Goal.** People can get back into their account, control what is shared and trust post visibility. Founders can understand usage and retention within the limits of the collected data. Keep destructive and sensitive changes small enough for an owner to verify.

## Access, onboarding and recovery

| Feature | Where to add or maintain it | Acceptance checks |
|---|---|---|
| Username sign-in | [Auth routes](../../app/src/app/%28auth%29), [session bootstrap](../../app/src/features/auth/useSessionBootstrap.ts), [auth client](../../packages/api/src/auth.ts) | Cold start, expiry, no network, suspended sign-in, an account change and a deep link during boot. The account model uses usernames without email. |
| First use | [Onboarding](../../app/src/features/onboarding), [starter selection](../../app/src/features/onboarding/starter/selection.ts), [categories](../../app/src/lib/categories.ts) | Resume an incomplete profile, use different histories and verify age eligibility before loading restricted data. Starter preferences remain private. |
| Saved recovery code | [Behavior](../../app/src/features/auth/RECOVERY.md), [UI](../../app/src/features/auth/RecoveryScreen.tsx), [client](../../packages/api/src/recovery.ts), [Edge core](../../supabase/functions/account-recovery/core.ts), [database](../../supabase/migrations/20261210001000_account_recovery_codes.sql) | A current password is required to generate a code. Rotation invalidates the previous code. A lost response, retry, completed reset and expired incomplete reservation have different outcomes. Keep the existing admin-help route for people who never saved one. |
| Session and deletion | [Account settings](../../app/src/app/settings/account.tsx), [deletion UI](../../app/src/app/settings/delete-account.tsx), [API hooks](../../app/src/api/hooks/auth.ts) | Clear account-scoped drafts, query state, push registration and queued optional reports. Verify deletion effects on media, reports, recovery, social visibility and links. Device appearance may remain. |

**Recovery maintenance.** Preserve generation admission before password verification and fail closed if admission or the dedicated HMAC configuration is unavailable. Keep the code single-use with a bounded same-intent retry. Release uncompleted reservations after an unsuccessful update. A completed reset cannot reopen. Treat an ambiguous result separately from a confirmed failure. Never log passwords, raw codes, authentication values or link tokens. Reproduce with synthetic test accounts. Run [Edge tests](../../supabase/functions/account-recovery/core.test.ts) and [database tests](../../supabase/tests/60_account_recovery.test.sql) together. Use [Arjun’s rollout guide](../../DEVELOPMENT-ARJUN.md) section 16 for operator verification. Do not substitute another secret or bypass recovery when a dependency fails.

**Possible improvement.** Make the save-a-code reminder easier to find for existing users. Start in Account settings with a dismissible explanation. Never display an old code or claim it was safely stored. A future “has a valid code” indicator would need a narrow owner-only capability. Test cancellation, old accounts, rotation and an unsupported backend. Withdraw the prompt if it increases accidental rotations or support requests.

## Moderation, notifications and links

- **Visibility before convenience.** Keep visibility checks on the server and recheck cached views on block, deletion and sign-out. Extend [SafetyFlow](../../app/src/features/safety/SafetyFlow.tsx), [block API](../../packages/api/src/blocks.ts) and [report API](../../packages/api/src/reports.ts) for new target types. Verify feed, Explore, activity, comments, profile comparison, list links, map highlights and notifications from both accounts. Test [blocks and reports](../../supabase/tests/41_blocks_and_reports.test.sql) and [Explore reporting](../../supabase/tests/42_report_explore.test.sql).
- **Notifications.** Add a typed destination, authorization-aware route and clear setting through [notification screens](../../app/src/features/notifications), [push routing](../../app/src/features/notifications/push/pushRoute.ts) and [send-push](../../supabase/functions/send-push). Preserve pause, device deregistration and deduplication. A tap on inaccessible content must land in a safe state. Do not put private payload data on the lock screen. See [nearby reminders](03-map-and-reminders.md) for the separate local path.
- **Shared URLs.** Register routes under the correct [protected stack](../../app/src/app/_layout.tsx). Test signed out, onboarding, signed in, account switch and revoked links on web and native. Confirm URL encoding and host. Keep [web association data](../../app/public/.well-known/apple-app-site-association) and the actual route set consistent. [#281](https://github.com/mbwiller/bevi/pull/281) is held separately. The app’s Associated Domains declaration depends on the owner confirming capability and signing. Verify in a compatible build opened from another app. Retain a web fallback. See [iOS notes](../../DEVELOPMENT-MATT-IOS.md) IM-8.
- **Bug reports.** Follow [bug workflow](../bug-workflow.md), [reporting architecture](../ticketing-system.md) and [reporter source](../../app/src/features/bug-report). Regenerate `npm run gen:components -w app` after renaming components. Keep intentional internal reports separate from optional diagnostics. Use a sanitized reproduction and avoid attaching personal content to public GitHub.

**Proposed next steps.** Offer a user-facing receipt that confirms submission without exposing moderation notes. A report-status feature needs an owner-only read and bounded states. Test unavailable reports and revocation. Consider a digest only after per-type preferences and deduplication are verified. Start with an in-app preview. No scheduled sends until an owner approves the audience and frequency.

## Measurement and the founders dashboard

Use [privacy copy](../../app/public/privacy.md), [usage rules](../../app/src/features/usage/README.md), [diagnostic rules](../../app/src/features/error-reporting/README.md), [report definitions](../../shared/ANALYTICS.md) and [dashboard operations](../../founders-dashboard/README.md). The founders need to name the workspace owner before assigning ongoing operations.

| Data source | Interpretation | Maintenance rule |
|---|---|---|
| Device usage queue | Optional foreground activity, actions and outcomes | Off unless the stored preference is exactly `'true'`. A failed preference read stays off. Keep the event allowlist, bounded queue, retry IDs, redacted fields, account isolation and opt-out clearing. No raw route parameters or free text. |
| JavaScript diagnostics | Optional software errors from consenting authenticated users | Independent switch, off by default. Messages or stacks may still contain personal information. Treat reports as sensitive. JS capture cannot establish a native crash-free rate. |
| Server milestones | Existing account and ranking records support distinct-ranking milestones regardless of the usage switch | Avoid describing this as consented device telemetry. Separate complete histories from existing accounts with incomplete tracking. Respect deletion effects. |
| Recommendation measurements | Actual preceding views and later outcomes | Separate generated lists, visible impressions and mature follow-up. Avoid summing overlapping breakdowns. No causal claim from observational rates. |

### Add one dashboard measure end to end

1. Write down the user question, eligible population, numerator, denominator, time zone, time window, duplicates, deletion effects, late arrivals and missing-data behavior. Decide if existing records answer it. A collection change needs a separate privacy decision.
2. Extend [shared definitions](../../shared/src/analytics.ts), then implement the authorized aggregate and [API mapping](../../packages/api/src/analytics.ts). Test non-admin denial, stale permissions, small and empty samples, platform filters and internal-account handling. Keep report authorization on every read and export.
3. Update [model](../../founders-dashboard/src/model.ts), [controller](../../founders-dashboard/src/controller.ts) and [view](../../founders-dashboard/src/view.ts). Match chart, accessible data table and exported numerator/denominator. Abort stale requests, clear on account changes and require a fresh authorized CSV read. Keep dashboard sessions isolated from ordinary app sessions.
4. Check the current defaults. Days follow America/New_York. Default reports use 30 complete days. Today is partial. D1, D7 and D30 retention require complete follow-up plus the documented late-arrival allowance. Activation uses first/third distinct submitted Bevs within seven days for eligible accounts. Missing denominators render as unavailable. The warning below 20 observations indicates a small sample. It makes no statement about statistical significance.
5. Run `npm test -w founders-dashboard`, `npm test -w packages/api` and `npm test -w app -- --runInBand --watchman=false 'features/(usage|error-reporting|settings)'`. Check [pgTAP 62](../../supabase/tests/62_founder_analytics.test.sql) and [cost guards](../../supabase/tests/63_founder_analytics_cost.test.sql). If privacy copy changes, update the Markdown then run `node app/scripts/gen-privacy-text.mjs` from the root and verify with `--check`. Reconcile synthetic events to totals before release.
6. If access or accuracy fails, hide the affected panel and export or suspend the affected collection. Preserve underlying product actions and document missing periods. Never turn collection on by default to repair a small sample.

## Product decisions that need owners

- **Activation and return behavior.** Start with the existing definitions. Investigate where a user gets stuck through manual walkthroughs. Compare a shorter first rank or a clearer saved-list return path one at a time. Track eligible cohorts and guard against more abandonment or accidental posts.
- **Subscriptions, partner placements or creator credits.** These are ideas in [the vision](../../vision.md) and [icon notes](../../ICON-PIPELINE-VISION.md). Begin with a non-transactional concept review. Decide entitlement ownership, costs, moderation, consent, restoration and support before building a payment or partner workflow. Keep sponsored placement labeled and independent of organic ranking. Require a clear way to remove it.
- **Platform expansion.** First inventory native module support, permission descriptions, links, file formats, push handling and background behavior. Maintain explicit web fallbacks. Confirm owner support and a device test plan before committing to another release platform.

[Feature playbook](README.md) · [Previous](05-catalog-and-media.md) · [Next](07-delivery.md)
