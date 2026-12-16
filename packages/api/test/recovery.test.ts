import { describe,it,expect,vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createRecoveryApi } from '../src/recovery';
import { recoveryHash,recoveryRequest,normalizeRecoveryCode,type RecoveryDeps } from '../../../supabase/functions/account-recovery/core';
const code='a'.repeat(64),password='example-new-password';
function deps():RecoveryDeps {return {identity:vi.fn().mockResolvedValue({id:'same-user',email:'test@users.bevi.app'}),attempt:vi.fn().mockResolvedValue(true),verifyPassword:vi.fn().mockResolvedValue(true),
 rotate:vi.fn().mockResolvedValue('2027-12-08T00:00:00Z'),claim:vi.fn().mockResolvedValue({status:'pending',userId:'same-user'}),updatePassword:vi.fn().mockResolvedValue(undefined),finish:vi.fn().mockResolvedValue(true),abort:vi.fn().mockResolvedValue(undefined),intentSecret:'test-intent-key'};}
function request(body:unknown){return new Request('https://test',{method:'POST',headers:{Authorization:'Bearer test-jwt','x-forwarded-for':'192.0.2.1'},body:JSON.stringify(body)});}
const reset={action:'reset',username:'TESTER',code,newPassword:password,requestId:'stable-request'};
describe('saved recovery code',()=>{
 it('requires password reauthentication and stores only a 256-bit code hash',async()=>{const d=deps();const response=await recoveryRequest(request({action:'generate',currentPassword:'current-password'}),d);const body=await response.json() as {code:string};expect(response.status).toBe(200);const raw=normalizeRecoveryCode(body.code)!;expect(raw).toHaveLength(64);expect(d.rotate).toHaveBeenCalledWith('same-user',await recoveryHash(raw));expect(d.verifyPassword).toHaveBeenCalledWith('test@users.bevi.app','current-password','same-user');
  (d.verifyPassword as ReturnType<typeof vi.fn>).mockResolvedValue(false);expect((await recoveryRequest(request({action:'generate',currentPassword:'wrong'}),d)).status).toBe(401);
 });
 it('updates only the proven account and completes its exact reserved reset',async()=>{const d=deps();const response=await recoveryRequest(request(reset),d);expect(response.status).toBe(200);expect(d.updatePassword).toHaveBeenCalledWith('same-user',password);expect(d.finish).toHaveBeenCalledWith('same-user','stable-request',expect.stringMatching(/^[a-f0-9]{64}$/));expect(d.claim).toHaveBeenCalledWith('tester',await recoveryHash(code),'stable-request',expect.any(String));});
 it('treats completed retries as receipts and invalid/expired/used codes identically',async()=>{const d=deps();(d.claim as ReturnType<typeof vi.fn>).mockResolvedValue({status:'complete',userId:'same-user'});expect((await recoveryRequest(request(reset),d)).status).toBe(200);expect(d.updatePassword).not.toHaveBeenCalled();
  (d.claim as ReturnType<typeof vi.fn>).mockResolvedValue({status:'invalid'});const rejected=await recoveryRequest(request(reset),d);expect(rejected.status).toBe(401);expect(await rejected.json()).toEqual({code:'unauthorized',message:'The username or recovery code is invalid, expired, or already used'});
 });
 it('keeps credentials out of failures and binds retries to the same password intent',async()=>{const d=deps();(d.updatePassword as ReturnType<typeof vi.fn>).mockRejectedValue(new Error(password));const response=await recoveryRequest(request(reset),d);expect(response.status).toBe(503);expect(await response.text()).not.toContain(password);expect(d.finish).not.toHaveBeenCalled();
  const first=(d.claim as ReturnType<typeof vi.fn>).mock.calls[0]![3];await recoveryRequest(request({...reset,newPassword:'different-example-password'}),d);expect((d.claim as ReturnType<typeof vi.fn>).mock.calls[1]![3]).not.toBe(first);
 });
 it('counts rate limits without exposing accounts and rejects oversized/weak requests before a reset',async()=>{const d=deps();(d.claim as ReturnType<typeof vi.fn>).mockResolvedValue({status:'rate_limited'});expect((await recoveryRequest(request(reset),d)).status).toBe(429);
  expect((await recoveryRequest(request({...reset,newPassword:'short'}),d)).status).toBe(400);expect((await recoveryRequest(request({action:'reset',junk:'x'.repeat(9000)}),d)).status).toBe(400);
 });
 it('releases a reservation on both password-strength and transient Auth failures',async()=>{
  const d=deps();(d.updatePassword as ReturnType<typeof vi.fn>).mockRejectedValueOnce({code:'weak_password'});const response=await recoveryRequest(request(reset),d);
  expect(response.status).toBe(400);expect(d.abort).toHaveBeenCalledWith('same-user','stable-request',expect.any(String));
  (d.updatePassword as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('network'));await recoveryRequest(request(reset),d);expect(d.abort).toHaveBeenCalledTimes(2);
 });
 it('uses the signed-out endpoint and maps generic server failures without leaking request data',async()=>{
  const invoke=vi.fn().mockResolvedValue({data:{recovered:true},error:null}),signOut=vi.fn().mockResolvedValue({error:null});const c={functions:{invoke},auth:{signOut}} as unknown as SupabaseClient;
  await createRecoveryApi(c).resetPassword({username:'tester',code,newPassword:password,requestId:'stable-request'});expect(invoke).toHaveBeenCalledWith('account-recovery',{body:{...reset,username:'tester'}});expect(signOut).toHaveBeenCalledWith({scope:'local'});
  invoke.mockResolvedValue({data:null,error:{context:new Response(JSON.stringify({code:'unauthorized',message:'Invalid recovery'}),{status:401})}});
  await expect(createRecoveryApi(c).resetPassword({username:'tester',code,newPassword:password,requestId:'stable-request'})).rejects.toMatchObject({code:'unauthorized'});
 });
});
