# Generated drink icons: deployment and recovery

The automatic path is `create_bev` → durable `bev_icon_jobs` → pg_net wake-up
(or the minute cron drain) → `generate-bev-icon` → Storage → the app's icon
read/polling path. A photo-less drink has no generation job. Generic catalog
icons are authored separately and published by `icons-sync` after merge.
Personal tasting photos are post media, not replacements for catalog icons.

## Why queued icons can remain missing

The worker is off unless `ICON_GENERATION_ENABLED=true`. Function deployment,
Cloudflare credentials, private style references, matching webhook credentials
in the function and Vault, and an active drain must all be present. The
repository's backend deploy job is still a stub: merging does not configure
or deploy any of these. GitHub secrets are not proof of hosted readiness.

The December 9 changes also fix two runtime problems:

- App uploads can be 1600px, while Workers AI input images must be below
  512px. The worker prepares a copy at at most 480px, preserving aspect ratio
  and the original Storage photo. Baseline JPEG and supported 8-bit PNG are
  accepted; native/web creation re-encodes HEIC/WebP before upload. Unsupported
  legacy/progressive files fail once, before a provider call, and keep their
  original photo. Decoder dimensions and decompression are bounded.
- The database wake-up has a five-second timeout. Hosted requests now return
  HTTP 202 after authentication/configuration checks and register the work
  with `EdgeRuntime.waitUntil`. **Accepted is not completed.** Read queue
  state and structured `job_finished` / `background_finished` logs for the
  result. Preflight stays synchronous and never claims work.

The reference exporter chooses at most twenty unbranded images, preserving
vessel diversity. Catalog growth cannot produce an index the worker rejects;
all generic wine glasses are classified as stemmed. Each generation still
uses three references plus the user's source photo.

## Configure with generation disabled

1. Review and apply pending migrations through the existing backup and
   deployment process, including `20261209000100_bev_icon_pipeline_operations.sql`.
   No script here runs `db push` or changes unrelated functions.
2. Set function secrets with `supabase secrets set --env-file <private-file>
   --project-ref <project-ref>`. The private file needs
   `ICON_GENERATION_ENABLED=false`, a dedicated random `ICON_WEBHOOK_SECRET`
   (32–128 URL-safe characters), `CF_ACCOUNT_ID` and `CF_API_TOKEN`. Do not put
   secret values on a command line or in Git. Never use a Supabase key as the
   webhook bearer. Supabase supplies the function's URL/service-role key.
3. Deploy only this worker:
   `supabase functions deploy generate-bev-icon --use-api --project-ref <project-ref>`.
   Its checked-in `verify_jwt=false` is intentional: the handler checks the
   dedicated bearer, not a user's JWT.
4. Render and upload the unbranded references after the bucket MIME migration:
   `node --env-file=supabase/.env --experimental-strip-types scripts/icons/export-style-refs.mjs`.
   The pinned renderer setup is in the icon authoring README. Add `--dry-run`
   to render locally without uploading. Both the PNGs and the final JSON index
   must upload successfully.
5. Configure the matching Vault pair and minute cron with the operations CLI.
   Preview is the default; only `--apply` writes. Use the SAME webhook value
   as the function. Run status and the signed preflight afterward.

The operations CLI reads `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and
`ICON_WEBHOOK_SECRET` from a local, ignored environment file. It requires an
explicit matching target, follows no redirects, bounds requests, and prints
allowlisted diagnostics rather than secrets or raw server errors.

```sh
node --env-file=supabase/.env --experimental-strip-types scripts/icons/worker-ops.ts configure --project-ref YOUR_PROJECT_REF
node --env-file=supabase/.env --experimental-strip-types scripts/icons/worker-ops.ts configure --project-ref YOUR_PROJECT_REF --apply
node --env-file=supabase/.env --experimental-strip-types scripts/icons/worker-ops.ts status --project-ref YOUR_PROJECT_REF
node --env-file=supabase/.env --experimental-strip-types scripts/icons/worker-ops.ts check --project-ref YOUR_PROJECT_REF
```

`status` checks Vault matching (using a token digest), the active minute cron,
pg_net, bucket permissions/MIME limits and aggregate queue/backfill counts.
`check` additionally verifies the deployed function, provider configuration
presence, all reference hashes/bytes/dimensions and background-runtime support.
Expect `ready:true`, `generationEnabled:false`, `backgroundSupported:true` and
`claimed:0`. These checks do not call Cloudflare or establish image quality,
provider credential validity, successful output writes, or native rendering.
The Deno `generate-bev-icon/check.ts --url <worker-url>` CLI remains available.

## Pilot, enable and backfill

Run the capped real-photo evaluation and human review described in
[icon-quality-evaluation.md](icon-quality-evaluation.md). A previous real-photo
smoke failed visual fidelity; unit tests cannot approve its replacement.
When the pilot is acceptable, set `ICON_GENERATION_ENABLED=true` through the
same private secrets-file flow. The next minute drain processes eligible
queued drinks automatically; new photo-backed creations also wake it.

Jobs older than 24 hours, terminal failures and exhausted attempts are not
silently revived. Inspect a small missing-art batch, then explicitly requeue
it. Start with a limit of one for the live end-to-end pilot.

```sh
node --env-file=supabase/.env --experimental-strip-types scripts/icons/worker-ops.ts backfill --project-ref YOUR_PROJECT_REF --limit 1
node --env-file=supabase/.env --experimental-strip-types scripts/icons/worker-ops.ts backfill --project-ref YOUR_PROJECT_REF --limit 1 --apply
```

The RPC caps each request at 25. It considers active drinks with an existing,
safe photo object and no authored/generated icon. It prefers the original
creation photo, falling back to the current photo if the original disappeared.
Completed jobs, active leases and already queued retries stay untouched.
Repeated apply calls move to remaining candidates; they do not reset newly
queued work. It works for stored photo-backed catalog rows too, but generic
rows without photos need the authored icon workflow. The SQL preview also
supports a UUID cursor (`p_after`) for inspecting a large backlog.

With generation disabled, apply only queues work. With generation enabled,
apply wakes the normal worker and can incur provider usage. Monitor completion
before increasing the batch; check a resulting icon in the app at feed size.
Disable again by setting `ICON_GENERATION_ENABLED=false`. Already registered
in-flight work may finish. Original photos and completed icons are preserved.

## Failure behavior

| Condition | Behavior |
|---|---|
| Wrong bearer / method | 401 / 405; no queue access |
| Disabled | 200 with `disabled:true`; no queue/provider access |
| Hosted work accepted | 202; observe logs and the durable queue for completion |
| Missing provider configuration | 503 before scheduling/claiming |
| Missing/corrupt references | Background failure before claim; preflight 503 |
| Transient source/provider/storage failure | Persist retryable failure with backoff |
| Unsupported source or permanent provider rejection | Persist terminal failure |
| Quota exhaustion | Release without consuming an attempt |
| Stale worker completion | Fenced out; cannot publish over a newer claim |
| Outcome reporting failure | Background 503 diagnostic; lease recovery remains the fallback |

## Verification and deployment status

Regression tests cover source normalization and invalid inputs, early
acknowledgement, background failures, auth/disable/preflight isolation,
allowlisted readiness, reference selection and preview/apply behavior. The
pgTAP suite covers wiring, rotation, role permissions, backfill eligibility,
limits, idempotence, original-photo retention and normal worker claims.

Local Node compatibility tests are not a substitute for Deno. CI runs actual
Deno checks/tests and a clean Supabase migration replay with pgTAP. A local
run on December 9 could not start Deno or Docker; see the PR for exact results.
No hosted migration, deployment, reference upload, generation, activation or
live end-to-end verification is claimed by these repository changes.

Primary runtime references: [Cloudflare input limits](https://developers.cloudflare.com/changelog/post/2026-01-28-flux-2-klein-9b-workers-ai/)
and [Supabase background tasks](https://supabase.com/docs/guides/functions/background-tasks).
