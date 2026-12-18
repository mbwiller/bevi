# Personal recommendations, contract 3.29

The app can request stable ranking 1.11.0 ordering on an older snapshot.
Missing taste inputs produce no hints. Keep both version floors. Use
`AppConfig.tasteFeedbackEnabled === true` and the optional method before
showing the questions. A missing feedback RPC returns `unsupported` without
undoing the original ranking or hide.

## Private answers

`recs.setTasteFeedback` replaces one answer. Pass null to clear. A hide must
already exist. Undo and reset erase its reason. A ranking answer references
the current ranking id. Only a Disliked ranking takes a negative reason.
Only a customized Loved or Fine ranking with an existing post takes a repeat
answer. Re-ranking and removal retire that ranking's feedback. Neither a hide
nor an answer changes the score, creates a post or affects another person's
private inputs. The reasons are fixed choices with no free text.

A sweetness or price reason can reduce the priority of comparable drinks.
The catalog has no bitterness scale, so that answer applies only to the
specific drink, as do preparation and single-drink feedback. A targeted
dislike still counts as tried.

## Suggestions

Only the signed-in viewer's current ranking posts can supply preparations.
Quick logs, private usuals, older posts, locations, notes, photos, size,
toppings and extras do not vote on a suggestion. Two or more distinct,
consistent orders are required. A negative repeat answer rules out that
combination. Apply suggestions only on explicit request. Never overwrite
an edit or assert the venue offers an option. The resulting order has the
same audience as the post.

Perceived sweetness in a curated catalog profile is independent of a
custom order's percentage. Confidence remains an evidence measure.
The existing previous seven local days of actual impressions may affect
ordering. Serving a list or seeing a card today does not reshuffle it.
