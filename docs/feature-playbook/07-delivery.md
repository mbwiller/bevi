[Feature playbook](README.md) · [Previous](06-accounts-and-operations.md)

# Implementation, testing, rollout and maintenance

**Start with a decision.** Is this an app-only change, a visual experiment, a new capability shared with the database, a ranking policy or a change to native behavior? Pick the smallest appropriate branch. Keep production credentials, customer records and private planning material out of the repository.

## Establish the baseline

Use a clean checkout. These are inspection commands. Use a unique worktree and local branch name. When the task concerns a specific PR, identify its immediate parent before reviewing its diff.

```sh
git remote get-url origin
git status --short --branch
git fetch origin refs/heads/main:refs/remotes/origin/main
git fetch origin refs/heads/ui/gather:refs/remotes/origin/ui/gather
git fetch origin refs/heads/prototype/gather:refs/remotes/origin/prototype/gather
git fetch origin refs/heads/prototype/bevi-ui-explorations:refs/remotes/origin/prototype/bevi-ui-explorations
git fetch origin refs/heads/docs/feature-playbook:refs/remotes/origin/docs/feature-playbook
git diff --stat origin/main...origin/ui/gather
git worktree add --detach ../bevi-guide origin/docs/feature-playbook
gh pr list --repo mbwiller/bevi --state open --limit 100
gh pr view 424 --repo mbwiller/bevi --json baseRefName,headRefName,headRefOid,state,reviewDecision
```

The guide will be at `../bevi-guide/docs/feature-playbook/README.md`. To continue Gather use [the app guide](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md). For a fresh feature, branch from current main in its own worktree. With a coordinated stack, follow its owners’ instructions, preserve branch order and add commits normally. Do not rewrite an open PR’s history. A GitHub review branch, a merged change, a passed CI workflow, an applied migration and a tested build are different milestones.

## Choose owners and boundaries

| Area | Source and owner | What to coordinate |
|---|---|---|
| Expo, design system, ranking package | Matt · [app guide](../../app/CLAUDE.md) · [development notes](../../DEVELOPMENT-MATT.md) · [ranking rules](../../packages/ranking/CLAUDE.md) | Route protection, visual states, accessibility, design source and generated output, bundle and vector parity |
| Supabase, API, catalog and operations | Arjun · [backend guide](../../supabase/CLAUDE.md) · [development notes](../../DEVELOPMENT-ARJUN.md) | Append-only merged migrations, storage, access control, typed errors, old API behavior and hosted rollout |
| Contract, vectors and joint files | Both founders · [shared types](../../shared/src) · [conformance](../../packages/conformance) | Separate contract review for shared changes. Agree on version, optionality and compatibility. Flag root files, workflow, conformance and cross-lane edits. Confirm dashboard ownership. |
| Device and release | [App iOS notes](../../DEVELOPMENT-MATT-IOS.md) · [backend iOS notes](../../DEVELOPMENT-ARJUN-IOS.md) · [store checklist](../app-store-submission.md) | Native dependency changes, permissions, entitlements, runtime fingerprint, release channel and tested build ID |

Follow [repository rules](../../AGENTS.md) and [Ajit’s handoff](../../ajit/README.md) for work ownership and review. Use issue references and your own technical summary in public. Check [the app review checklist](../../.claude/agents/integrator-app.md) and [backend review checklist](../../.claude/agents/integrator.md) as applicable. The release owner handles production.

## Build one vertical slice

1. **Reproduce.** Describe the user, trigger, expected result, forbidden result and smallest fixture. Add a failing regression for a bug. For a new experience, specify empty, partial, error, retry, offline, denied and success states.
2. **Contract first when needed.** Extend [BeviApi](../../shared/src/api.ts) and [types](../../shared/src/types.ts) additively. Decide how older clients and servers behave. Update the [version](../../shared/src/index.ts), shared examples and conformance. Avoid inventing a new capability if an existing signal suffices.
3. **Persist only what is necessary.** Enforce ownership, access, validation, bounds, deletion, concurrency and idempotency on the server. Plan lock duration and indexes. A merged migration is immutable. A new additive migration gets a unique later timestamp. Test positive and negative cases with pgTAP. Keep privileged credentials server-side.
4. **Expose through the client.** Add typed mapping and precise fallback in [packages/api](../../packages/api/src). Keep the app behind that contract and synchronize the [test double](../../app/src/testing/fakeApi). An unsupported optional read can be empty. An unsupported write that would lose a requested field must fail visibly while preserving the input.
5. **Connect the surface.** Use existing [hooks](../../app/src/api/hooks) and [query keys](../../app/src/api/keys.ts). Separate identity, viewer, filters and pagination. Invalidate affected screens after writes. Discard stale asynchronous results when account, permissions or selection change. Follow [the design source](../../design/system/src) for visual changes. Register new routes in the correct protected group.
6. **Verify operations.** Write the feature-specific old/new compatibility cases, release prerequisites, owner, verification evidence, rollback and removal condition for any temporary fallback. Update privacy text only to reflect actual behavior. Review any new collection independently.

## Compatibility matrix

| Combination | Required behavior | Example |
|---|---|---|
| New app, previous backend | Common screens load. Missing optional reads degrade precisely. Protect user-entered fields. | Catalog search falls back to a single page. A photo-free ranking uses the previous RPC. A selected photo cannot be silently dropped. |
| Installed app, new backend | Preserve old function signatures, permissions, result columns and semantics. | Legacy feeds show the newest ranking per person and Bev, without repeat occasions. New history reads remain separate. |
| Current app, current backend | Full path, retries, concurrent edits and authorization work together. | Two taps or a lost response create one occasion. Undo removes only its event. |
| Older native runtime | Existing functions continue to work. Native features require matching binaries and capabilities. | TaskManager and associated domains require a suitable build. A visual theme alone adds no native module. |

Inspect [the compatibility tests](../../packages/api/test/oldBackend.live.test.ts), [backend CI](../../.github/workflows/backend.yml), [app gate](../../app/src/features/app-gate) and [Arjun’s ledger](../../DEVELOPMENT-ARJUN.md) ``14–16. Record any new legacy behavior with its explicit retirement condition. Do not assume an installed app reads the current gate. Test a pinned previous-schema database separately from a fully migrated one. A mocked missing RPC is valuable but does not prove that an earlier schema actually works.

## Checks to select from

Run from the repo root using Node 22. Use an isolated checkout for `npm ci`. Choose checks for every touched area. Record exactly which commands ran, results and skipped coverage. The list below is a reference, not a claim that every command has been run on this documentation branch.

```sh
npm ci
(cd app && ../node_modules/.bin/expo customize tsconfig.json)
npm run gen:components -w app
node app/scripts/gen-privacy-text.mjs --check
npm run typecheck
npm test -w app -- --runInBand --watchman=false
npm test -w packages/api
npm test -w founders-dashboard
npm run build:preview -w founders-dashboard
npm test -w packages/ranking
npm run bundle:smoke -w packages/ranking
npm run vectors -w packages/ranking -- --check
npm run catalog:validate
git diff --check
git status --short
```

For design-system changes, build from `design/system` with that directory’s development dependencies as described in [the Gather guide](https://github.com/mbwiller/bevi/blob/ui/gather/app/GATHER.md). Inspect the regenerated component index and assets. Use [app CI](../../.github/workflows/app.yml) for web exports and bundle checks. Use [iOS CI](../../.github/workflows/ios.yml) and [the phone checklist](../ios-device-checklist.md) for native coverage.

For backend work, first verify the **disposable local** stack and follow [setup](../../ajit/SETUP.md). A reset erases that local database. Use a fresh isolated instance if the current one has data to keep. Never point these checks at a hosted project.

```sh
supabase start
supabase db reset && supabase test db
npm test -w packages/api
deno check supabase/functions/*/index.ts
deno test --allow-net --allow-env supabase/functions/
```

Confirm whether the live tests actually ran. Exercise relevant roles, blocked/restricted users, pagination and a real request through the local client. For a UI change walk the workflow on web and a compatible phone. Include a small screen, dark mode, large text, VoiceOver, cold start, background/resume and network interruption. Verify deep links and sign-out across accounts. A successful JavaScript export does not validate device permissions.

## Keep the handoff useful

**Before review** record the branch and head SHA, parent, owner, exact scope, screenshots with synthetic data, checks with counts and skips, migrations and flags, older-client behavior, release dependencies and stop conditions. If a step needs an owner, state what evidence would confirm completion. Preserve protected data and avoid publishing credentials or private issue text.

**After an approved rollout** check one successful real journey, one denial and one recovery path. Compare current counts, error cases, latency and stale caches to the baseline using existing permitted signals. If a safety property fails, withdraw the entry point and pause risky writes through an approved release path. Preserve recoverable data. Prefer additive corrections to deployed schema and keep supported readers. A UI revert cannot undo a migration or a notification already delivered.

**When a chapter goes stale** replace PR-only links with the landed source, update the snapshot and compatibility notes, record verified build and migration status separately, add the regression that would catch the latest incident and remove completed proposals. Update [the index](README.md) on this branch or include the documentation in an owner-reviewed docs change. Never treat a dated checklist as evidence of live state.

### Copyable feature brief

```text
Feature and source issue or design ID
User, problem and measurable outcome
Current main SHA, chosen branch and immediate parent
Existing behavior to preserve, including older clients
One complete change and explicit non-goals
Code paths, data ownership and visibility
New contract, migration, capability or native requirement if any
Empty, error, denial, stale, retry and happy paths
Regression tests and device checks with expected outcomes
Privacy and retention impact, approved measurements
Owner, rollout steps, verification, rollback and fallback retirement
Exact checks run, skipped checks and remaining uncertainty
```

[Feature playbook](README.md) · [Previous](06-accounts-and-operations.md)
