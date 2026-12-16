import type { SupabaseClient } from '@supabase/supabase-js';
import type { BeviApi } from '@bevi/shared';
import { requireUserId } from './currentUser';
import { mapError, optionalRpcError } from './errors';
export function createDiagnosticsApi(client: SupabaseClient): NonNullable<BeviApi['diagnostics']> {
  return { async record(report) {
    await requireUserId(client);
    const { data, error } = await client.rpc('record_app_error', { p_report: report });
    if (error) throw optionalRpcError(error, 'record_app_error', 'Error reporting');
    return data as string;
  } };
}
