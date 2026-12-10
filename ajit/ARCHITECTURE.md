# Bevi architecture, for a newcomer

What Bevi is, how the repository is laid out, and how a request travels from
a tap to the database and back. Read it once before the first task. The
deeper documents it points at are the authority on their subject.

## 1. The product in one minute

Bevi is a social app for ranking **drinks** ("Bevs"), modelled on how Beli
works for restaurants.

- **A Bev is one product**: Diet Coke and Coca-Cola are two Bevs; a can and a
  bottle of Coca-Cola are the same Bev. People can create a Bev that is not in
  the catalog (a cafe's horchata, a friend's home-made chai).
- **Ranking is comparative, never a typed number.** You put a drink in a
  bucket (`LOVED`, `FINE`, `DISLIKED`), then answer "better or worse than
  this one?" a few times. The app binary-searches its place in your list and
  derives a 0–10 score from the position. You rank a Bev once; a **re-rank**
  moves it.
- **Social**: posting a ranking writes a feed post. You follow people, like
  and comment, keep a Want to Try list, and see leaderboards (Bevs overall and
  per category; people overall and among friends).
- **Discovery**: Bevi predicts the score you would give a Bev you have not had
  ("We think you'd rate this 7.8") and builds a Recommended list.
- **Places**: a ranking can carry where you had the drink. The Map tab shows
  pins for your places and your friends'.
- **Nutrition**: a new Bev can get its Nutrition Facts from a barcode scan
  (Open Food Facts) or by reading the label photo on the phone.
- **Alcohol** is hidden from anyone under 21 (`canSeeAlcohol`), enforced in the
  database, not only in the UI.

The full product source of truth is [`../vision.md`](../vision.md).

## 2. Where it runs

| Piece | Where | Notes |
|---|---|---|
| iPhone app | TestFlight (App Store launch in progress) | Built with EAS from `app/`. Small JS changes reach installed builds as over-the-air updates. |
| Web app | Vercel, `bevi-gamma.vercel.app` | Same code as the iPhone app (React Native Web). Every merge to `main` deploys it; branches never deploy. |
| Backend | One hosted Supabase project, which **is production** | Postgres, Auth, Storage, Edge Functions. There is no shared dev or staging project: development uses the local stack in Docker (`SETUP.md`). |
| Graph DB | Neo4j AuraDB | Analysis and similarity only. **Never on a request path.** |
| CI | GitHub Actions (`.github/workflows/`) | `app.yml`, `backend.yml`, `ranking.yml` gate PRs; the rest are scheduled jobs (graph sync, keep-alives, venue and icon syncs). |

## 3. Repository map

An npm-workspaces monorepo on Node 22.

| Path | Lane | What it is |
|---|---|---|
| `app/` | Matt | The Expo SDK 57 app (Expo Router, TypeScript). Routes in `app/src/app/`, features in `app/src/features/<area>/`, shared components in `app/src/components/`, theme tokens in `app/src/theme/`. |
| `shared/` | both (contract) | `@bevi/shared`: the `BeviApi` interface (`src/api.ts`), domain types (`src/types.ts`), enums (`src/enums.ts`), errors, and `CONTRACT_VERSION` (`src/index.ts`). |
| `packages/api/` | Arjun | `@bevi/api`: the Supabase implementation of `BeviApi`, one file per area (`bevs.ts`, `rankings.ts`, `feed.ts`, `places.ts`…). **The only way the app reaches the backend.** |
| `packages/ranking/` | Matt | `@bevi/ranking`: pure maths with no I/O: placement, scores, stats, Bayesian leaderboard, predictions, recommendations, streaks. Versioned by `RANKING_VERSION`. |
| `packages/conformance/` | both | One set of contract assertions run against both the real API and the app's FakeApi, so the two cannot drift. |
| `supabase/` | Arjun | `migrations/` (append-only SQL), `tests/` (pgTAP), `functions/` (Deno Edge Functions), `seed.sql`, `config.toml`. |
| `data/catalog/` | Arjun | The seeded Bev catalog: `bevs.csv`, `categories.json`. |
| `design/` | Matt | The design system mirror (`design/system/`) and the beverage icon art (`design/beverage-icons/`). |
| `scripts/` | by subject | Maintenance scripts run with `node --experimental-strip-types`: catalog, graph, venues, icons, demo seed. |
| `docs/` | both | Deep dives on subsystems (list in section 9). |

**Lanes** mean ownership for review, not a wall: Ajit may change any lane, and
the owner of each lane he touches reviews the PR.

## 4. How a request flows

```
Screen (app/src/features/…)
  → TanStack Query hook (app/src/api/hooks/*.ts, cache keys in app/src/api/keys.ts)
    → BeviApi method (interface: shared/src/api.ts)
      → @bevi/api implementation (packages/api/src/*.ts, supabase-js)
        → Postgres RPC: a `security definer` SQL function in supabase/migrations/
          → tables, protected by Row Level Security
```

Rules this shape enforces:

- **The app never imports `@supabase/supabase-js`** and never defines its own
  `Bev`, `Ranking` or API type. Types come from `@bevi/shared` only.
- **Writes go through RPCs.** Content tables have no insert/update/delete
  policy for signed-in users; a `security definer` function validates and
  writes. Reads may be direct `select`s under RLS, but most go through RPCs too.
- **Errors** are `ApiError` with a code (`unauthorized`, `not_found`,
  `validation`, `conflict`, `rate_limited`, `age_restricted`…);
  `packages/api/src/errors.ts` maps Postgres errors to them.

### In tests

Under jest, `@/api/client` is an **in-memory FakeApi**
(`app/src/testing/fakeApi/`), so app tests never touch a database. Tests drive
it with `controls` and the fixture people `ME`, `FRIEND` and `MINOR`. When the
contract gains behaviour, three things change together: the real
implementation in `packages/api`, the FakeApi, and a case in
`packages/conformance` that both must pass.

## 5. The contract and versioning

`CONTRACT_VERSION` (in `shared/src/index.ts`, currently `3.12.0`) is the
version of the `BeviApi` interface and its types.

- **Minor bump** (`3.12.0` → `3.13.0`): anything additive, such as a new method,
  a new optional field, or a new enum value. Most tasks are this.
- **Major bump**: a breaking change. Not expected in any of Ajit's tasks; if one
  seems needed, stop and ask.
- The comment block above `CONTRACT_VERSION` records each version's change.
  Add a line for yours.
- **Installed iPhone builds cannot be updated by us**, so the database must
  keep answering old clients. Read "Compatibility with clients you cannot
  redeploy" in `supabase/CLAUDE.md` before changing any RPC. In short: add,
  never rename or drop; a changed return shape means a new `rpc_name_v2`.
- If two open PRs both bump the contract, whichever merges second renumbers to
  the next minor.

`RANKING_VERSION` (in `packages/ranking/src/constants.ts`) versions the maths.
Bump it when a formula or constant changes, then regenerate the golden test
vectors (`npm run vectors -w packages/ranking`, then `npm run vectors:pgtap`)
so the TypeScript and the SQL twins are checked against the same cases.

## 6. The database

- **Migrations** are `supabase/migrations/YYYYMMDDHHMMSS_<name>.sql`, created
  with `supabase migration new <name>`. Once merged they are frozen; fix a
  mistake with a new migration. New ones must sort after the newest file on
  `main`.
- **RLS** is on for every table in `public`; a pgTAP test fails if one is not.
  A migration that creates a table enables RLS and adds its policies in the
  same file.
- **pgTAP tests** live in `supabase/tests/NN_<area>.test.sql`. Add or extend one
  for any SQL change.
- **Key tables** (read the migrations for the exact columns): `profiles`,
  `categories` (roots are the `CategoryId` union in `shared/src/enums.ts`;
  leaves are finer categories under a root), `bevs`, `rankings` (one per user
  per Bev), `ranking_events` (`submit`, `rerank`, `backfill` log), `feed_events`
  (posts), `post_likes`, `post_comments`, `follows`, `want_to_try`, `venues` and the
  per-ranking place, `bev_nutrition`, `user_category_picks` (onboarding's go-to
  categories), `user_blocks`, `content_reports`, `app_config` (the version gate).
- **Storage buckets**: `bev-icons` (authored icon SVGs), `bev-generated-icons`,
  `bev-style-refs`, `bug-evidence`, plus photo uploads.
- **Edge Functions** (`supabase/functions/`): `bug-report` (the in-app reporter
  files tickets to the founders' board), `places` (Google Places fallback for
  the place picker), `generate-bev-icon` (icon generator, switched off),
  `embed` and `graph-query` (the Bev graph), `send-push` (push notifications,
  switched off).
- **Scheduled work**: `pg_cron` refreshes global stats; GitHub Actions run the
  graph sync, the edge and neighbour builds, venue imports and keep-alives.

## 7. The app

- **Tabs**: Feed, Lists, Add, Map, Profile. People (search people,
  leaderboards) and Notifications open from the Feed header.
- **Key flows**: Add → search the catalog or create a Bev
  (`features/create-bev/`, with photo, barcode and label reading) → rank it
  (`features/ranking/`, the placement flow) → a post appears in Feed. Lists has
  the user's Bev'd list, Want to Try, Top (Bev leaderboard) and Recommended.
- **Design system**: tokens only (`@/theme`), components named as in the design
  system (`design/system/project/`), dark mode through `useTheme()`. A design
  system change starts in `design/system/src/`, then `npm run build` in
  `design/system`. Never hand-edit `design/system/project/`.
- **A Bev's image** is decided in exactly one place: `bevImageProps` in
  `app/src/components/BevParts.tsx`.
- **Platform splits**: a file only one platform can run is split into
  `Thing.ts` (iPhone) and `Thing.web.ts` (web). Jest runs the iPhone file.
- **Accessibility** is a review requirement: an `accessibilityLabel` and a
  44-point target on everything tappable, never colour-only meaning, Reduce
  Motion respected by every animation.
- **Components are function declarations** (`function BevRow(…)`). The in-app
  bug reporter reads component names at runtime. After adding, renaming or
  moving a component run `npm run gen:components -w app`.

## 8. Recommendations and the graph

- Predictions and recommendations run **in the app**, not on a server: the
  `get_prediction_snapshot()` RPC returns one JSON snapshot (users' stats,
  categories, Bevs, rankings, graph edges), `packages/api/src/snapshot.ts` maps
  it to `@bevi/ranking`'s `PredictionSnapshot`, and `@bevi/ranking`'s
  `recommend()` / `predictScore()` compute on the device.
- Layer 1 is the person's own taste (category affinity, content similarity,
  the Bev's global score). Layer 2 is people with similar taste. The maths and
  its constants are specified in `DEVELOPMENT-MATT.md` §8.
- The Bev graph (similar Bevs, communities) is built offline into Postgres
  tables (`bev_edges`, neighbours) and Neo4j; the app only reads the Postgres
  side. See `docs/graph.md`.

## 9. Where to read more

| Subject | Document |
|---|---|
| Rules for agents, ticket workflow | `AGENTS.md` |
| App rules | `app/CLAUDE.md`, `DEVELOPMENT-MATT.md`, `DEVELOPMENT-MATT-IOS.md` |
| Backend rules | `supabase/CLAUDE.md`, `DEVELOPMENT-ARJUN.md` (§14 backward compatibility, §15 deprecation ledger), `DEVELOPMENT-ARJUN-IOS.md` |
| Product | `vision.md` |
| Bev graph | `docs/graph.md` |
| Barcode and label nutrition | `docs/barcode-nutrition.md` |
| Bug reporter and board | `docs/bug-workflow.md`, `docs/ticketing-system.md` |
| iPhone release and device checks | `docs/app-store-submission.md`, `docs/ios-device-checklist.md` |
| Ranking maths, typeset | `docs/bevi-ranking-math.pdf` |

Some planning documents (`TASKS.md`, `NEXT-*.md`, older sections of the
`DEVELOPMENT-*` files) describe plans from October and November 2026 and are
partly out of date. When a document and the code disagree, the code on `main`
is right.
