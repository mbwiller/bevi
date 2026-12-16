import { describe,it,expect,vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createTastingsApi,loadTastingSnapshots } from '../src/tastings';
import { cleanupRequest } from '../../../supabase/functions/tasting-media-cleanup/worker';
const row={id:'12',bevId:'bev',kind:'occasion',occurredAt:'2026-12-08T00:00:00Z',note:'First',score:8,bucket:2,venue:null,photoPaths:['me/photo.jpg'],legacySnapshot:false};
function client(data:unknown){const rpc=vi.fn().mockResolvedValue({data,error:null});return{rpc,c:{auth:{getUser:async()=>({data:{user:{id:'me'}},error:null})},rpc,storage:{from:()=>({getPublicUrl:(path:string)=>({data:{publicUrl:`https://photo.test/${path}`}})})}} as unknown as SupabaseClient};}
describe('tasting records',()=>{
 it('maps independent media and uses a stable retry ID without a ranking mutation',async()=>{const {c,rpc}=client(row);const result=await createTastingsApi(c).log({bevId:'bev',requestId:'stable-request'});expect(result.photoUrls).toEqual(['https://photo.test/me/photo.jpg']);expect(rpc).toHaveBeenCalledWith('log_tasting',expect.objectContaining({p_request_id:'stable-request',p_bev_id:'bev'}));expect(rpc).toHaveBeenCalledTimes(1);});
 it('reads metadata in one batch and pages the whole per-drink history',async()=>{const {c,rpc}=client([row]);expect((await loadTastingSnapshots(c,[12])).get('12')?.note).toBe('First');await createTastingsApi(c).list('bev',{limit:10});expect(rpc).toHaveBeenLastCalledWith('list_bev_tastings',{p_bev_id:'bev',p_limit:10,p_before_id:null});});
 it('edits/deletes only the post',async()=>{const {c,rpc}=client(null);await createTastingsApi(c).updateNote('12','Changed');await createTastingsApi(c).remove('12');expect(rpc.mock.calls.map(([name])=>name)).toEqual(['edit_tasting','edit_tasting']);});
 it('gates cleanup, handles Storage API failures, and acknowledges only its claimed batch',async()=>{
  const deps={secret:'test-webhook',claim:vi.fn().mockResolvedValue([{id:1,path:'me/photo.jpg'}]),remove:vi.fn().mockResolvedValue(undefined),finish:vi.fn().mockResolvedValue(undefined)};
  expect((await cleanupRequest(new Request('https://test',{method:'POST'}),deps)).status).toBe(401);expect(deps.claim).not.toHaveBeenCalled();
  const request=()=>new Request('https://test',{method:'POST',headers:{Authorization:'Bearer test-webhook'}});
  expect((await cleanupRequest(request(),deps)).status).toBe(200);expect(deps.remove).toHaveBeenCalledWith(['me/photo.jpg']);expect(deps.finish).toHaveBeenLastCalledWith([1],false);
  deps.remove.mockRejectedValueOnce(new Error('Storage'));expect((await cleanupRequest(request(),deps)).status).toBe(503);expect(deps.finish).toHaveBeenLastCalledWith([1],true);
 });
});

describe('editing post photos',()=>{
 const input={photoAssetIds:['me/new.jpg'],expectedPhotoAssetIds:['me/photo.jpg']};
 it('returns matching asset ids for retaining existing photos without parsing URLs',async()=>{
  const {c}=client([row]);const post=(await createTastingsApi(c).list('bev')).items[0]!;
  expect(post.photoAssetIds).toEqual(['me/photo.jpg']);expect(post.photoUrls).toEqual(['https://photo.test/me/photo.jpg']);
 });
 it('sends the selected post and expected photos to one edit RPC without changing a ranking',async()=>{
  const {c,rpc}=client(null);await createTastingsApi(c).updatePhotos!('12',input);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('edit_tasting_photos',{p_event_id:12,p_photo_paths:input.photoAssetIds,p_expected_photo_paths:input.expectedPhotoAssetIds});
 });
 it('can remove every personal photo',async()=>{
  const {c,rpc}=client(null);await createTastingsApi(c).updatePhotos!('12',{...input,photoAssetIds:[]});
  expect(rpc).toHaveBeenCalledWith('edit_tasting_photos',expect.objectContaining({p_photo_paths:[]}));
 });
 it.each(['','-1','1.5','9007199254740993','not-a-post'])('rejects invalid post ids (%s) before writing',async id=>{
  const {c,rpc}=client(null);await expect(createTastingsApi(c).updatePhotos!(id,input)).rejects.toMatchObject({code:'validation'});expect(rpc).not.toHaveBeenCalled();
 });
 it.each([{ids:['one','one']},{ids:['a','b','c','d']},{ids:['']}])('rejects invalid photo lists ($ids) before writing',async({ids})=>{
  const {c,rpc}=client(null);await expect(createTastingsApi(c).updatePhotos!('12',{...input,photoAssetIds:ids})).rejects.toMatchObject({code:'validation',detail:{field:'photoAssetIds'}});expect(rpc).not.toHaveBeenCalled();
 });
 it('rejects malformed expected photos before writing',async()=>{
  const {c,rpc}=client(null);await expect(createTastingsApi(c).updatePhotos!('12',{...input,expectedPhotoAssetIds:['a','a']})).rejects.toMatchObject({code:'validation',detail:{field:'expectedPhotoAssetIds'}});expect(rpc).not.toHaveBeenCalled();
 });
 it.each([
  [{code:'23505',message:'BEVI_STALE_POST_PHOTOS'},'conflict'],
  [{code:'P0002',message:'BEVI_NOT_FOUND'},'not_found'],
  [{code:'22023',message:'BEVI_VALIDATION',details:'photoAssetIds'},'validation'],
  [{code:'PGRST202',message:'Function unavailable'},'unsupported'],
  [{code:'42883',message:'function edit_tasting_photos(bigint, text[], text[]) does not exist'},'unsupported'],
  [{code:'42883',message:'function private.reserve_tasting_photos(text[]) does not exist'},'unknown'],
 ])('surfaces backend failures without pretending the photo was saved',async(error,code)=>{
  const {c,rpc}=client(null);rpc.mockResolvedValue({data:null,error});
  await expect(createTastingsApi(c).updatePhotos!('12',input)).rejects.toMatchObject({code});
 });
 it('requires authentication before submitting any post edit',async()=>{
  const {c,rpc}=client(null);vi.spyOn(c.auth,'getUser').mockResolvedValue({data:{user:null},error:null} as never);
  await expect(createTastingsApi(c).updatePhotos!('12',input)).rejects.toMatchObject({code:'unauthorized'});expect(rpc).not.toHaveBeenCalled();
 });
});
