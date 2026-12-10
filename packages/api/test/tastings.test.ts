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
