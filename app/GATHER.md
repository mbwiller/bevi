# Gather in the Bevi app

**Branch**  `ui/gather` in [mbwiller/bevi](https://github.com/mbwiller/bevi/tree/ui/gather) · [Compare with main](https://github.com/mbwiller/bevi/compare/main...ui/gather) · [Try the visual reference](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html) · [Reference details](https://github.com/mbwiller/bevi/tree/prototype/gather/design/prototypes/gather/HANDOFF.md) · [Other designs](https://github.com/mbwiller/bevi/tree/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/HANDOFF.md)

This branch is for the real Expo app. It starts at [0b01fa3](https://github.com/mbwiller/bevi/commit/0b01fa373654b3ee2b70ca4b6ca5f14a656eee16) and carries the app and its design-system changes together. Neither prototype branch is a prerequisite. Leave the HTML gallery, its voting link, sample people, photos and demo scoring outside the app.

## Continue in a new agent session

> Work on Gather in mbwiller/bevi. Read ajit/README.md, AGENTS.md, app/CLAUDE.md, app/GATHER.md and the current diff against origin/main. Work from ui/gather on a fresh review branch. Preserve the existing data contract and ranking flow, all visibility rules and Classic Bevi. Review the visible result against the standalone Gather prototype. Regenerate the component index and run typecheck and app tests in band. Report what ran and what still needs device testing. Keep main and hosted services untouched. Do not release or merge.

## Check out the implementation

Use a clean Bevi clone. Choose a new sibling directory and local branch name. An explicit fetch works even if this clone usually tracks only main.

```sh
git fetch origin refs/heads/main:refs/remotes/origin/main
git fetch origin refs/heads/ui/gather:refs/remotes/origin/ui/gather
git worktree add -b review/gather ../bevi-gather-app origin/ui/gather
cd ../bevi-gather-app
git diff --stat origin/main...HEAD
npm ci
```

Use the repo's Node 22 setup. If the clone uses sparse checkout, include the app, design, packages, shared and the other workspaces. Follow [local setup](../ajit/SETUP.md) for the local Supabase stack and [example variables](.env.example) for the ignored `app/.env.local`. A worktree has its own ignored files. Never commit environment values. The app needs a configured backend for interactive use. Jest uses the repo's isolated test double automatically.

```sh
npm start -w app -- --web
```

For an existing iOS development build use the normal Expo dev server. This branch does not require a new native module. There is no production toggle, schema migration, API addition, or special data seed to install.

## Appearance and fallback

- Open **Settings → Appearance**. Automatic uses Chai in light mode and Midnight in dark mode. Pick Chai, Matcha, Blueberry, Hibiscus, Ube or Midnight to stay on one palette. **Classic Bevi** restores the previous layout and default light/dark colors on this device.
- `src/theme/Appearance.tsx` owns the preference. Only the choice ID is stored in AsyncStorage under `bevi.appearance.v1`. An unknown preference falls back to the default. Late reads cannot undo a tap. The app remains usable if storage fails.
- `src/app/_layout.tsx` mounts the provider around the existing app without changing the session guard, routes or status bar rules. `src/theme/index.ts` maps the palette to standard app tokens. Outside that provider, isolated components still render their Classic baseline.
- Edit [the palette source](../design/system/src/gather.json), rebuild `design/system` and mirror `project/gather.json` to `app/src/theme/gather.json`. The Gather tests check parity and label contrast. Existing base tokens and score math are unchanged.

## Review and adoption

Keep `ui/gather` intact as a reference. To evaluate the entire change, branch from current main and use `git diff origin/main...origin/ui/gather` to review just the feature. Check for new changes in root layout, tab chrome, profile, feed and lists. Prefer an ordinary PR from the tested feature branch after owner review. For a new integration branch, bring across the feature commits in chronological order, beginning with the design-system commit. Do not bring in `prototype/gather` or `prototype/bevi-ui-explorations`.

To try the existing app without losing work, select Classic Bevi. To change the default for new devices, adjust `DEFAULT_APPEARANCE` in the provider and update the default-choice tests. A stored user choice still wins. For a complete rollback after a future release, revert the integration commit through review. The only new persisted state is the device appearance ID. There is no data rollback.
