# Gather in Bevi

[Discovery and engagement review](../../app/GATHER-DISCOVERY.md) · [First session and nearby drinks](discovery.png) · [Catalog corrections](corrections.png). These follow-up screens are on `ui/gather-corrections`. The original Gather integration is documented below.

[Setup and handoff](../../app/GATHER.md) · [Review just the UI changes](https://github.com/mbwiller/bevi/compare/3c469b3c1951438e5f4542655cb7bbbf9419b2fd...integration/gather) · [Testing and limits](../../app/GATHER.md#verification-record) · [Adoption and rollback](../../app/GATHER.md#adoption-and-rollback)

**This is a preview of the real app on `integration/gather`.** Its default design brings the photo feed, personal shelves and rankings together. Switch to **Classic Bevi** in Settings → Appearance to compare using the same account. [View the theme picker](appearance.png).

[![A photo and its drink order in Feed, personal collections in Shelves, and personal rankings in You](preview.png)](preview.png)

**Try three actions** in a local test build. Log a saved order from Rank, tap the place on a friend’s post to get directions, and apply an order suggestion when ranking a new drink.

[![Quick log, a branch’s direction controls and a suggested order](actions.png)](actions.png)

These are actual Chrome captures of the web export using synthetic local data. The venue screenshot shows the fallback when Google map tiles are unavailable. Verify live maps, geofences and native camera behavior on a configured device before release. [Photo credits](https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/README.md#credits)

### Which version should we review?

- **Gather and the 16 linked feature PRs** are together on [integration/gather](https://github.com/mbwiller/bevi/tree/integration/gather) for evaluation (#409 through #424). Adopt the [UI patch](../../app/GATHER.md#adoption-and-rollback) separately after reviewing the dependencies.
- **Gather on the original app** remains on [ui/gather](https://github.com/mbwiller/bevi/tree/ui/gather). This is the smaller starting point if the team wants the UI before the pending features land.
- **The interactive HTML concept** [opens without setup](https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html). It has demonstration data and simplified interactions. See the captures above for the integrated app.
