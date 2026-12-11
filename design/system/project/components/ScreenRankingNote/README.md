# ScreenRankingNote

Ranking flow, step 3 (no reference): Undo and the close circle, then the score the moment placement finishes: a ScoreBubble 72 over "#4 of 31 in Loved". Then "Add a photo or note for this post. Both are optional.", the library/camera photo controls, the 140-character note, Save and Skip caption. The note does not take focus automatically when photo controls are present, so the keyboard cannot hide the option to add a photo. Existing catalog icons never hide the photo picker. A selected photo remains attached when skipping only the caption. Upload or save failures keep the draft for retry.

- First Bev in an empty bucket: the same bubble over "First one in Loved", with the same optional photo and caption controls.
- Motion: the bubble pours in and its number counts up from the bucket's lower edge (7.0 Loved, 4.0 Fine, 0.0 Didn't like) to the score, both over `pour` (450ms). Under Reduce Motion the final number shows at once, with no count-up.
- The score shown is the one that will be saved (`storedScore` from @bevi/ranking); the result step's ScoreBubble 56 confirms it.
