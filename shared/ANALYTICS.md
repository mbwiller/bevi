# Founders analytics — contract 3.25 / issue #393

The requester chose a separate web dashboard within this repository. It uses the
same username/password authentication and `BeviApi` data layer. Only `admin`
accounts can read reports or export aggregate CSV; `tester` is not a founder.
The existing founders' ticket board and its repository are independent.

## Metric inventory and honest history

The executable definition sheet is `src/analytics.ts` (`ANALYTICS_DEFINITIONS`).
Every displayed measure has a source, definition, unit, sample/denominator,
period, and an availability state. Null/unavailable is never rendered as zero.

| Area | Existing evidence | New measurement | Limits |
| --- | --- | --- | --- |
| Growth | Profiles and creation times | Qualified foreground sessions and user/day activity | Deleted accounts disappear; historical profiles are not historical visits. No pre-authentication acquisition tracking. |
| Activation | `ranking_events` distinguishes submit/rerank/backfill | Server first/third-distinct-Bev milestones for new accounts; ordered client onboarding steps | Existing users' complete first/third history is unknown. Backfills are excluded. Signup starts are Not instrumented. |
| Retention | No dependable visits before this change | Exact-day D1/D7/D30 signup-cohort activity and reactivation | No fabricated pre-collection cohorts. Denominators include only observed new-account cohorts with mature windows. |
| Discovery | Catalog lookup results are ephemeral | Completed visible search, result interaction, barcode outcome and downstream action observations | Never search text, barcodes, form contents, GPS or photos. Temporal attribution is observational. |
| Recommendations | Requests, impressions and outcomes in PR #374 | Release/session context and immutable reaction at future ranking outcomes | PR #374 is open at implementation start; deployment unverified. Served is not viewed. Old reactions remain Unknown. Retention is 90 days. |
| Features | Some current rows and `ranking_events` | Successful named actions, comparison flow IDs and explicit draft actions | Current rows cannot recreate removals, abandoned flows or historical engagement. Client observations cover instrumented clients only. |
| Reliability | JS reports in PR #381 | Bounded action latency/error summaries and delivery health | PR #381 is open at implementation start; deployment unverified. JS retention is 30 days. Native crashes remain outside this dashboard. |

No collection start date is hard-coded from a PR date. The database reports its
installation time, first observations, latest receipt and source retention.
Before a source has observations in the relevant period it is labelled as
unavailable/not yet collected. Coverage warnings remain visible when a requested
period reaches beyond retention or before collection. Zero in a covered period
means no recorded events, not proof that no uninstrumented person did the action.

## Windows, cohorts and deduplication

- Reporting days use **America/New_York**, including DST. Dates are inclusive
  calendar days. Today may be selected but is marked partial, with previous-period
  comparisons withheld until the day closes. A request spans at most 90 days. Previous-period
  comparison uses the immediately preceding equal-length date range and the
  same filters. DAU/WAU/MAU end on the selected final day and cover 1/7/30 days.
- Default exclusions are accounts explicitly marked `admin` or `tester`, either
  at collection or now. The visible Include internal traffic filter is the only
  way to include them. No handle patterns or guessed identities are excluded.
- Date/platform/app-version and new/existing-account cohort filters are applied
  before aggregation. Historical server events have no release context; release
  slices must label those measures unavailable instead of ignoring the filter.
- A qualified session is a caller/session UUID with visible app activity. A
  session expires after 30 minutes without observed foreground activity. Token
  refreshes, background fetches, automatic reporting and dashboard reads are not
  visits. A session spanning midnight is counted once, on its first day; daily
  users may appear on both days. Distinct users are never summed across days.
- New/existing cohort means account creation inside/before the reporting period.
  Activation is first/third **distinct** submitted Bev within seven elapsed days
  after signup, with a fully observed seven-day follow-up. Reranks and backfills
  do not advance milestones; a later removal does not erase a milestone.
- Retention is **exact-day**, not rolling: any qualified activity on signup day
  + 1/7/30. The observation day must be closed plus seven days to accept late
  events. Cohorts without that follow-up show no percentage. Only post-collection
  signup cohorts observed by an instrumented client are eligible; coverage and
  sample counts accompany them. Reactivation requires a prior observed visit,
  30 inactive days with coverage, and renewed activity.
- Each delivered event is deduplicated by authenticated user + event UUID,
  first write wins. Flow counts use user + flow UUID. Duplicate IDs from another
  account cannot overwrite data. Event occurrence time, not arrival order,
  determines ordered funnels and date membership.
- Search attribution requires an earlier interaction for the same user/Bev,
  within seven days. Creation-after-miss uses a one-hour temporal window and is
  explicitly not a claim that the new drink matches a prior search.
- Recommendation conversions use the **latest actual preceding impression**
  for the caller/Bev within seven days. Each outcome is attributed once. A
  conversion denominator is mature exposure rows, not served lists. Position,
  category and policy groups are aggregate slices, never individual users.
  Reaction comes from the ranking at the action time, not a later mutable row.
- Comparison abandonment is inferred after 24 hours without a completion plus
  the seven-day late-arrival allowance. Automatic draft persistence is not an
  explicit save-for-later action.

## Collection, deletion and operations

Usage schema v1 accepts at most 50 events / 64 KiB per authenticated call. It
accepts seven days of late arrival and five minutes of clock skew. A strict
name/property/value allowlist is enforced before persistence and again by the
server. The client only projects fixed enum fields, numbers and eligible content
IDs; it never serializes API arguments/results, exceptions or user input.

Delivery includes the queue owner's expected user ID as an authentication guard.
The server compares it to the authenticated caller before accepting any event;
it never uses the supplied ID as the stored identity. This closes the race where
the session switches while a request is obtaining its token.

Measurement is best effort and cannot delay or fail a product action. The
bounded device queue retries the same IDs, expires old entries and records known
delivery loss. Account changes/sign-out clear the old queue and invalidate late
callbacks; an old account's event is never relabelled as the new account. A
device-local usage switch clears queued observations when disabled. A device
that never reconnects cannot report its loss, so delivery health is a lower bound.

Raw usage, session and user/day observations are retained for 210 days (covering
90-day comparisons plus a 30-day active-user lookback). Milestones and the
distinct-Bev ledger are retained with the account to keep first/third rankings
stable. All user-linked analytics cascade on account deletion, including
derived rows; aggregates are computed from the remaining records, so deletions
can revise old reports. Recommendation and JS-report retention remain 90 and
30 days respectively. The privacy disclosure must describe these distinctions.

Dashboard queries and exports are bounded to a reporting window, return only
aggregate rows, and use indexed session/user-day/milestone facts where possible.
They never use the daily-export token or a service-role key in a browser. The
existing `daily_stats` export is unchanged: its inclusion of internal accounts,
backfills, timezone and current-state semantics are explicitly different.

Arjun owns database access, retention jobs and collection health; Matt owns the
dashboard/app measurement and client release. Both review the shared definitions
and separate dashboard hosting configuration. Rollout order is migration/API,
instrumented app, then dashboard. Deployment and native/web source-to-report
verification are release checks; merging code does not establish live coverage.
The issue stays open until founders confirm the deployed numbers and device
journey. Observational recommendation rates are not causal quality estimates.
