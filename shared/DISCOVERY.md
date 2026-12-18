# Gather discovery · 3.30

Review base is [integration/gather](https://github.com/mbwiller/bevi/tree/integration/gather) at `7c35bdd5`, including 3.29 and ranking 1.11. Nothing here requires switching the default layout. Keep the UI and backend rollout decisions separate. Both founders review this contract.

## Delivery plan

| Priority | What to verify before adoption |
| --- | --- |
| 2 · First session | Find an eligible drink by name without leaving onboarding. Keep starter rankings private, show a summary and up to five supported recommendations. A person following nobody can discover and save something immediately. |
| 3 · Prediction delivery | Reuse one ranking implementation on the server. Compare IDs, order, scores, confidence, reasons and preparation hints on the same snapshot. Separate compute cost from transfer size. Test low-history and already-ranked reads, disabled rollout, user switching and failed refresh. |
| 4 · Nearby discovery | Ask on a deliberate foreground action, round coordinates, use actual branch listings and the viewed person's own recommendations. Exclude known closures and unsupported claims. Show directions, saving, hours uncertainty, menu provenance and a path without location permission. |
| 5 · Catalog accuracy | An unknown retail code can be submitted against an existing drink for human verification. Check duplicate candidates, missing artwork, stale listings and malformed websites. A report never mutates public results immediately. |
| 6 · Engagement | Preserve first/third distinct milestones, including starters. Track successful voluntary submissions after an observed completion, three-day logging, successful repeat save latency and reactions to mature actual views. Show samples, missing coverage and internal-user exclusions. |

## Boundaries

- `discovery` is optional. Only display local menu actions when `localPicksEnabled === true`. Corrections require `catalogSuggestionsEnabled === true`. Missing reads degrade to empty arrays. An unsupported write must never be confirmed as saved.
- A candidate ID only requests matching against an existing menu. The caller cannot assert inventory, distance, popularity, an age, social evidence or someone else's identity. `friendLoves` always describes the same drink and branch. Never display an exact location as part of a report.
- A chain preset is a distinct source from a checked branch menu. Treat a date older than 90 days as needing another check. No verification, even a recent one, promises stock. An estimate is a preference prediction, never a venue rating.
- Use the existing opt-in action stream, recommendation outcomes and aggregate dashboard. No change to usage settings or client event allowlists. Existing reports must remain readable by clients that reject unknown metric IDs. Unknown, zero and no eligible sample are distinct.
- No changes to ranking math, native dependencies, contract minimums or installed client requirements. Roll out SQL and server support separately from UI, verify in a disposable environment and keep fallbacks through the old-client support window.

To transplant, use a base with 3.29 and the matching supporting PRs or explicitly port their dependencies first. Take one review diff at a time from its own parent, in order. Reconcile version numbers and migration timestamps with the destination, regenerate the app component index and run all compatibility checks there. Do not merge the combined Gather history into main. See [the Gather handoff](../app/GATHER.md).
