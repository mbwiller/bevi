export interface CleanupDeps {
 secret: string | undefined;
 claim(): Promise<{id:number;path:string}[]>;
 remove(paths:string[]): Promise<void>;
 finish(ids:number[],failed:boolean): Promise<void>;
}
export async function cleanupRequest(request:Request,deps:CleanupDeps):Promise<Response> {
 const token=request.headers.get('Authorization')?.replace(/^Bearer /,'') ?? '';
 if(!deps.secret || token.length!==deps.secret.length) return new Response('Unauthorized',{status:401});
 let mismatch=0;for(let i=0;i<token.length;i++) mismatch|=token.charCodeAt(i)^deps.secret.charCodeAt(i);
 if(mismatch) return new Response('Unauthorized',{status:401});
 if(request.method!=='POST') return new Response('Method not allowed',{status:405});
 try {
  const rows=await deps.claim();if(!rows.length)return Response.json({processed:0});
  try { await deps.remove(rows.map(r=>r.path));await deps.finish(rows.map(r=>r.id),false); }
  catch { await deps.finish(rows.map(r=>r.id),true);return new Response('Cleanup will retry',{status:503}); }
  return Response.json({processed:rows.length});
 }catch{return new Response('Cleanup unavailable',{status:503});}
}
