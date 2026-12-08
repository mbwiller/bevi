import { ApiError, type PageParams } from '@bevi/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { mapError } from './errors';
import { clampLimit, decodeCursor, encodeCursor } from './paging';

/** New read RPCs filter before their bounded window, avoiding the REST row cap. */
export async function readPersonalWindow<T>(
  client: SupabaseClient, rpc: string, args: Record<string, unknown>,
  params: PageParams & { query?: string; signal?: AbortSignal }, allowLegacy: boolean,
): Promise<{ rows: T[]; offset: number; limit: number } | null> {
  if ((params.query?.length ?? 0) > 200) throw new ApiError('validation', 'Search must be at most 200 characters', { field: 'query' });
  const limit = clampLimit(params.limit);
  const decoded = decodeCursor<{ offset?: unknown }>(params.cursor)?.offset;
  const offset = typeof decoded === 'number' && Number.isSafeInteger(decoded) && decoded >= 0 ? decoded : 0;
  let request = client.rpc(rpc, { ...args, p_query: params.query?.trim() ?? '', p_offset: offset, p_limit: limit + 1 });
  if (params.signal) request = request.abortSignal(params.signal);
  const { data, error } = await request;
  if (error) {
    // An older backend may still serve an unfiltered list. Never pretend it
    // searched when it has no search RPC.
    if (allowLegacy && error.code === 'PGRST202') return null;
    throw mapError(error);
  }
  return { rows: (data ?? []) as T[], offset, limit };
}

export function personalWindowPage<T>(items: T[], window: { rows: unknown[]; offset: number; limit: number }) {
  return { items, nextCursor: window.rows.length > window.limit ? encodeCursor({ offset: window.offset + window.limit }) : null };
}
