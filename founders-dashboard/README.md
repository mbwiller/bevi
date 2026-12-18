# Bevi founders dashboard — #393

A separate web workspace in the Bevi repository for usage, activation, signup-cohort
retention, discovery, recommendations, feature use and reliability. It is independent
of the founders' **ticket board**. No changes to that board or its hosting are required.

This implementation has **not been deployed**, connected to a hosted production
database or verified in a controlled iOS/web journey. Keep issue #393 open until
the rollout checks below and founder acceptance are recorded. Opening a PR does
not install the migrations or ship the instrumented client.

## Data and access

- Uses `createBeviApi` and the optional `BeviApi.analytics` contract, version 3.25.
  The browser never imports Supabase directly or uses the daily-export token.
- Existing Bevi username/password sign-in; only backend `admin` accounts can
  read reports. A `tester` role does not grant analytics access. Provision roles
  through the existing administrative process; the dashboard cannot grant them.
- Sessions use a separate, tab-scoped `sessionStorage` prefix, with a memory-only
  fallback when browser storage is blocked. It never reads the app's localStorage
  session. A fresh per-page SDK storage/channel key isolates auth broadcasts from
  other tabs, while the adapter maps credentials to stable tab-local persistence
  across reloads. Password fields are cleared immediately on submission, and passwords
  never enter report state, analytics or logs.
- Authorization is enforced by the backend on **every report and CSV read**.
  `canRead()` is only a UI gate. Role revocation takes effect on the next read or
  export. Sign-out, account changes and pagehide immediately clear rendered
  reports; request generations and aborts discard stale responses and downloads.
- Reports are not persisted or instrumented as app visits. An explicit CSV export
  downloads aggregates only after a fresh authorized read. The API quotes cells
  and neutralizes spreadsheet formula prefixes. It exports rate numerators and
  denominators separately; `value` is not a precomputed percentage. Every row
  includes the date, platform, version, account-cohort and internal-traffic filters.
- A restrictive Content Security Policy permits the built public Supabase origin,
  same-origin scripts/styles/images and no inline code, third-party analytics,
  frames or form navigation. The production build rejects test modules in its graph.

## Metric definitions

The reusable inventory is [shared/ANALYTICS.md](../shared/ANALYTICS.md) and
[`ANALYTICS_DEFINITIONS`](../shared/src/analytics.ts). The dashboard uses those
definitions directly and attaches definition/source/coverage details to every
measure and chart. It displays the report window, eligible sample, distinct
people, previous period where supported, collection dates and refresh time.

- Days use **America/New_York**, including DST. The default is the last **30
  complete days**. The 7/30/90-day presets end yesterday; Today is explicitly
  partial and has no previous-period comparison. Custom ranges are at most 90
  days and start within the 210-day retention window.
- Internal accounts (explicit admin/tester roles, current or at collection) are
  excluded by default. Platform, app version and new/existing-account cohort
  filters are visible. Unsupported server milestone/ranking release slices show
  unavailable values instead of silently ignoring the filter.
- Percentages divide the returned numerator by the eligible denominator. Zero or
  missing denominators show **no eligible sample**, not 0%. Rates compare in
  percentage points. A zero previous count never produces an infinite change.
- Retention is **exact-day by observed signup cohort**, with a closed D1/D7/D30
  follow-up day plus seven days for late arrival. Immature cohorts have no rate.
  Activation measures first/third distinct submitted Bevs within seven days among
  accounts with complete server milestone history. These are different populations
  from the ordered client onboarding funnel and current account count.
- Current accounts are a present balance, not a historical count. Account deletion
  revises prior reports. Active people are never summed across days. Small samples
  (fewer than 20 people, or denominator observations if people are unavailable) get
  a directional-use notice; 20 is a display warning threshold, not a significance test.
- Recommendation conversions use actual preceding views and mature seven-day
  follow-up, not served requests. Grouped position/category/policy views are
  separate dimensions of the same exposures and cannot be added together.
  Immutable captured reactions retain Unknown for older outcomes. Observational
  conversion is not evidence of causation or calibrated recommendation quality.
- Signup starts and native crashes remain **Not instrumented**. JS reports cannot
  establish crash-free native sessions. Undelivered/opted-out usage is not a census.

## After the starter quiz

The Overview group appears when the 3.30 engagement RPC is installed. It uses the same report and CSV authorization rules. A deployment with the original RPC still answers other dashboard reads. Always use synthetic accounts in a local database for verification.

| Question | How to read it |
| --- | --- |
| Did someone rank voluntarily? | Among observed new accounts finishing onboarding in their first week, count successful ranking submissions strictly after completion and within the next seven days. Wait an additional seven days for delivery. Starter submissions can still qualify for the historical first and third milestones. |
| Did they form a habit? | Count people logging on three different New York dates in the last seven days of the range, divided by observed active people in those days. A ranking submission or a repeat log qualifies. A re-rank does not. |
| Did they try a suggestion and enjoy it? | Check viewed-to-ranked conversion alongside the Loved share among known, first attributed reactions. The first rate includes unconverted mature views. The second excludes those views and unknown reactions. Comparing the two as the same population would bias interpretation. |
| Was a repeat log quick? | Request median for successful repeat saves, including the network. Read failure rates separately. This excludes time spent choosing a Bev. |

Usage sharing remains opt-in. Partial coverage, deleted accounts and small samples limit interpretation. Compare similar signup cohorts and platform filters on complete observation windows. No geographic, caption or preparation text is collected for these measures.

## Build and local verification

Node 22+, one root lockfile. No framework or new runtime package is needed:
TypeScript/CSS, the existing Bevi API/shared packages, esbuild and Vitest. The
build generates CSS variables from `design/system/project/tokens.json` and copies
the existing Bevi wordmarks. Layout has desktop navigation, a mobile scrollable
nav, both themes, 44px controls, visible keyboard focus, chart data tables and
reduced-motion support.

From the repository root:

```sh
npm ci
npm run typecheck -w founders-dashboard
npm test -w founders-dashboard

# Real API build: set the TWO PUBLIC variables using the hosting environment or
# a gitignored founders-dashboard/.env.local. No backend secrets are needed.
node --env-file-if-exists=founders-dashboard/.env.local founders-dashboard/scripts/build.mjs
npm run preview -w founders-dashboard
```

Configuration (see `.env.example`): `PUBLIC_SUPABASE_URL` and
`PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The build requires HTTPS except for localhost,
rejects secret/service-role and unrecognized keys, and only injects these two
public values. Never set a service-role key, database password or daily-export token.

For an entirely synthetic preview with **no live API connection**:

```sh
npm run build:preview -w founders-dashboard
npm run preview -w founders-dashboard -- --preview
```

Open `http://127.0.0.1:4173`. `DASHBOARD_PORT` changes the port; the server binds
only to loopback. The preview has a permanent **Synthetic preview** banner and a
separate `.test-output/` build, never deployed with `dist/`. Useful cases:
`/?state=signedout`, `/?state=denied`, `/?state=empty`, `/?state=error`, plus
`#activation`, `#retention`, `#discovery`, `#recommendations`, `#features`,
`#reliability`. In the preview only, username `member` simulates denied access;
any other username simulates a founder, with any nonempty test password. These
are not real Bevi credentials and the fake API cannot enter production.

The `founders dashboard` CI job runs typecheck, fixed-data/controller/DOM/config
tests, a production build with public placeholders, a module-graph fixture check,
and a separate synthetic build. It never deploys. Backend pgTAP tests cover the
actual SQL; dashboard fixture tests do not substitute for SQL verification.

## Hosting and operations

The entry point is this new workspace, with a URL still to be configured. A
prospective Vercel project uses root directory **`founders-dashboard`**, the root
npm workspace install, and output `dist/`. `vercel.json` disables all automatic
Git deployments; creating this workspace does not create a Vercel project. Both
owners review this joint workspace/CI change before any deployment decision.

Other static hosts must serve the generated HTML/assets on the same origin and
apply the generated `_headers` rules (or equivalent). In particular, enforce
`frame-ancestors 'none'` as an HTTP header, not just a meta tag, plus no-store,
no-referrer and nosniff. The HTML contains the exact allowed backend origin.
Use a dedicated dashboard origin; do not mix it with untrusted same-origin content.
There is no service worker or route rewrite requirement; views use hash fragments.

| Area | Owner | Operational behavior |
| --- | --- | --- |
| Authorization, migrations, query cost, retention jobs | Arjun | Check admin gate, cascade deletion and cron health; investigate server milestone failures. |
| Dashboard, app measurement and release | Matt | Build the public-config dashboard, ship instrumented clients, verify UI/device journeys and opt-out. |
| Definitions and acceptance | Both founders | Review cohort/sample meanings and reconcile controlled observations before closure. |
| Refresh | On load, changed filters or explicit Refresh | Each report is a fresh backend read; every CSV reads again. No polling or cached historical snapshots. |
| Usage retention | 210 days | Events, sessions and user/day facts expire; client retries keep stable IDs and accept up to seven days late. |
| Milestone retention | Account lifetime | First/third distinct Bevs remain stable after drink-ranking removal; account deletion removes them. |
| Recommendation / JS history | 90 / 30 days | Coverage is explicitly limited; migrations in the existing recommendation/diagnostics PRs are prerequisites. |

## Rollout and founder acceptance (pending)

The stack is contract #395 → backend #396 → app tracking #397 → this dashboard,
on the existing feature/search stack. Recommendation observation (#374) and JS
diagnostics (#381) must actually be merged and deployed before claiming those
sources work on a device. Installation/first-observation dates come from the
server, never from a PR date.

1. Arjun reviews the additive migrations and backup/rollback plan, applies them
   through the normal deployment process, and verifies retention cron and the
   founder gate. No hosted migration was run during implementation.
2. Matt ships the instrumented iOS/web client and configures the separate dashboard
   with the same backend's public URL/key. No TestFlight build was made here.
3. Verify desktop/mobile and both themes in a real browser: all seven views,
   date/version/cohort/internal filters, keyboard navigation, narrow tables,
   loading/error/retry/empty/immature states and CSV download. Browser automation
   was unavailable in the implementation session, so visual inspection is pending.
4. Run a controlled journey with a disposable **ordinary** account (or explicitly
   include internal traffic). Record release, New York dates and expected actions:
   one foreground session; ordered successful onboarding steps; three distinct
   rankings; a rerank/removal; a visible search, result interaction and save; a
   barcode miss and creation; a comparison flow; an explicit draft save/resume;
   a named list and tasting/social actions. Background refreshes and refetches
   must not add visits/searches. Maturity-gated metrics correctly remain empty
   until their follow-up closes; fixed-data SQL tests cover the clock advancement.
5. Reconcile expected counts against authorized source/aggregate queries. Repeat
   retries/offline reconnect, account switching, opt-out and account deletion.
   Check arrival/loss indicators and ensure raw input never appears in payloads.
6. Check recommendation view visibility and later save/rank/reversal/reaction
   attribution using actual preceding impressions; distinguish mature exposure
   conversion from current requests. Compare JS reports with native coverage limits.
7. Verify ordinary/tester/signed-out direct report/export denial, and role revocation
   on a fresh read/export. Confirm the old account's screen and pending download
   cannot survive an account switch or sign-out.
8. Record actual host, versions, installation time, reconciliation evidence, query
   runtime at the current data volume, retention health and founder acceptance in
   #393. **Leave the issue open until that verification is complete.**

The backend CI includes a synthetic query-cost smoke test (54,000 usage observations
and 3,000 recommendation impressions over two 30-day periods). An observed run took
1,046 ms; this is a CI measurement, not a production response-time guarantee. Recheck
at representative production volume and inspect indexes before raising limits.
