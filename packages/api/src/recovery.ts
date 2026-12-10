import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, type AuthApi, type RecoveryCode } from '@bevi/shared';
import { requireUserId } from './currentUser';
export function createRecoveryApi(client:SupabaseClient):NonNullable<AuthApi['recovery']> {
 async function invoke(body:Record<string,unknown>){
  const {data,error}=await client.functions.invoke('account-recovery',{body});
  if(error){
   let failure:{code?:string;message?:string}|null=null;
   try { const response=(error as {context?:Response}).context; if(response)failure=await response.json() as {code?:string;message?:string}; }catch{/* Never expose credentials or a request body. */}
   const code=failure?.code;
   if(code==='unauthorized'||code==='validation'||code==='rate_limited')throw new ApiError(code,failure?.message??'Could not verify recovery');
   throw new ApiError('network','Recovery was not confirmed. Retry the same request within five minutes, or try signing in with your new password');
  }
  return data;
 }
 return {
  async createCode(currentPassword){await requireUserId(client);return await invoke({action:'generate',currentPassword}) as RecoveryCode;},
  async resetPassword(input){await invoke({action:'reset',...input});await client.auth.signOut({scope:'local'});},
 };
}
