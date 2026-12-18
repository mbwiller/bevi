# Exact server scoring

The phone asks for one ranked page or a batch of up to 100 visible drink IDs. A successful response contains only those cards or estimates. The same pure module in `packages/api/src/predictionEngine.ts` decodes snapshots and calls the unchanged `@bevi/ranking` 1.11 engine on both paths. Order hints are personal to the authenticated viewer. Storage paths resolve on the client so local storage URLs remain usable. Serving a page creates a new request identity through the usual client path, including on a cache hit. Actual impressions still require visibility.

## Rollout and fallback

1. Apply `20261218000200_served_predictions.sql` to a disposable stack with the Gather prerequisites. The two new columns use constant defaults and need a brief metadata lock on the singleton. Run `supabase test db` and `npm test -w packages/api` against that isolated stack. Confirm `select server_predictions_enabled, prediction_generation from public.app_config` returns false and 0 initially.
2. From the repo root run `deno check supabase/functions/serve-predictions/index.ts` and `deno test supabase/functions/serve-predictions/`. The function uses the existing SUPABASE_URL and SUPABASE_ANON_KEY environment values and the incoming authorization header. JWT verification stays enabled. It never uses elevated credentials. Include the referenced monorepo sources during bundling.
3. Start the local function with `supabase functions serve serve-predictions`. Verify a signed-in read on a fresh account, an account with three or more rankings, a minor and an account switch. In that isolated database, run `update public.app_config set server_predictions_enabled = true`. Confirm traffic includes get_prediction_route and serve-predictions. Compare a cold read with a second read under the same local-day seed. Suppress an item, change a preparation, re-rank and try an age-restricted item. An already-ranked detail and a new account below threshold should never request the full snapshot.
4. Only after approval, the backend owner deploys the function from a complete checkout (`supabase functions deploy serve-predictions`) and verifies it separately before turning on the flag. Disable with `update public.app_config set server_predictions_enabled = false`. A stale enabled route receives HTTP 410 and returns to local scoring. A missing route, old function version or undeployed function uses the legacy implementation. Keep the original snapshot RPC and existing client floors.
5. Check p95 response bytes, cold SQL execution and CPU time, function memory, errors, and warm hits with synthetic accounts before expanding traffic. Never log a JWT, raw snapshot, cache key, or user feedback. An overload or rate limit cannot trigger a second expensive snapshot. Optional detail estimates disappear on failures and saved and social map evidence stays visible. The recommendations surface can retry.

## Cost and invalidation

Each warm isolate holds at most 64 finished responses of at most 192 KiB for 90 seconds. No shared CDN cache. Every hit checks the authenticated user, version, local day, age, picks, ranking and preparation inputs, hides, recent-view history, rollout switches, scope, and current visibility. A changed personal revision between loading and delivery rejects the result. Expired entries are removed on the next request. A worker shares concurrent raw reads for the same user and revision, then drops the raw data. The database limits cold builds per user.

Other users' popularity, graph or artwork changes can take up to one worker TTL to appear. To force a catalog refresh on the next request, increment `prediction_generation` after publishing a new catalog. Ordinary user edits require no operator action.

A local PostgreSQL fixture with 390 drinks and 25 rankings per synthetic account produced these compact JSON sizes. The second identical request reused its finished page. These are body bytes without headers or compression. The fixture had no media paths on its cards.

| Accounts | Snapshot in bytes | Page of 20 in bytes |
| ---: | ---: | ---: |
| 20 | 124,962 | 8,718 |
| 200 | 454,329 | 8,604 |
| 1,000 | 1,925,980 | 8,576 |
| 5,000 | 9,440,754 | 8,598 |

This bounds device transfer, not cold database work. Each uncached computation still uses the full authorized snapshot. A large map may use multiple batches. Measure cold builds before introducing persistence, a shared materialized input generation or approximate candidates. Keep the exact engine as the parity reference.
