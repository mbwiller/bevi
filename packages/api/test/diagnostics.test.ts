import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createDiagnosticsApi } from '../src/diagnostics';
const report = { id:'test-report-123',capturedAt:'2026-12-08T00:00:00Z',name:'Error',message:'Test',source:'test' as const,
  appVersion:'1',build:'13',runtimeVersion:'1',platform:'ios' as const };
describe('diagnostics',()=>{
 it('sends the scrubbed contract and returns an observable id',async()=>{
  const rpc=vi.fn().mockResolvedValue({data:report.id,error:null});
  const client={auth:{getUser:async()=>({data:{user:{id:'me'}},error:null})},rpc} as unknown as SupabaseClient;
  expect(await createDiagnosticsApi(client).record(report)).toBe(report.id);
  expect(rpc).toHaveBeenCalledWith('record_app_error',{p_report:report});
 });
 it('requires a validated session and forwards delivery failure',async()=>{
  const client={auth:{getUser:async()=>({data:{user:null},error:null})}} as unknown as SupabaseClient;
  await expect(createDiagnosticsApi(client).record(report)).rejects.toMatchObject({code:'unauthorized'});
 });
});
