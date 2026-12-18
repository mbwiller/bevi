# Usage measurement (#393)

`startUsageTracking` mounts once in the app shell. Visible launch/resume and route
changes qualify as foreground activity; route strings are never sent. Same-user
auth refreshes and background polling do not create visits. A settled action is
dated to the visible interaction that started it, so an app suspended across
midnight cannot create a later background visit. Sessions expire after 30 minutes
without observed activity, and their identity survives a short relaunch.

The independent `measured` wrapper projects only explicit action enums, success,
bounded latency/error codes and eligible Bev IDs. It preserves the original
promise/return/error and does not replace the bug reporter's API listener.
Recommendation request context is passive; actual impressions remain in the
existing viewability collector. No arguments, results or exception messages are
serialized. A strict local guard also checks the restored disk queue before use;
the API and database enforce their own allowlists.

Search measures one first page for each changed, settled query while the screen
is visible. Pagination/refetch and query text are excluded. Onboarding steps,
comparison transitions and explicit draft save/resume/completion are separate
events. Automatic draft writes are not saves. Named-list views are recorded once
per focused screen entry and do not pretend to measure API latency.

The queue holds at most 300 events, sends batches of 50, retries stable UUIDs with
backoff capped at five minutes, and expires entries at seven days. Account or
permission changes invalidate callbacks; delivery includes the originating
account guard checked by the database. Sign-out and opt-out clear queued data.
Known overflow/expiry/rejection losses and failed attempts are reported after
reconnection; an offline device that never returns cannot report its loss.
Storage or collection failure never blocks a product mutation.

Usage sharing is device-local and off unless the saved preference is exactly
`'true'`. The optional disclosure under Continue in profile setup uses the same
control as Settings. Expanding it, leaving it untouched or continuing never
changes the preference. A failed or pending opt-in cannot start collection.
Disabling stops capture immediately and clears queued events. If the setting
cannot be written, the queue tries deleting the old opt-in before warning the
person to retry. No earlier steps are reconstructed. The voluntary ranking
metric needs an observed completion, so people who enable sharing later will
be missing from that cohort. See `public/privacy.md`. Server account
and ranking milestones use existing product records regardless of this switch.
See `shared/ANALYTICS.md` for reporting definitions and deletion/retention rules.

Validation covers account-switch/in-flight races, opt-out during preference load,
suspension, retry/deduplication, queue overflow/expiry, payload projection and
search pagination/refetch. Deployed iOS and web source-to-report journeys remain
release acceptance checks; unit tests do not claim deployed instrumentation.
