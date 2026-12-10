export interface RecoveryDeps {
 identity(jwt:string):Promise<{id:string;email:string}|null>;
 verifyPassword(email:string,password:string,userId:string):Promise<boolean>;
 rotate(userId:string,hash:string):Promise<string|null>;
 claim(username:string,hash:string,requestId:string,intentHash:string):Promise<{status:string;userId?:string}>;
 updatePassword(userId:string,password:string):Promise<void>;
 finish(userId:string,requestId:string,intentHash:string):Promise<boolean>;
 abort(userId:string,requestId:string,intentHash:string):Promise<void>;
 intentSecret:string;
}
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'no-store'};
function reply(status:number,body:unknown){return Response.json(body,{status,headers:cors});}
async function read(request:Request):Promise<Record<string,unknown>>{
 if(!request.body)throw new Error('body');const reader=request.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 for(;;){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>8192){await reader.cancel();throw new Error('body');}chunks.push(item.value);}
 const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
function hex(bytes:Uint8Array){return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
export function normalizeRecoveryCode(code:string):string|null{const value=code.trim().replace(/^BEVI-/i,'').replace(/[\s-]/g,'').toLowerCase();return /^[a-f0-9]{64}$/.test(value)?value:null;}
export async function recoveryHash(value:string){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));}
async function intentHash(secret:string,id:string,password:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${id}\0${password}`))));}
export async function recoveryRequest(request:Request,deps:RecoveryDeps):Promise<Response>{
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(request.method!=='POST')return reply(405,{code:'validation',message:'Use POST'});
 let body:Record<string,unknown>;try{body=await read(request);}catch{return reply(400,{code:'validation',message:'Invalid recovery request'});}
 try{
  if(body.action==='generate'){
   if(typeof body.currentPassword!=='string'||!body.currentPassword)return reply(400,{code:'validation',message:'Enter your current password'});
   const who=await deps.identity(request.headers.get('Authorization')?.replace(/^Bearer /,'')??'');
   if(!who||!await deps.verifyPassword(who.email,body.currentPassword,who.id))return reply(401,{code:'unauthorized',message:'Could not verify your current password'});
   const raw=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await recoveryHash(raw),expiresAt=await deps.rotate(who.id,hash);
   if(!expiresAt)return reply(429,{code:'rate_limited',message:'Too many recovery codes. Try again later'});
   return reply(200,{code:`BEVI-${raw.match(/.{8}/g)!.join('-')}`,expiresAt});
  }
  if(body.action!=='reset'||typeof body.username!=='string'||typeof body.code!=='string'||typeof body.newPassword!=='string'||typeof body.requestId!=='string')return reply(400,{code:'validation',message:'Enter your username, recovery code and new password'});
  if(body.newPassword.length<8||body.newPassword.length>128)return reply(400,{code:'validation',message:'Use a password between 8 and 128 characters'});
  if(!deps.intentSecret)return reply(503,{code:'network',message:'Recovery is temporarily unavailable'});
  const hash=await recoveryHash(normalizeRecoveryCode(body.code)??'invalid'),intent=await intentHash(deps.intentSecret,body.requestId,body.newPassword);
  const claim=await deps.claim(body.username.trim().toLowerCase(),hash,body.requestId,intent);
  if(claim.status==='rate_limited')return reply(429,{code:'rate_limited',message:'Too many attempts. Try again later'});
  if(!claim.userId||!['pending','complete'].includes(claim.status))return reply(401,{code:'unauthorized',message:'The username or recovery code is invalid, expired, or already used'});
  if(claim.status==='complete')return reply(200,{recovered:true});
  // Only the exact reserved intent can be retried. Password mutation is Supabase Auth's, not SQL.
  try { await deps.updatePassword(claim.userId,body.newPassword); }
  catch(error) {
   if((error as {code?:string})?.code==='weak_password') {
    await deps.abort(claim.userId,body.requestId,intent);
    return reply(400,{code:'validation',message:'Choose a stronger password. Your recovery code is still available'});
   }
   throw error;
  }
  if(!await deps.finish(claim.userId,body.requestId,intent))throw new Error('finish');
  return reply(200,{recovered:true});
 }catch{return reply(503,{code:'network',message:'Recovery was not confirmed. Retry the same request within five minutes, or try signing in with your new password'});}
}
