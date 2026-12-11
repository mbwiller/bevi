import { FakeApi } from '../FakeApi';
import { ME,FRIEND,MINOR,ALCOHOLIC_BEV_ID } from '../people';
import type { StorageLike } from '../db';
import type { SubmitRankingInput } from '@bevi/shared';
function storage():StorageLike {const values=new Map<string,string>();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v);},removeItem:k=>{values.delete(k);}};}
function make(s:StorageLike|null=null){const api=new FakeApi({storage:s,latency:0});api.signInAs(ME.handle);return api;}
it('keeps separate occasions across relaunch, edits only one caption and never moves preferences or points',async()=>{
 const s=storage(),api=make(s);const [ranked]=(await api.rankings.listMine()).items;const before=await api.bevs.get(ranked!.bev.id),stats=await api.stats.getMine();
 const first=await api.tastings.log({bevId:ranked!.bev.id,requestId:'first-request',note:'First occasion'});
 const second=await api.tastings.log({bevId:ranked!.bev.id,requestId:'second-request',note:'Second occasion'});
 expect((await api.tastings.log({bevId:ranked!.bev.id,requestId:'second-request',note:'Retry'})).id).toBe(second.id);
 expect((await api.bevs.get(ranked!.bev.id)).myRanking).toEqual(before.myRanking);
 expect(await api.stats.getMine()).toEqual(stats);
 const resumed=make(s);await resumed.tastings.updateNote(second.id,'Edited second');
 expect((await resumed.feed.getPost(first.id)).note).toBe('First occasion');expect((await resumed.feed.getPost(second.id)).note).toBe('Edited second');
 const target=(await resumed.rankings.listBucket('FINE')).filter(id=>id!==ranked!.bev.id);
 await resumed.rankings.rerankBev({bevId:ranked!.bev.id,bucket:'FINE',insertIndex:0,expectedBucketSize:target.length,comparisons:[],note:'New preference'});
 expect((await resumed.feed.getPost(first.id)).score).toBe(first.score);
 await resumed.tastings.remove(second.id);expect((await resumed.bevs.get(ranked!.bev.id)).myRanking).not.toBeNull();
 await expect(resumed.feed.getPost(second.id)).rejects.toMatchObject({code:'not_found'});
 await resumed.rankings.removeRanking(ranked!.bev.id);expect((await resumed.feed.getPost(first.id)).note).toBe('First occasion');
});
it('enforces ownership and age, and account deletion removes occasion history',async()=>{
 const api=make();const [ranked]=(await api.rankings.listMine()).items;const post=await api.tastings.log({bevId:ranked!.bev.id,requestId:'private-request',note:'Own'});
 api.signInAs(FRIEND.handle);await expect(api.tastings.updateNote(post.id,'Other')).rejects.toMatchObject({code:'not_found'});
 await expect(api.tastings.remove(post.id)).rejects.toMatchObject({code:'not_found'});
 api.signInAs(MINOR.handle);await expect(api.tastings.list(ALCOHOLIC_BEV_ID)).rejects.toMatchObject({code:'age_restricted'});
 api.signInAs(ME.handle);await api.deleteAccount();await expect(api.tastings.list(ranked!.bev.id)).rejects.toMatchObject({code:'unauthorized'});
});

async function freshRanking(api: FakeApi): Promise<SubmitRankingInput> {
  api.emptyUser();
  await api.profile.updateMe({ onboarded: true });
  const [bev] = (await api.bevs.search({ q: 'a', limit: 10 })).items;
  return { bevId: bev!.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: 0, comparisons: [] };
}
const photoInput = { kind: 'bev-photo' as const, file: new Uint8Array([255, 216, 255, 217]), mimeType: 'image/jpeg' };

it('attaches photos to just the new ranking post and preserves earlier photos and catalog art on rerank', async () => {
  const api = make();
  const input = await freshRanking(api);
  api.setIconStatus(input.bevId, 'completed');
  const before = await api.bevs.get(input.bevId);
  const first = await api.media.upload(photoInput), second = await api.media.upload(photoInput);
  await api.rankings.submitRanking({ ...input, photoAssetIds: [first.assetId] });
  const [post] = (await api.tastings.list(input.bevId)).items;
  expect((await api.tastings.list(input.bevId)).items).toHaveLength(1);
  expect(post!.photoUrls).toEqual([first.url]);
  await api.rankings.rerankBev({ ...input, photoAssetIds: [second.assetId] });
  const posts = (await api.tastings.list(input.bevId)).items;
  expect(posts).toHaveLength(2);
  expect(posts[0]!.photoUrls).toEqual([second.url]);
  expect(posts.find(p => p.id === post!.id)!.photoUrls).toEqual([first.url]);
  expect(await api.bevs.get(input.bevId)).toMatchObject({ iconUrl: before.iconUrl, photoUrl: before.photoUrl });
});

it('rejects duplicate, excessive, foreign and non-photo assets before any ranking or post is written', async () => {
  const api = make();
  const input = await freshRanking(api);
  const own = await api.media.upload(photoInput);
  const label = await api.media.upload({ ...photoInput, kind: 'label' });
  api.signInAs(FRIEND.handle);
  const foreign = await api.media.upload(photoInput);
  api.signInAs(ME.handle);
  for (const ids of [[own.assetId, own.assetId], [foreign.assetId], [label.assetId], ['missing'], ['a', 'b', 'c', 'd']]) {
    await expect(api.rankings.submitRanking({ ...input, photoAssetIds: ids })).rejects.toMatchObject({ code: 'validation', detail: { field: 'photoAssetIds' } });
    expect((await api.bevs.get(input.bevId)).myRanking).toBeNull();
    expect((await api.tastings.list(input.bevId)).items).toEqual([]);
  }
  await api.profile.updateMe({ onboarded: false });
  await expect(api.rankings.submitRanking({ ...input, photoAssetIds: [own.assetId] })).rejects.toMatchObject({ code: 'validation' });
  expect((await api.bevs.get(input.bevId)).myRanking).toBeNull();
});

it('edits an older ranking post after reranking, persists it and leaves other posts and engagement intact', async () => {
  const s = storage(), api = make(s);
  const input = await freshRanking(api);
  api.setIconStatus(input.bevId, 'completed');
  await api.rankings.submitRanking({ ...input, note: 'First ranking' });
  const first = (await api.tastings.list(input.bevId)).items[0]!;
  await api.feed.like(first.id);
  await api.comments.add(first.id, 'Keep this comment');
  const original = await api.feed.getPost(first.id);
  const newerPhoto = await api.media.upload(photoInput);
  await api.rankings.rerankBev({ ...input, bucket: 'FINE', note: 'New ranking', photoAssetIds: [newerPhoto.assetId] });
  const newer = (await api.tastings.list(input.bevId)).items[0]!;
  const catalog = await api.bevs.get(input.bevId), stats = await api.stats.getMine();
  const photo = await api.media.upload(photoInput);
  const edit = { photoAssetIds: [photo.assetId], expectedPhotoAssetIds: [] };
  await api.tastings.updatePhotos!(first.id, edit);
  // A lost-response retry still uses the original expected list.
  await api.tastings.updatePhotos!(first.id, edit);
  const resumed = make(s);
  const saved = await resumed.feed.getPost(first.id);
  expect(saved.tasting).toEqual({ ...first, photoUrls: [photo.url], photoAssetIds: [photo.assetId] });
  expect({ ...saved, tasting: original.tasting, bev: original.bev }).toEqual(original);
  expect((await resumed.feed.getPost(newer.id)).tasting).toEqual(newer);
  expect((await resumed.tastings.list(input.bevId)).items).toHaveLength(2);
  expect(await resumed.bevs.get(input.bevId)).toEqual(catalog);
  expect(await resumed.stats.getMine()).toEqual(stats);
  await resumed.tastings.updatePhotos!(first.id, { photoAssetIds: [], expectedPhotoAssetIds: [photo.assetId] });
  expect((await resumed.feed.getPost(first.id)).tasting!.photoUrls).toEqual([]);
  expect((await resumed.feed.getPost(newer.id)).tasting).toEqual(newer);
});

it('rejects stale photo edits, unowned posts and invalid media without changing the saved snapshot', async () => {
  const api = make();
  const input = await freshRanking(api);
  await api.rankings.submitRanking(input);
  const post = (await api.tastings.list(input.bevId)).items[0]!;
  const photo = await api.media.upload(photoInput);
  const other = await api.media.upload(photoInput);
  const label = await api.media.upload({ ...photoInput, kind: 'label' });
  await api.tastings.updatePhotos!(post.id, { photoAssetIds: [photo.assetId], expectedPhotoAssetIds: [] });
  await expect(api.tastings.updatePhotos!(post.id, { photoAssetIds: [other.assetId], expectedPhotoAssetIds: [] })).rejects.toMatchObject({ code: 'conflict' });
  api.signInAs(FRIEND.handle);
  const foreign = await api.media.upload(photoInput);
  await expect(api.tastings.updatePhotos!(post.id, { photoAssetIds: [foreign.assetId], expectedPhotoAssetIds: [photo.assetId] })).rejects.toMatchObject({ code: 'not_found' });
  api.signInAs(ME.handle);
  for (const ids of [[photo.assetId, photo.assetId], [foreign.assetId], [label.assetId], ['missing'], ['a', 'b', 'c', 'd']]) {
    await expect(api.tastings.updatePhotos!(post.id, { photoAssetIds: ids, expectedPhotoAssetIds: [photo.assetId] })).rejects.toMatchObject({ code: 'validation' });
    expect((await api.feed.getPost(post.id)).tasting!.photoAssetIds).toEqual([photo.assetId]);
  }
  for (const ids of [undefined, null]) {
    await expect(api.tastings.updatePhotos!(post.id, { photoAssetIds: ids as unknown as string[], expectedPhotoAssetIds: [photo.assetId] })).rejects.toMatchObject({ code: 'validation' });
    expect((await api.feed.getPost(post.id)).tasting!.photoAssetIds).toEqual([photo.assetId]);
  }
  await api.signOut();
  await expect(api.tastings.updatePhotos!(post.id, { photoAssetIds: [], expectedPhotoAssetIds: [photo.assetId] })).rejects.toMatchObject({ code: 'unauthorized' });
});
