# First-party JavaScript diagnostics

`captureError` filters expected API errors and scrubs credentials before the
bounded queue receives a plain report. The transport drops extras, IDs in query
keys, request bodies and breadcrumbs. Each report includes app/build/runtime
versions and platform. Only authenticated accounts send; initial-render reports
are held in memory until the session is known, then dropped if signed out.

The root layout and its fallback error boundary each own the reporting lifecycle.
The native global JS handler is chained, never swallowed. Web error and unhandled
rejection events are observed without cancelling default handling. Native promise
rejections and native process crashes are not intercepted in this phase; Apple's
crash reports remain the native-crash destination. No private Hermes rejection
tracker or native crash SDK is installed.

At most20 distinct reports queue per account, at most24 hours, at most5 delivery
attempts. Duplicate error bursts collapse for60 seconds. Report IDs survive retries;
the backend deduplicates them. Sign-out/account switching removes previous queues,
disabling reporting removes all queued reports. The device-local preference
persists; reporting is off unless its saved value is exactly `'true'`.
The backend retains reports for30 days and allows reads only to administrators.
Account deletion cascades server reports. Failures in reporting never call the
error seam and cannot cause a reporting loop.

Credential scrubbing does not remove every kind of personal data. Error messages
and stack traces may still contain emails or handles, as disclosed in
`public/privacy.md`.

Release verification after backend deployment: on a built iOS and web app, an
internal tester explicitly enables reporting, then opens Settings → Error
reporting → Send test report. Record the
confirmed ID. An administrator queries `app_error_reports` for that ID and checks
build/runtime, source=test, and absence of credentials. Also trigger a controlled
render exception in a development build and confirm source=render survives the
fallback. Test an offline error then reconnect, sign-out cleanup and opt-out.
The unit/pgTAP tests do not establish built-device delivery. No deployment or device
verification is claimed by these changes.
