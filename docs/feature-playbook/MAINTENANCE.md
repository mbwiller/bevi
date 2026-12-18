[Playbook](README.md) · [Roadmap](ROADMAP.md) · [Delivery](07-delivery.md) · [Benchmarks](BENCHMARKS.md)

# Keeping Bevi working after a release

Use the [symptom table](#diagnose-by-symptom) during an investigation. Use the [release record](#release-record) when handing off a change. The routines below are suggested habits. They do not set an on-call schedule or imply that production alerts, jobs or backups are configured.

## First five minutes

1. Identify the failing action and affected surface. Record web revision or device build, runtime, update, contract, affected capability and time range. Use a synthetic account to reproduce. Keep real identifiers, screen captures, credentials, notes and location out of public discussions.
2. Separate a display error from an unsuccessful write. A lost response may mean the write succeeded. Check the owner-authorized read first. Avoid blind retries of ranking, posting, code rotation, deletion or any future charge.
3. Determine whether the same behavior occurs on the previous app with the current schema, the new app with the previous schema, or both. Compare the actual release record with [the compatibility matrix](07-delivery.md#compatibility-matrix). A merged commit provides source evidence only.
4. If access, deletion, recovery or money is involved, have the owner contain the affected path first. Preserve protected reads and existing data. Use an existing supported control or a reviewed correction. This guide does not assume every feature has a remote switch.
5. Add a regression at the layer where the wrong decision occurred. Include a user-visible check and verify the same scenario after the correction. Document the scope still untested.

## Diagnose by symptom

| Symptom | First comparison | Safe response and proof |
|---|---|---|
| A screen fails during rollout | Read [client fallbacks](../../packages/api/src/errors.ts), [old backend tests](../../packages/api/test/oldBackend.test.ts) and the actual missing function name. Separate absent RPCs from rejected requests and transport failures. | Restore the compatible read. For a write with a selected photo, order or audience, retain the input and explain why it cannot be submitted. Verify a plain rank, search, feed and profile. |
| A signed-out link loses its destination | Check [the route stack](../../app/src/app/_layout.tsx), URL builder and current onboarding state. Check native association separately. | Preserve the intended internal destination through authentication where authorized. Recheck access after login and on account changes. A revoked target must stay unavailable. |
| A score and an old post differ | Compare [current preference and historical snapshot](02-logging-and-orders.md#model-the-action-before-touching-a-screen) and the legacy marker. | Explain historical versus current display. Never rewrite old snapshots to make them match. Rank twice and confirm one current preference. |
| The user sees two apparent posts | Compare event ID, request identity and kind. A re-rank can intentionally have history. | Reconcile a lost response before resubmitting. Test a deliberate second event independently of a retry. Preserve the selected post’s comments, likes and photos. |
| A large list stops or re-ranking loops | Compare eligible count with [the capped-read cases](BENCHMARKS.md#paging-and-placement). Check cursor, ties and a real concurrent edit. | Keep server size validation. Verify through the gateway with 1,001 items. Never submit a guessed position from a truncated list. |
| A search is slow or misses a drink | Compare exact IDs and order, category, aliases, offset, debounce, [query plan](BENCHMARKS.md#search-and-aliases) and viewer state. | Fix retrieval or an alias in isolation. Ensure detail requests do not scale with every visible result. Verify old names still resolve and restricted products stay excluded. |
| Recommendations disappear or repeat | Inspect viewer count, category, hidden set, impressions, time zone, evidence generation and [ranking version](../../packages/ranking/src/constants.ts). | Replay a frozen fixture, compare the first divergent step and restore the last valid policy. Do not alter historical rankings or collect extra interaction data to diagnose it. |
| A map has no relevant pins | Check [surface and scope](03-map-and-reminders.md#locate-the-right-surface), bounds, zoom, eligible assortment, directory results, provider loading and permission. | Restore plain results or list view first. Confirm two similarly named branches still lead to the correct address. Check an account with denied permission. |
| Someone receives an unwanted reminder | On the applicable branch inspect [nearby rules](10-places-and-logging.md#reminder-preferences-and-quiet-hours), user, local day, last active log, registration and OS state. | Stop affected registrations through the supported device path. Verify opt-out, account switch and a pending callback. Never use location trails to debug it. |
| An ordinary push is missing | Compare inbox event, notification switches, permission, registered installation, outbox eligibility and delivery receipt. | Recheck [routing and sender](13-operations-and-expansion.md#inbox-summaries-and-fewer-interruptions). Do not replay old pushes to test a fix. Use a controlled test event. |
| An icon is missing | Identify authored asset, generated art or personal media using [the image guide](11-catalog-and-creators.md#finish-generic-artwork-and-verify-automatic-icons). | Check eligibility, approved asset mapping, queue state, worker, storage and refresh in order. Retain a category or source photo fallback. Never submit a bulk backfill as a diagnostic. |
| Media cleanup lags | Compare eligible and exhausted claims with [the keep-list and reservation code](../../supabase/migrations/20261210000900_tasting_media_cleanup.sql). | Preserve all referenced objects. Test an edit during cleanup and queue recovery on a local fixture. Physical deletion needs independent verification. |
| A code reset is interrupted | Use [the recovery guide](../../app/src/features/auth/RECOVERY.md) to distinguish rejected, uncertain, expired and completed operations. | Follow the supported same-intent retry. A confirmed failure must permit recovery. Escalate through the owner if unavailable. Never ask someone to send a code or password. |
| An analytics chart reads zero | Check time zone, maturity, opt-in coverage, role, retention, late arrivals and current data definition. | Separate unavailable from measured zero. Reconcile synthetic numerator and denominator with the chart, table and export. Suspend misleading displays, never force opt-in. |
| CI fails before tests | Find the first failing step and compare the exact checkout, tool versions and workflow trigger. | Reproduce from a clean checkout, then repair setup or the failing assertion in its own scope. A green job on another commit requires comparison of the complete tree and test environment. |

## Local read-only checks

Run only in a **disposable local database** prepared with [the setup guide](../../ajit/SETUP.md) and the corresponding migrations. These examples assume an authorized local database role with visibility into the tables. An ordinary app account may be denied or see filtered results. An absent table indicates a schema mismatch. No query here claims a job, sends a notification or touches object storage.

### Verify the schema before investigating a queue

```sql
select conname, convalidated, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.feed_events'::regclass
  and conname = 'feed_events_ranking_id_fkey';

select indexname, indexdef
from pg_indexes
where schemaname = 'public' and tablename = 'bev_aliases'
order by indexname;
```

On the post-history baseline expect a validated ranking foreign key with `ON DELETE SET NULL` after the separate validation migration. Exercise [legacy feed visibility](../../supabase/tests/76_stack_rollout_compatibility.test.sql) independently. For aliases, check leading index columns before proposing a new index. Text search indexes have a different purpose from a lookup by Bev ID.

### Compare queue snapshots

```sql
select status, count(*) as jobs, min(created_at) as oldest_created,
       max(attempt_count) as maximum_attempts
from public.bev_icon_jobs
where status <> 'completed'
group by status order by status;

select count(*) as outstanding,
       count(*) filter (where attempts >= 5) as at_attempt_limit,
       count(*) filter (
         where attempts < 5 and
           (claimed_at is null or claimed_at < now() - interval '10 minutes')
       ) as ready_by_lease,
       min(queued_at) as oldest_queued
from public.tasting_media_cleanup;

select count(*) as unfinished, min(created_at) as oldest_created
from public.push_outbox
where sent_at is null;
```

Compare counts and oldest timestamps across several expected drain intervals on a controlled fixture. A failed icon can be retryable. A cleanup row can still be attached or on its final active attempt. A finished push can have been deliberately skipped. Use the actual [icon claim rules](../../supabase/migrations/20261210000100_bev_icon_pipeline_operations.sql), [cleanup worker](../../supabase/functions/tasting-media-cleanup/worker.ts) and [push sender](../../supabase/functions/send-push/sender.ts) for decisions. Do not infer deliverability from counts.

## Release record

Copy this into a reviewed engineering handoff. Keep operational details that are unsuitable for GitHub in the owner’s private release record. Use **unknown** for a field until there is supporting evidence. Record each environment separately.

```text
Feature and public source
Owner for client, backend, data and follow-up
Target branch, commit, immediate parent, last working release
Web revision and observed deploy
Phone build, runtime fingerprint, channel and update
Contract, ranking version, supported old readers and retirement condition
Required migrations in order, expected locks and last confirmed migration
Required functions, configuration names and capability defaults
Background jobs, latest complete generation, time and freshness objective
Data collected, audience, retention, deletion, opt-in behavior
Old app with new schema, new app with previous schema, current pair
Observed success, denial, interruption and recovery
Exact commands, pass/fail lines, skipped work and device proof
Stop trigger, first reversible action and owner
Verification after rollback, repair work and next review date
```

**Release sequence.** Review the current [deprecation ledger and rollout guide](../../DEVELOPMENT-ARJUN.md) sections 14–16. Confirm the prior schema and a tested recovery path. Test the new client with the old backend before merging anything that can publish the web app. Keep unready capabilities disabled. The release owner verifies additive schema and functions, checks roles and workers, then enables the supported path on the tested client. A native dependency requires an installed compatible build. Check old clients again once the new backend is present. Do not use a minimum-version setting as evidence that old binaries have disappeared.

## Rollback by layer

| Layer | Reversible step | What still needs checking |
|---|---|---|
| Layout or theme | Restore the previous entry point or reviewed build | Retained settings, saved drafts, route accessibility and compatibility with new stored values |
| Optional read | Omit the enhancement or select the known compatible endpoint | Stale cached results, supported older signatures, visible loading and empty states |
| New write | Stop accepting new intents and preserve existing receipts, drafts and protected records | Lost responses, duplicate retry, already committed content and a path to inspect it |
| Schema change | Prefer an additive correction and a compatibility view or function as needed | Rows written since rollout, constraints, dependent jobs and old clients. A code revert cannot undo data changes. |
| Worker or generated data | Pause affected work with the owner, keep the last complete generation and inspect active leases | Retry eligibility, reference retention, partial output and any irreversible sends or deletes |
| Metrics | Hide the affected readout and export, pause faulty optional collection if needed | Existing retention and deletion duties, incomplete windows and downstream calculations |

## Suggested review rhythm

- **Every feature change** — run [checks for the affected area](07-delivery.md#checks-to-select-from), capture one regression, refresh source links and confirm the existing fallback still works. Check sign-out while a request is in flight.
- **Every release** — fill the record above. Walk search → add → rank → feed → profile, plus one permission denial, a repeat or re-rank and a deleted item. Check old-client shape, app gate, explicit consent settings and current runtime.
- **During active rollout** — compare aggregate errors, cold payloads, queue age, worker completion and stale results against the baseline. Decide dates and thresholds with the owner. A growing queue over repeated intervals merits investigation even if individual jobs report success.
- **Weekly during development** — review stale PR bases and test skips, failing data jobs, delayed uploads, report coverage and pending icon or catalog review. Reconfirm the next operator action. No new tracking is implied.
- **Before a major launch or change to backups** — agree tolerable downtime and data loss. Have the operator restore into an isolated environment with outbound actions disabled. Verify database, storage, account dependencies, functions and schedules separately. Check surviving references and synthetic login. Record measured restore time and data age.
- **When retiring a feature** — inventory mobile builds, web, clients, jobs and exports. Stop new writes, preserve supported reads and document how retained data is deleted or kept. Remove old code only after the owner confirms a retirement condition with evidence. Add a new migration for a schema retirement.

## Keep the playbook current

Recheck [open issues](https://github.com/mbwiller/bevi/issues) and [pull requests](https://github.com/mbwiller/bevi/pulls) before a planning pass. Update the [roadmap](ROADMAP.md), [snapshot and dependency tables](README.md), relevant chapter and verification notes together. Preserve historical benchmark versions. Annotate new results separately.

For a future idea, write down one user problem, current behavior, smallest useful change, source links, dependency, visibility, a test that would fail if it broke, reversibility and a measurable stop rule. Add it under a product area with its actual status. Create no issue number, approval, delivery date or assignment by inference. Use [the copyable brief](07-delivery.md#copyable-feature-brief).

[Playbook](README.md) · [Roadmap](ROADMAP.md) · [Benchmarks](BENCHMARKS.md)
