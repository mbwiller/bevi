import { describe,expect,it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createNamedListsApi } from '../src/namedLists';
function client(data:unknown,error:unknown=null,user:string|null='me') {
 const calls:unknown[]=[];
 const c={auth:{getUser:async()=>({data:{user:user?{id:user}:null},error:null})},rpc:async(name:string,args:unknown)=>{calls.push([name,args]);return {data,error};},
 storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:''}})})}} as unknown as SupabaseClient;return {c,calls};
}
describe('named lists (#358)',()=>{
 it('uses owner RPC actions and stable before-ids for ordering',async()=>{
  const {c,calls}=client({id:'list',name:'Picks'});const api=createNamedListsApi(c);
  await api.create('Picks');await api.rename('list','New');await api.addBev('list','a');await api.moveBev('list','a','b');await api.removeBev('list','a');await api.setSharing('list',true);
  expect(calls).toContainEqual(['edit_named_list',{p_list_id:'list',p_action:'move',p_bev_id:'a',p_before_bev_id:'b'}]);
  expect(calls).toContainEqual(['edit_named_list',{p_list_id:'list',p_action:'sharing',p_shared:true}]);
 });
 it('maps list drinks and passes the share token only to its guarded read',async()=>{
  const {c,calls}=client({list:{id:'list',name:'Picks',canEdit:false,shared:true,shareToken:null},items:[{position:0,bev:{id:'a',name:'A',brand:null,flavor:null,category_id:'coffee',photo_path:null,price_tier:1,price_estimated:false,bev_stats:null,bev_icons:null}}]});
  const result=await createNamedListsApi(c).get('list','token');expect(result.items[0]?.bev.categoryId).toBe('coffee');
  expect(calls).toEqual([['get_named_list',{p_list_id:'list',p_share_token:'token'}]]);
 });
 it('requires authentication and maps forbidden ownership to unavailable',async()=>{
  await expect(createNamedListsApi(client(null,null,null).c).create('Picks')).rejects.toMatchObject({code:'unauthorized'});
  await expect(createNamedListsApi(client(null,{code:'P0002',message:'BEVI_NOT_FOUND'}).c).remove('other')).rejects.toMatchObject({code:'not_found'});
 });
});
