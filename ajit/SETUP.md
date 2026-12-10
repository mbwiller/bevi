# Setup

Everything Ajit needs to build, run and test Bevi on his own machine. Do it
once, top to bottom. At the end there is a check that proves it worked.

**The short version:** all development happens against a **local** copy of the
database running in Docker. It needs no production credentials. No secret has
to be shared with Ajit to do any task in `TICKETS.md`.

## 1. Accounts and access

| What | Needed? | Status / how |
|---|---|---|
| GitHub: write access to `mbwiller/bevi` | **Yes** | Matt is adding Ajit as a collaborator. Accept the email invite. |
| `gh` CLI signed in as Ajit's own GitHub account | **Yes** | `gh auth login`. Open PRs from Ajit's account, never from a bot account. |
| TestFlight (to see the iPhone app) | Optional | Send Arjun the email of your Apple ID; he invites you as a tester. Useful for seeing the real app, not needed for any task. |
| Supabase dashboard, Vercel, Expo/EAS, App Store Connect, Google Cloud, Neo4j, the founders' board, Slack | **No** | Founders only. Nothing in `TICKETS.md` needs them. If a task seems to, stop and ask Arjun. |

## 2. Tools

| Tool | Version | Install (macOS) | Used for |
|---|---|---|---|
| Node.js + npm | **22.x** (`engines: >=22`) | `brew install node@22` or `nvm install 22` | everything |
| Docker Desktop | current | docker.com | the local Supabase stack |
| Supabase CLI | latest | `brew install supabase/tap/supabase` | migrations, local DB, pgTAP |
| Deno | 2.x | `brew install deno` | type-checking and testing Edge Functions |
| Git + `gh` | current | `brew install git gh` | PRs |
| Xcode 27 + CocoaPods | Optional | App Store | only to run the iPhone build in the simulator. Most tasks are tested in jest and in the web build. |

Linux works for everything except the iPhone simulator. On Windows use WSL2.

## 3. Get the code

```bash
git clone https://github.com/mbwiller/bevi.git
cd bevi
npm ci                         # one lockfile at the root; never run npm install inside a workspace folder
```

## 4. Start the local database

Docker Desktop must be running.

```bash
supabase start                 # first run downloads images, takes a few minutes
supabase db reset              # replays every migration in supabase/migrations/ and runs supabase/seed.sql
supabase test db               # pgTAP: must end in PASS
```

`supabase start` prints the local URLs and keys. Print them again at any time
with:

```bash
supabase status -o env
```

Local addresses (from `supabase/config.toml`):

| Service | Address |
|---|---|
| API (what the app and scripts call) | `http://127.0.0.1:54321` |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Studio (database browser) | `http://127.0.0.1:54323` |

The local keys are the CLI's well-known development keys. They only open the
database on your own machine, but they still never go into a committed file.

## 5. Environment variables

There are two gitignored files. Each has a committed `.example` next to it
that explains every variable. Copy the example, then fill in only what the
table below marks **local**.

```bash
cp app/.env.example app/.env.local
cp supabase/.env.example supabase/.env
```

### `app/.env.local` (read by the Expo app)

| Variable | Value for Ajit | Notes |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | **local**: `http://127.0.0.1:54321` | |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **local**: the publishable key from `supabase status -o env` (`PUBLISHABLE_KEY`, or `ANON_KEY` on older CLIs) | Never the service-role key: everything `EXPO_PUBLIC_` ships to the browser. |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | leave empty | Without it the web Map tab says "Map unavailable right now" and everything else works. The founders hold the key. |
| `EXPO_PUBLIC_GOOGLE_MAP_ID` | leave empty | Same. |
| `EXPO_PUBLIC_BUILD_SHA` | leave empty | Set by Vercel on deploys only. |

### `supabase/.env` (read by scripts and local Edge Functions)

| Variable | Value for Ajit | Notes |
|---|---|---|
| `SUPABASE_URL` | **local**: `http://127.0.0.1:54321` | |
| `SUPABASE_SERVICE_ROLE_KEY` | **local**: `SERVICE_ROLE_KEY` from `supabase status -o env` | Needed by `npm run demo:seed`. The local one only. |
| `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, `NEO4J_DATABASE` | leave empty | The graph database. Not needed for any task. |
| `EMBED_WEBHOOK_SECRET`, `EMBED_FUNCTION_URL` | leave empty | Embeddings. Not needed. |
| `BEVI_PSEUDONYM_SALT` | leave empty | Graph sync, runs in CI only. |
| `ICON_WEBHOOK_SECRET`, `ICON_GENERATION_ENABLED`, `CF_ACCOUNT_ID`, `CF_API_TOKEN` | leave empty / `false` | The icon generator. Not needed. |

**Production values are never shared.** If a task ever seems to need a real key,
the task is being done wrong: stop and ask Arjun.

## 6. Give the local database some people and posts

```bash
npm run demo:seed
```

It creates a small, realistic world (accounts that follow each other, rank
Bevs, like and comment) through the same RPCs the app uses. Every seeded
account's local password is `local-review-seed-pw`. Accounts: `review_guest`
(the main one), `nadia_okafor`, `theo_brandt`, `maren_ruiz`, `desmond_lau`,
`ivy_castellanos`. All are 21+, so alcoholic categories are visible.

To test as someone under 21, sign up a new account in the app with a recent
birth date. Sign-up is open (no invite code since contract 3.12.0).

`supabase db reset` wipes the seeded world; run `npm run demo:seed` again
after each reset.

## 7. Run the app

```bash
npm start -w app -- --web      # opens http://localhost:8081
```

Sign in as `review_guest` / `local-review-seed-pw`. You should see the feed
with posts from the seeded friends.

iPhone simulator (Mac with Xcode only): `cd app && npx expo run:ios`. It reads
the same `app/.env.local`.

## 8. The checks

Run them from the repository root. CI runs the same ones on every PR
(`.github/workflows/app.yml`, `backend.yml`, `ranking.yml`).

```bash
npm run typecheck                          # every workspace and scripts/
npm test                                   # every workspace's unit tests
npm test -w app                            # the app (jest-expo, against the in-memory FakeApi)
npm test -w packages/api                   # the API client (vitest; *.live tests run only while supabase is started)
npm test -w packages/ranking               # ranking maths
supabase db reset && supabase test db      # migrations replay + pgTAP
deno check supabase/functions/*/index.ts   # only if you touched supabase/functions/
deno test --allow-net --allow-env supabase/functions/
```

For a change in `app/`, also make sure the web build still exports:

```bash
cd app && npx expo export --platform web && node scripts/check-bundle.mjs
```

Known local quirk: `graph-query`'s Deno tests can fail on a clean machine
(something answers 503 on `:54321`) and pass in CI. Say so in the PR if you see
it; do not change those tests.

## 9. Proof that setup worked

All of these should be true before starting `TICKETS.md`:

- [ ] `supabase test db` ends in `PASS`.
- [ ] `npm run typecheck` exits 0.
- [ ] `npm test -w app` and `npm test -w packages/api` pass.
- [ ] `npm run demo:seed` prints its accounts.
- [ ] The web app at `http://localhost:8081` signs in as `review_guest` and shows a feed.

If any fails on a fresh clone of `main`, that is a bug in the setup, not in
your machine: tell Arjun with the failing command and its output.

## 10. Day-to-day

```bash
git switch main && git pull
git switch -c fix/ticket-35-milk-category
# ...work...
supabase migration new milk_category       # only when a task adds a migration
supabase db reset && supabase test db
git push -u origin fix/ticket-35-milk-category
gh pr create --title "TICKET-35: Milk is a category of its own" --body-file <file>
```

`supabase db reset` and `supabase test db` are destructive only to your local
Docker database. Run them as often as you like.
