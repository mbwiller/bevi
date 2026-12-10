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
