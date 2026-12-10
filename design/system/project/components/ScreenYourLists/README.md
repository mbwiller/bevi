# ScreenYourLists

Lists tab (ref 06): centred "LISTS" Header, ListScopeDropdown, SegmentedTabs "Bev'd · Want to Try · For you · Top", then that tab's BevRows. The preview shows Bev'd (left) and Top (right).

- **Bev'd:** the FilterPill row, the ProgressStrip ("All Bevs · 37 of 378 tried · 9%"), SortToggle, then your numbered BevRows sorted by score. Each row's foot carries its overflow menu (Bev it again, add a note, remove) where other lists have Rank it and Want to Try.
- **Search in Bev'd and Want to Try:** a filled SearchBar ("Search name, brand or flavor") with gutter padding. Text combines with the current category, reaction and sort and searches the whole list before pagination. Clear search keeps the filters. No results: "No Bevs match your search", "Try another name, brand or flavor", Clear search. Loading/error/retry keep the list's normal states.
- **Want to Try:** rows show the global score and a filled bookmark, with when or from whom you saved it in the meta line.
- **For you:** the list is Recommended for you; only the tab is shortened. Rows show predicted bubbles and a reason in the meta line. Describe the evidence without assuming a Loved ranking: "Based on your coffee tastes", "Based on similar Bevs", "People who rank like you", or "Based on Bevi ratings". With no positive evidence use "Something to try"; exploration uses "Something different". Confidence is a heuristic, not a probability.
- **Recommendation feedback:** Not interested below a suggestion hides it until Undo or Reset hidden suggestions. The header confirms the drink name with Undo. Failed writes leave the row intact and offer Retry. Hiding never records a tasting or Disliked ranking.
- **Top:** the Bevs leaderboard, scoped by the same category dropdown: numbered BevRows with the Bev's image (`showImage`) and the Bayesian score, and "Your score 7.6" (or "Not ranked yet") in the meta line, with no rating count. Only Bevs with enough rankings are on it.
- Rows are the compact BevRow, so about two more Bevs fit on a screen than before.
