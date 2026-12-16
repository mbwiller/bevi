import { FakeApi } from '../FakeApi';
import { ME } from '../people';
it('rotates codes, preserves identity/content on recovery and rejects single-use or expired proof',async()=>{
 let now=new Date('2026-12-08T00:00:00Z');const api=new FakeApi({latency:0,now:()=>now});api.signInAs(ME.handle);
 const me=await api.profile.getMe(),rankings=(await api.rankings.listMine()).items;
 const first=await api.recovery.createCode(ME.password),second=await api.recovery.createCode(ME.password);
 await api.signOut();await expect(api.recovery.resetPassword({username:ME.handle,code:first.code,newPassword:'new-example-password',requestId:'first-request'})).rejects.toMatchObject({code:'unauthorized'});
 const input={username:ME.handle,code:second.code,newPassword:'new-example-password',requestId:'second-request'};await api.recovery.resetPassword(input);await api.recovery.resetPassword(input);
 await expect(api.recovery.resetPassword({...input,requestId:'different-request'})).rejects.toMatchObject({code:'unauthorized'});
 await api.signIn({username:ME.handle,password:input.newPassword});expect((await api.profile.getMe()).id).toBe(me.id);expect((await api.rankings.listMine()).items).toEqual(rankings);
 const next=await api.recovery.createCode(input.newPassword);await api.signOut();now=new Date(now.getTime()+366*24*60*60*1000);
 await expect(api.recovery.resetPassword({...input,code:next.code,requestId:'expired-request'})).rejects.toMatchObject({code:'unauthorized'});
});
