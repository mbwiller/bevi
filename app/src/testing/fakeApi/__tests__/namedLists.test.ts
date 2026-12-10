import { FakeApi } from '../FakeApi';
import { ME,FRIEND,MINOR } from '../people';
import { ALCOHOLIC_BEV_ID } from '../people';
import { userIdFor } from '../fixtures';
import type { StorageLike } from '../db';
function storage():StorageLike {const data=new Map<string,string>();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v);},removeItem:k=>{data.delete(k);}};}
function make(s:StorageLike|null=null){const api=new FakeApi({storage:s,latency:0});api.signInAs(ME.handle);return api;}
it('persists independent membership, idempotence, naming and ordering across relaunch',async()=>{
 const s=storage();const api=make(s);const before=(await api.rankings.listMine()).items;
 const list=await api.lists.create('Weekend');expect(list.shared).toBe(false);
 await api.lists.addBev(list.id,'diet-coke');await api.lists.addBev(list.id,'pepsi');await api.lists.addBev(list.id,'diet-coke');
 await api.lists.moveBev(list.id,'pepsi','diet-coke');await api.lists.rename(list.id,'Cold picks');
 const later=make(s);const detail=await later.lists.get(list.id);
 expect(detail.items.map(i=>i.bev.id)).toEqual(['pepsi','diet-coke']);expect(detail.list.name).toBe('Cold picks');
 expect((await later.rankings.listMine()).items).toEqual(before);
 await later.lists.remove(list.id);expect(await later.lists.listMine()).toEqual([]);
 expect((await later.rankings.listMine()).items).toEqual(before);expect((await later.bevs.get('diet-coke')).id).toBe('diet-coke');
});
it('shares read-only with a token, filters age, revokes/rotates links and obeys blocks',async()=>{
 const api=make();const list=await api.lists.create('Shared');await api.lists.addBev(list.id,'diet-coke');await api.lists.addBev(list.id,ALCOHOLIC_BEV_ID);
 const shared=await api.lists.setSharing(list.id,true);const token=shared.shareToken!;
 api.signInAs(MINOR.handle);await expect(api.lists.get(list.id)).rejects.toMatchObject({code:'not_found'});
 const view=await api.lists.get(list.id,token);expect(view.items.map(i=>i.bev.id)).toEqual(['diet-coke']);expect(view.list.canEdit).toBe(false);
 await expect(api.lists.remove(list.id)).rejects.toMatchObject({code:'not_found'});
 api.signInAs(ME.handle);await api.lists.setSharing(list.id,false);api.signInAs(FRIEND.handle);
 await expect(api.lists.get(list.id,token)).rejects.toMatchObject({code:'not_found'});
 api.signInAs(ME.handle);const rotated=await api.lists.setSharing(list.id,true);expect(rotated.shareToken).not.toBe(token);
 await api.blocks.block(userIdFor(FRIEND.handle));api.signInAs(FRIEND.handle);
 await expect(api.lists.get(list.id,rotated.shareToken!)).rejects.toMatchObject({code:'not_found'});
});
it('enforces naming and per-account limits',async()=>{
 const api=make();await expect(api.lists.create(' ')).rejects.toMatchObject({code:'validation'});
 for(let i=0;i<20;i++)await api.lists.create(`List ${i}`);
 await expect(api.lists.create('Extra')).rejects.toMatchObject({code:'validation'});
});
