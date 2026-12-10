import { createClient } from '@supabase/supabase-js';
import { cleanupRequest } from './worker.ts';
// Only the configured queue webhook may invoke this service-role worker.
Deno.serve(request=>{
 const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
 return cleanupRequest(request,{
  secret:Deno.env.get('TASTING_CLEANUP_WEBHOOK_SECRET'),
  async claim(){const {data,error}=await client.rpc('claim_tasting_media_cleanup');if(error)throw error;return data;},
  async remove(paths){const {error}=await client.storage.from('bev-photos').remove(paths);if(error)throw error;},
  async finish(ids,failed){const {error}=await client.rpc('finish_tasting_media_cleanup',{p_ids:ids,p_error:failed?'storage deletion failed':null});if(error)throw error;},
 });
});
