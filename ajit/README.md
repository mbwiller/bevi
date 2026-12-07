# ajit/ — start here

This folder onboards **Ajit**, a new developer on Bevi, and the coding agent he
works with. If you are that agent, read this file first and follow it. It was
written on 2026-12-06 by Arjun (a founder) for exactly this purpose.

## Who is who

| Person | Role | Owns |
|---|---|---|
| Arjun Cheema (GitHub `acheema5`) | Founder | Backend lane: `supabase/`, `packages/api/`, `shared/`, `data/catalog/` |
| Matt Willer (GitHub `mbwiller`, owns the repo) | Founder | App lane: `app/`, `packages/ranking/`, `design/` |
| Ajit | Developer | Works across both lanes, one task per pull request, every PR reviewed by the owner of the lane it touches |

## Read in this order

1. **This file.**
2. [`SETUP.md`](SETUP.md): accounts, tools, environment variables and the local
   database. Finish it once before the first task.
3. [`ARCHITECTURE.md`](ARCHITECTURE.md): what Bevi is and how the pieces fit.
4. The repository's own rules: [`../AGENTS.md`](../AGENTS.md), then the lane
   file for the code a task touches: [`../app/CLAUDE.md`](../app/CLAUDE.md) or
   [`../supabase/CLAUDE.md`](../supabase/CLAUDE.md). They are named `CLAUDE.md`
   but they apply to every agent. Where a lane file and this folder disagree,
   the lane file wins.
5. [`TICKETS.md`](TICKETS.md): the work, in order, with what "done" means for
   each item.

## How this folder changes the usual workflow

`AGENTS.md` assumes the agent can reach the founders' board (a private tool,
the `bevi-board` MCP server) and tells it to stop if it cannot. **Ajit's agent
does not have the board.** For Ajit, `TICKETS.md` stands in for it:

- Each entry in `TICKETS.md` is the full brief for that ticket or card. Do not
  look for the board, do not ask for access to it, and do not stop because it
  is missing.
- Never call `start_card`, `submit_for_review` or any board tool. Arjun moves
  items on the board after reviewing the pull request.
- Everything else in `AGENTS.md` still holds: reproduce first, smallest correct
  fix, regression test, run the checks, report honestly, never commit a secret,
  never edit a merged migration.

## The rules for every task

1. **One task, one branch, one pull request.** Branch from fresh `main`.
   Names: `fix/ticket-<n>-<short-name>` for a TICKET, `feat/deliverable-<n>-<short-name>`
   for a DELIVERABLE or IDEA card. The PR title starts with the number, as in
   `TICKET-35: Milk is a category of its own`.
2. **Do the tasks in the order of `TICKETS.md`** unless a task says it can run
   in parallel. Several of them bump the same version number; doing them one
   after another avoids renumbering.
3. **Never push to `main`, never merge your own PR, never force-push.** To
   update a branch that has fallen behind, merge `main` into it and push
   normally.
4. **Work against the local database only.** You have no production access and
   need none. Never run `supabase link`, `supabase db push`,
   `supabase functions deploy` or any script with `--hosted`. Arjun applies
   migrations to production after merging.
5. **Never commit a secret.** This repository is **public**. Real values live in
   gitignored files (`supabase/.env`, `app/.env.local`) and nowhere else.
6. **The board is private.** Refer to work by its number only. Do not paste
   text from this folder's task descriptions into code comments; write
   comments about the code.
7. **Stay in scope.** No drive-by refactors, no new dependency unless the task
   says so, no edits to files a task does not need.
8. **If you are blocked, stop and say exactly what is missing** in the PR (as a
   draft PR) or to Ajit. Do not invent a value, a key or an API you have not
   read in the code.

## Before opening a pull request

Run every check that covers what you changed (the list is in `SETUP.md`,
"The checks"), then self-review against the reviewer checklists the founders'
own agents use:

- Backend (`supabase/`, `packages/api/`, `shared/`, `data/catalog/`):
  [`../.claude/agents/integrator.md`](../.claude/agents/integrator.md)
- App (`app/`, `packages/ranking/`, `design/`):
  [`../.claude/agents/integrator-app.md`](../.claude/agents/integrator-app.md)

Read the checklist for each lane you touched and fix what it would flag.

## What the pull request description must say

Use these headings, in this order:

- **Task**: the number (for example `TICKET-35`).
- **What changed and why**: the root cause for a bug, the design for a feature.
- **Files**: the files changed, grouped by lane.
- **Checks run**: each exact command and its result line (for example
  `npm test -w app: 236 suites, 2412 passed`). If a check failed, paste the
  failing line. If you could not run one (no Docker, no Xcode), say so.
- **Not verified**: anything you could not see working, such as behaviour on
  an iPhone.
- **Heads-up for reviewers**: a contract version bump, a new migration, a
  `RANKING_VERSION` bump, anything Arjun must do after merging (for example
  "push migration `2026…_milk_category.sql` to production").

Ask for review from Arjun (`acheema5`) when the PR touches a backend path, and
from Matt (`mbwiller`) when it touches an app path. A PR that touches both
needs both.

## When a task is finished

The PR being merged is not the end: a founder checks the change in the app and
closes the item on the board. Ajit's agent does not need to do anything after
the PR is opened, apart from answering review comments on the same branch.
