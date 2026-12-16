# Ranking post photos — contract 3.27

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
The existing `meta.getAppConfig()` response must explicitly set
`rankingPhotosEnabled` before the composer shows uploads. A missing flag is
false. Missing photo RPCs return typed `unsupported`, so the user can remove
the photo and save through the legacy ranking RPC. A new web deployment can
therefore precede manual backend rollout.

## Editing an existing post

`tastings.updatePhotos(id, { photoAssetIds, expectedPhotoAssetIds })` replaces
the personal photos of exactly one caller-owned ranking or occasion post.
`TastingRecord.photoAssetIds` supplies the original asset ids, in the same
order as `photoUrls`; the editor retains those ids for existing photos and
uses `media.upload` for additions. Up to three distinct, caller-owned
`bev-photo` uploads are accepted, including on a Bev with an authored or
generated icon. An empty list removes the personal photos.

The post id, rating snapshot, caption, venue, time, likes, comments, current
preference ranking and all other posts stay unchanged. Removed media uses
the existing cleanup queue; media retained by another post or the catalog
must not be deleted. Media already claimed for deletion cannot be reattached.

A replacement whose expected ids no longer match fails with `conflict`.
Retrying a replacement already applied to that post succeeds, including after
an uncertain network response. Missing or foreign posts fail with `not_found`;
invalid/foreign/missing uploads fail with `validation` on `photoAssetIds`.

Both the method and the snapshot's asset-id field are optional for older API
implementations. The editor additionally requires
`AppConfig.postPhotoEditingEnabled === true`; this flag is installed with the
edit RPC separately from ranking-photo creation. Missing/false hides the
editor, and a missing edit RPC returns `unsupported` without claiming a save.
Existing RPCs and caption/delete methods remain supported. No app or contract
version floor is raised. Onboarding quiz rankings remain private.
