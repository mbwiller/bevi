# Tasks for Ajit

Written 2026-12-06 from the founders' board and the code on `main` at
`bed16cc` (contract `3.12.0`, `RANKING_VERSION` `1.8.0`). Each task below is
the complete brief: what to build, where, what is decided, and how "done" is
checked. Where the board left a question open, the decision is written here,
so there is nothing to ask. If the code on `main` has moved on and a brief no
longer fits, say so in the PR rather than guessing.

Work **top to bottom**. Tasks 1, 5 and 6 each bump a version number. Doing them
in order means each one takes the next number with no renumbering. Tasks 2, 3,
4 and 7 touch no version, so they can run alongside the others in separate
branches.

Every task follows `README.md` ("The rules for every task", "Before opening a
pull request", "What the pull request description must say").

| # | Task | Lanes | Version bump | Size |
|---|---|---|---|---|
| 1 | TICKET-35: Milk category | backend + app | contract → 3.13.0 | M |
| 2 | TICKET-20: friends ranking reachable from Profile | app | none | S |
| 3 | DELIVERABLE-48 (and TICKET-33): edit a post's caption | app | none | M |
| 4 | IDEA-38: tag several Bevs with one place | app | none | M |
| 5 | IDEA-50: friends' photos on the map pins | backend + app | contract → 3.14.0 | M |
| 6 | DELIVERABLE-46: go-to categories in recommendations | ranking + backend | `RANKING_VERSION` → 1.9.0 | L |
| 7 | TICKET-18: audit generated icons against their acceptance list | app | none | S–M |
| 8 | DELIVERABLE-22 (one bug): Map tab zooms out on a theme switch | app, needs a Mac with Xcode | none | S |

---

## 1. TICKET-35: Milk is a category of its own

**Branch** `fix/ticket-35-milk-category` · **PR title** `TICKET-35: Milk is a category of its own`

**Problem.** When creating a Bev, there is no category for milk (plain,
chocolate, oat, almond…). Today these land in Coffee, Other or Boba.

**Decided.**
- A new **root** category: id `milk`, name `Milk` (app label `Milk`),
  non-alcoholic, emoji `🥛`.
- Its three **leaves**:
  - `plain_milk`, "Plain milk", sort order 1
  - `flavored_milk`, "Chocolate & flavoured milk", sort order 2
  - `plant_milk`, "Oat, almond & soy milk", sort order 3
  (`flavoured` with a *u* matches the existing leaf "Taro & flavoured milk tea".)
- **Position.** The app's list (`app/src/lib/categories.ts`) places Milk right
  after Smoothie and before Beer. In the database, give it `sort_order 18`; the
  existing roots keep their numbers. Do not renumber anything.
- **Icon.** Milk uses Lucide `milk`. Boba uses `milk` today, so move Boba to
  Lucide `bubbles` (register it in `app/src/components/Icon.tsx` and the design
  system icon list). Call this out under "Heads-up" for Matt.
- **Placeholder art** (`app/src/components/BevArt.tsx`): Milk uses the
  existing `carton` shape.
- **Do not move existing Bevs.** Yakult and Calpico stay on `other` →
  `cultured_milk_drink`; coffee and boba drinks containing milk stay where they
  are. **Do not add catalog Bevs** in this PR.
- **Barcode scan**: Open Food Facts products tagged as milk map to `milk`. In
  `packages/api/src/nutrition.ts` add `['milk', [...]]` to the category tag
  table, placed **after** coffee, tea, boba and smoothie so a milk coffee still
  maps to Coffee. Use the Open Food Facts tags `en:milks`, `en:flavoured-milks`
  and `en:plant-based-milk-alternatives` (check them against
  world.openfoodfacts.org/categories before relying on them, and drop any that
  do not exist).

**How.** Copy the shape of PR #335 (commit `aed3a81`, TICKET-23, which added
the Hard seltzer and Cider roots). Run `git show aed3a81 --stat` and read each
file it touched. Your PR touches the same places:

1. `shared/src/enums.ts`: add `'milk'` to `CategoryId` (before `'other'`).
   `shared/src/index.ts`: `CONTRACT_VERSION = '3.13.0'`, plus a comment line in
   the version log in the same style as 3.11.0's (additive; older binaries are
   served an id they do not know, and the app's fallbacks handle it. Confirm
   that sentence is true by reading `categoryIcon`, `bevArtForCategory` and the
   callers of `categoryById` as the 3.11.0 note did).
2. A new migration (`supabase migration new milk_category`): insert the root
   and three leaves with `on conflict (id) do nothing`. No Bev moves, so none
   of the guard choreography in `20261130000200_hard_seltzer_cider_roots.sql`
   is needed. If that migration refreshed any stats table after adding roots,
   do the same.
3. `data/catalog/categories.json`: the same four rows. Run
   `npm run catalog:validate`. If the categories feed the generated catalog
   seed migration (`npm run catalog:migration`), regenerate it the way #335
   did, as a new migration, never by editing `20261130000300_catalog_seed.sql`.
4. `scripts/catalog/catalog.ts`, `scripts/graph/sync-core.test.ts`, and any
   other place #335 updated a list or count of categories.
5. App: `app/src/lib/categories.ts`, `Icon.tsx`, `BevArt.tsx`, and the tests
   #335 touched (`CreateBevWizard`, picks and starter selection,
   `TasteProfileTab`, `categories.test.ts`, the FakeApi test).
6. Design system: `design/system/src/core.jsx`, `design/system/src/index.d.ts`,
   the icon list, then `npm run build` in `design/system` and commit the
   regenerated `design/system/project/` files.
7. pgTAP: extend `supabase/tests/15_category_hierarchy.test.sql` (Milk is a
   root with three leaves, non-alcoholic) and fix the counts in
   `01_catalog_and_privacy.test.sql`.

**Done when.**
- [ ] On a fresh `supabase db reset`, `categories` has `milk` (parent null,
      `is_alcoholic` false) and the three leaves under it.
- [ ] In the web app, Add → create a new Bev → Category lists **Milk** after
      Smoothie with the milk icon, and its leaves appear when chosen. Boba shows
      the bubbles icon.
- [ ] An under-21 account also sees Milk.
- [ ] A test in `packages/api/test/nutrition.test.ts` maps a product tagged
      `en:milks` to `milk`, and one tagged both coffee and milk to `coffee`.
- [ ] `npm run typecheck`, `npm test`, `supabase test db` all pass.
- [ ] Heads-up in the PR: "after merge, push the migration to production;
      contract 3.13.0; Boba's icon changed".

---

## 2. TICKET-20: your ranking among friends, reachable from Profile

**Branch** `fix/ticket-20-friends-ranking-entry` · **PR title** `TICKET-20: Profile shows where you rank among friends`

**Problem.** A tester looked on Profile for "how do I rank against my
friends" and found nothing. The feature exists: People (opened from the Feed
header) has a points ranking with a **Friends | Everyone** switch
(`app/src/features/people/FindPeopleScreen.tsx`,
`app/src/features/leaderboard/PeopleBoard.tsx`, `pointsScope.ts`,
`leaderboard.friends` since contract 2.12.0). It just cannot be found from
Profile.

**Decided.**
- On **your own** Profile (`app/src/app/(tabs)/profile/index.tsx` and its
  parts in `app/src/features/profile/`), add one tappable row beneath the
  header stats: label **"Friends ranking"**, value **"#N of M"**, where N is
  your position in `leaderboard.friends` and M is the number of rows (you plus
  the people you follow).
- Compute N and M from the first page of `useLeaderboardFriends()`. If you are
  not in the first page (more than 50 friends), show just **"See ranking"**
  with no number. While loading show the row with no value. If you follow no
  one, show **"Follow people to compare"** and tap through anyway.
- Tapping it sets the People scope to Friends (`usePointsScope.getState().setScope('friends')`)
  and navigates to `/people`.
- Not on other people's profiles.
- Use existing components and tokens (look at how settings rows or
  `ProfileParts.tsx` draw a label/value row). `accessibilityLabel` like
  "Friends ranking, number 3 of 7". 44-point target.
- No backend or contract change.

**Done when.**
- [ ] Signed in as `review_guest` (local, after `npm run demo:seed`), Profile
      shows "Friends ranking #N of M", and the numbers match People → Friends.
- [ ] Tapping it opens People with Friends selected, even if Everyone was
      selected before.
- [ ] Jest tests cover: the number shown, the "Follow people to compare"
      state, the navigation and scope switch, and that another user's profile
      has no such row.
- [ ] `npm run gen:components -w app` if you added a component; `npm test -w app`
      and `npm run typecheck -w app` pass.

---

## 3. DELIVERABLE-48 (from TICKET-33): edit a post's caption after posting

**Branch** `feat/deliverable-48-edit-caption` · **PR title** `DELIVERABLE-48: edit your post's caption after posting`

**Problem.** If you forget to write a caption when posting a Bev, you cannot
add one from the post.

**What exists.** A post's caption is the ranking's **note**. `get_feed` reads
`rankings.note` live (it is not copied onto the post), so changing the note
changes every post about that Bev. `BeviApi.rankings.updateNote(bevId, note)`
already exists (max 140 characters) and is used by the Bev'd list's actions
sheet (`app/src/features/lists/RankingActionsSheet.tsx`, hook
`useUpdateNote` in `app/src/api/hooks/rankings.ts`). Only the author can call
it: it updates the caller's own ranking.

**Decided.**
- **Captions only in this task.** Adding or removing photos on a posted Bev is
  out of scope: posts have no photos of their own in the data model yet, and
  that half needs a founders' decision.
- **No "edited" label.**
- On **your own** posts, in all three places they show (Feed, your Profile's
  activity, the post page `app/src/app/post/[id].tsx`), the post's existing
  More menu (`onMore` in `app/src/features/feed/FeedPostItem.tsx`; on your own
  post it offers Delete post today) gains **"Edit caption"** (or **"Add caption"** when the
  note is empty). It opens a sheet with a text field pre-filled with the
  current note, a 140-character limit with a counter, Save and Cancel. Reuse
  the note editor from `RankingActionsSheet.tsx`: extract it into a shared
  component instead of copying it.
- Saving an empty caption clears it.
- After saving, the new caption shows in Feed, Profile and the post page with
  no reload: make `useUpdateNote`'s `onSuccess` invalidate the feed, the
  profile activity and the post queries (read `app/src/api/keys.ts`), or update
  them in place.
- Not shown on other people's posts.
- No backend or contract change. If you find `updateNote` does **not** let an
  author clear a note or refuses something this needs, stop and describe it in
  the PR instead of changing SQL.

**Done when.**
- [ ] Your own post shows Edit caption / Add caption in Feed, Profile and the
      post page; other people's posts do not.
- [ ] Editing a caption updates it in all three places immediately, and it is
      still there after reloading the app.
- [ ] Score, bucket, likes and comments are unchanged by an edit (jest test).
- [ ] Jest tests: own vs other's post, add, change, clear, the 140 limit, an
      error from the API leaves the old caption and shows the error.
- [ ] `npm test -w app`, `npm run typecheck -w app` pass.

---

## 4. IDEA-38: tag several Bevs with one place from the Map tab

**Branch** `feat/deliverable-38-batch-place` · **PR title** `IDEA-38: tag several Bevs with one place at once`

**Problem.** The Map tab's **Add them** sheet (`app/src/features/places/PlaceBevsSheet.tsx`,
opened from `BevdMapScreen.tsx`) walks your Bevs that have no place one at a
time. When many were had at the same spot, that is slow.

**Decided.**
- The Add them sheet gains a second mode, **"Tag several"**, reached from a
  button at the top of the sheet. Flow: pick a place once with the existing
  `PlacePicker` → a checklist of your Bevs that have no place (the same query
  the sheet already uses, newest first) → tick any number → **Save**.
- Saving calls the existing `rankings.setVenue(bevId, venueId)` for each ticked
  Bev, at most 4 requests at a time. **No new API, no backend change.**
- Afterwards, a toast or banner: "Tagged N Bevs at <place>" with **Undo**,
  visible for 6 seconds. Undo calls `setVenue(bevId, null)` for exactly those
  Bevs.
- If some calls fail: keep the successes, show "Tagged N of M. Couldn't tag the
  rest", and leave the failed ones ticked so Save retries them.
- After saving or undoing, invalidate the map pins and the "no place yet"
  queries so the map updates without leaving the tab.
- Bevs that already have a place never appear in the list.
- Copy strings go in `app/src/features/places/copy.ts`.

**Done when.**
- [ ] Choose a place, tick 3 Bevs, Save: all 3 show that place, a pin appears
      at once.
- [ ] Undo right after saving removes the place from exactly those 3.
- [ ] A Bev that already has a place is not listed.
- [ ] Jest tests cover: save, partial failure, undo, the list excluding
      placed Bevs, at most 4 requests in flight.
- [ ] `npm test -w app`, `npm run typecheck -w app` pass.

---

## 5. IDEA-50: friends' profile photos on the map

**Branch** `feat/deliverable-50-map-avatars` · **PR title** `IDEA-50: friends' photos on their map pins` · **Do after task 1** (contract 3.14.0)

**Problem.** In the Map tab's Friends view, a pin shows the kind of place
(cafe, shop, bar) but not who was there.

**Decided.**
- The contract: `BevdPin` (in `shared/src/types.ts`) gains
  `people: PinPerson[]`, where
  `PinPerson = { id: string; handle: string; avatarUrl: string | null }`: up to
  **3** people **other than the caller** who had a Bev there within the
  requested scope, most recent first. It is empty when only the caller has been
  there. Additive: bump `CONTRACT_VERSION` to `3.14.0` with a version-log line.
- Backend: a new migration that redefines `public.bevd_map(p_scope text)` (last
  defined in `20261119193100_bev_locations.sql`; check later migrations for a
  newer definition first) adding a **`people jsonb` column at the end** of its
  `returns table (...)`. Adding a column at the end is the compatible kind of
  change (`supabase/CLAUDE.md`). Apply exactly the same visibility filters the
  function already applies (blocks, under-21 and alcoholic Bevs), so nobody
  appears on a pin who could not be seen on the post. Because the return type
  changes, Postgres needs `drop function` + `create function` in the same
  migration. Re-grant execute exactly as the original does.
- `packages/api/src/places.ts`: map the new column (absent → `[]`, so an older
  database still works). The FakeApi and a `packages/conformance` case: `people`
  excludes the caller, holds at most 3, newest first, and excludes a blocked
  user.
- pgTAP in `supabase/tests/43_bev_locations.test.sql`: the same four rules.
- App: in the **Friends** scope only, a pin with at least one person shows the
  most recent person's avatar in a circle (initial on a coloured disc when
  `avatarUrl` is null, the way avatars are drawn elsewhere in the app) instead
  of the place-type icon, and keeps the existing count badge. In the You and
  All scopes, pins are unchanged. Both map implementations change:
  `app/src/features/places/BevdCanvas.tsx` (iPhone, react-native-maps) and
  `BevdCanvas.web.tsx`, plus the list view (`BevdPlaceList.tsx`), which shows up
  to 3 small avatars on each row in Friends scope. Pin content helpers live in
  `app/src/features/map/pinContent.ts`.

**Done when.**
- [ ] `supabase test db` passes with the new cases; `bevd_map` still returns
      every old column unchanged.
- [ ] Conformance, `npm test -w packages/api`, `npm test -w app` pass.
- [ ] In the web app as `review_guest` (with places tagged by seeded friends;
      tag a few with the picker as those users if the seed has none), Map →
      Friends shows avatars on the list rows.
- [ ] Not verified on iPhone unless you have Xcode: say so in the PR.
- [ ] Heads-up: "contract 3.14.0; migration to push after merge".

---

## 6. DELIVERABLE-46: go-to categories steer a new person's recommendations

**Branch** `feat/deliverable-46-picks-prior` · **PR title** `DELIVERABLE-46: go-to category picks as a starting signal in recommendations`

**Problem.** Onboarding asks each new person for up to 3 go-to categories,
favourite first (`user_category_picks`, `profile.getCategoryPicks`, contract
3.9.0). Today they only choose the starter Bevs. Recommendations ignore them,
so a new person's first recommendations rest on a handful of rankings.

**Correction to the card.** The card mentions a `recommend` Edge Function.
There is none. Recommendations run **in the app**: `get_prediction_snapshot()`
(SQL) → `packages/api/src/snapshot.ts` (maps it to `@bevi/ranking`'s
`PredictionSnapshot`) → `recommend()` in `packages/ranking/src/recommend.ts`,
which computes `categoryAffinity` (`packages/ranking/src/stats.ts`) per category.

**Decided (the maths).** Today `affinity_c = Σz / (n_c + K_AFF)` with
`K_AFF = 2`. With picks, the pick acts as `K_AFF` pseudo-rankings at a prior
z-value:

```
affinity_c = (Σz + K_AFF · p_c) / (n_c + K_AFF)      when n_c < PICK_PRIOR_MAX_RANKINGS
affinity_c =  Σz / (n_c + K_AFF)                      otherwise, and for unpicked categories
```

- `p_c` by pick rank: **1st 0.5, 2nd 0.3, 3rd 0.15**: new constant
  `PICK_PRIOR_Z = [0.5, 0.3, 0.15] as const` in
  `packages/ranking/src/constants.ts`.
- `PICK_PRIOR_MAX_RANKINGS = 10`: once a person has 10 rankings in a picked
  category, the pick stops counting.
- A picked category with **no** rankings gets `affinity = p_c` (n = 0, Σz = 0),
  so `recommend()` must produce an affinity entry for picked categories even
  when the person has not ranked anything in them yet.
- A picked category the person rates poorly needs no special rule: negative z
  scores outweigh the prior as they accumulate.
- No picks → output identical to today. This is the most important invariant.

**Plumbing.**
1. A new migration redefining `get_prediction_snapshot()` (find its latest
   definition with `grep -l "function public.get_prediction_snapshot" supabase/migrations/*`)
   that adds a key `picks` to the viewer object: the viewer's
   `user_category_picks` as an ordered array of category ids (rank 1 first),
   `[]` when none. Adding a key to the returned JSON is additive. Everything
   else in the function stays byte-for-byte the same; diff the old and new
   bodies before committing.
2. `packages/api/src/snapshot.ts`: read `viewer.picks` (absent → `[]`) into the
   snapshot.
3. `packages/ranking`: add `picks: readonly CategoryId[]` to the viewer part of
   `PredictionSnapshot` (optional in the type, treated as `[]`), apply the
   formula, export the two constants.
4. Bump `RANKING_VERSION` to `1.9.0`. Add vector cases (with and without picks)
   to the fixtures, then `npm run vectors -w packages/ranking` and
   `npm run vectors:pgtap`, and commit what they generate. If no SQL twin
   computes category affinity, say so in the PR.
5. Document the two constants and the formula in `DEVELOPMENT-MATT.md` §8.8
   (category affinity), one short paragraph.
6. No `CONTRACT_VERSION` change unless you had to touch `shared/src`. If you
   did, bump it to the next free minor and say why.

**Done when.**
- [ ] Unit tests in `packages/ranking`: same user with and without picks, the
      gap shrinking as rankings in that category are added, gone at 10; a
      picked category with zero rankings gets `p_c`; the no-picks case equals
      the old output exactly.
- [ ] All existing vectors pass unchanged; new vectors cover picks.
- [ ] `npm test -w packages/api` has a snapshot test with and without `picks`.
- [ ] pgTAP covers the new `picks` key (owner sees their picks in order, `[]`
      for none).
- [ ] `npm run typecheck`, `npm test`, `supabase test db` pass.
- [ ] Manual: two fresh local accounts, one picking Coffee first and one Energy
      first, each ranking the starter Bevs; Lists → Recommended shows more of
      the picked category for each. Describe what you saw in the PR.
- [ ] Heads-up: "RANKING_VERSION 1.9.0; migration to push after merge; Matt to
      confirm the two constants".

---

## 7. TICKET-18: check generated Bev icons against their acceptance list

**Branch** `fix/ticket-18-generated-icons-audit` · **PR title** `TICKET-18: generated icons, audit and gaps`

**Background.** Some Bevs (custom ones created with a photo) get an AI-generated
icon. The ticket asked the app to draw that icon everywhere a Bev appears.
Much of it has since shipped (PRs #232 and #238: "a generated icon is the Bev's
image, drawn like any other icon"; `packages/api/src/generatedIcons.ts`; the
Bev screen's `GeneratedIconPanel`). Nobody has checked the list end to end.

**The task.** For each item below, find the code and the test that prove it on
`main`, and fix only the items that turn out false.

1. A Bev with a completed generated icon draws it in Feed, search results,
   Lists, compare cards (the ranking flow), the Bev screen and the Profile
   collection.
2. It draws the generated icon even when the Bev also has a photo.
3. Icons are fetched in batches (one request per screen or page), never one
   request per row.
4. A Bev whose icon finishes generating while on screen updates without a
   manual refresh (or: document precisely when it updates).
5. The `pending`, `processing` and `failed` states each render deliberately
   (use `controls.setIconStatus` in the FakeApi to test).
6. The choice of a Bev's image is made in exactly one place (`bevImageProps`
   in `app/src/components/BevParts.tsx`).
7. Any waiting animation respects Reduce Motion.
8. Alcoholic Bevs stay hidden from under-21 accounts, icons included.

**Do not change the precedence rule itself** (which wins between photo,
generated icon and authored icon). If the code and `app/CLAUDE.md` disagree on
it, report the disagreement; the founders decide.

**Deliverable.** A PR containing:
- `ajit/reports/ticket-18.md`: a table with one row per item: **holds / fixed
  in this PR / does not hold (not fixed, why)**, with the file and test that
  show it.
- Tests for any item that holds but had no test.
- Fixes for items that do not hold, if each is small (under ~100 lines). A
  larger gap goes in the report only.

**Done when** the report has all 8 rows and `npm test -w app` passes.

---

## 8. DELIVERABLE-22: the Map tab zooms out when the theme switches (iPhone)

**Only if Ajit has a Mac with Xcode 27**; otherwise skip it.

**Branch** `fix/deliverable-22-map-theme-zoom` · **PR title** `DELIVERABLE-22: the map keeps its zoom when light/dark changes`

**Problem.** On iPhone, with the Map tab open, switching the phone between
light and dark mode makes the map jump back out to its starting zoom.

**Where.** `app/src/features/places/BevdCanvas.tsx`. The map gets
`initialRegion={region}` and `userInterfaceStyle={scheme}`. The likely cause is
the `MapView` remounting (a `key` that includes the scheme, or a parent that
remounts on theme change), which re-applies `initialRegion`. Confirm the cause
before changing anything.

**Decided.** The camera the person left (position and zoom) survives a theme
switch. Only a change in the set of pins (`pinsKey`) may move the camera, as
the code already intends.

**Done when.**
- [ ] In the simulator (`cd app && npx expo run:ios`), zoom into a pin, toggle
      appearance (Settings → Developer → Dark Appearance, or
      `xcrun simctl ui booted appearance dark`): the zoom stays.
- [ ] A jest test proves the map is not remounted on a theme change.
- [ ] `npm test -w app` passes.

---

## Not for Ajit (left for Matt and Arjun)

These items need a product decision, a founder-only account, a physical
iPhone check, or are business work rather than code. **Do not start them**,
even if they look easy.

| Item | Why it is not ready |
|---|---|
| TICKET-28, IDEA-43 | How Bev of the day/week picks a winner is an open product decision. |
| TICKET-13 | How repeated ratings combine (and what a re-rank is called) is undecided. |
| TICKET-36, IDEA-20, IDEA-18 | Badges and a "gamified" profile need design. |
| DELIVERABLE-48, the photos half | Posts have no photos of their own yet; needs a data-model decision. |
| IDEA-39 | What a suggested place is based on is undecided. |
| IDEA-42, IDEA-47, IDEA-34 | Redesigns and new artwork; Matt leads. |
| IDEA-49 | The crash reporter: the founders agreed to talk before any build. |
| IDEA-45 | iOS widgets: not scoped. |
| DELIVERABLE-41, DELIVERABLE-13 | Nutrition tracking: open decisions; label reading awaits iPhone checks. |
| DELIVERABLE-4 | Icon pipeline: Arjun's work in flight. |
| DELIVERABLE-6 | Graph dashboard: not scoped. |
| DELIVERABLE-27, DELIVERABLE-40 | App Store launch and TestFlight groups: founders' Apple accounts and devices. |
| DELIVERABLE-22 (the rest) | Deploying the places function and the phone walk: production keys and devices. |
| TICKET-23, TICKET-34 | Fixed or in review; waiting on a check on an iPhone. |
| IDEA-25, IDEA-14 | Tooling for the private board. |
| Company cards (fundraising, legal, data strategy, pitch, monetisation) | Not engineering. |

When tasks 1–8 are done, tell Arjun. He will write the next batch here.
