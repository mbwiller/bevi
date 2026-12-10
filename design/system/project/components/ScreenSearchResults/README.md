# ScreenSearchResults

Add Bev while typing: the same Header, bar and "Snap it", with the results under them and a ghost **Cancel** beside the bar.

- Typing (debounced 250ms): one query searches both, grouped under "BEVS" (BevRows with `showImage` and the rating count) and "PEOPLE" (UserRows with Follow); an empty group is left out, and nothing in either shows one empty state. A query that starts with "@" searches people only.
- Each group ends in its own full-width ghost button: "Load more Bevs" or "Load more People". Loading disables that button with a spinner; a failed next page keeps the loaded rows and shows "Couldn't load more Bevs" / "Couldn't load more people", with "Retry Bevs" / "Retry People". A completed group has no button. These controls have at least 44pt targets and do not load the other group.
- New text resets results and scroll position. Pull to refresh restarts both groups. Repeated drinks or people across live pages appear only once.
- A result's known saved state controls its bookmark; while unknown, the bookmark is absent and opening/ranking still works. Popular uses the same behavior. A failed state read keeps the drinks and offers "Retry saved state". Tapping a ranked drink opens detail; an unranked drink opens ranking. If ranking state is still unknown, the destination checks it before choosing the flow.
- A sticky "Can't find it? Add a new Bev" closes the screen's bottom and turns `primary` when no Bev matches. It always sits above the keyboard.
- Cancel clears the bar and drops the keyboard, back to Recents and Popular on Bevi.
- There is no map behind the results: they are the screen's body.
