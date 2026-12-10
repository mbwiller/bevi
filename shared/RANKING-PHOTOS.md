# Ranking post photos — contract 3.26

`SubmitRankingInput.photoAssetIds` accepts up to three distinct personal
photos from the caller's `bev-photo` uploads. Both `submitRanking` and
`rerankBev` save these on their single resulting feed/tasting post, atomically
with the preference ranking and optional venue. Uploads themselves remain a
separate operation; a failed ranking submission can retry the uploaded ids.

The catalog icon, catalog photo, generation job/source and earlier tasting
posts are unchanged. The existing `FeedItem.tasting.photoUrls` carries the
post media. Omitted or empty input creates a post without personal photos.
Photo ownership, existence, count and distinctness are server-validated;
failures use the existing `validation` error. Starter rankings do not create
posts, so a nonempty photo list before onboarding completes is invalid.

This optional input is additive. Existing client methods, fields and RPCs
remain supported; no minimum app or contract version is raised. The backend
adds new transactional wrappers and keeps the old paths for photo-less calls.
Deploy that backend before releasing a client that sends photo ids.
