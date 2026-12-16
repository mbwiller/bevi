import { ApiError, type BevSummary, type PageParams } from '@bevi/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingRpc, mapError } from './errors';
import { clampLimit, decodeCursor, encodeCursor } from './paging';

/** New read RPCs filter before their bounded window, avoiding the REST row cap. */
export async function readPersonalWindow<T>(
  client: SupabaseClient, rpc: string, args: Record<string, unknown>,
  params: PageParams & { query?: string; signal?: AbortSignal },
): Promise<{ rows: T[]; offset: number; limit: number } | null> {
  if ((params.query?.length ?? 0) > 200) throw new ApiError('validation', 'Search must be at most 200 characters', { field: 'query' });
  const limit = clampLimit(params.limit);
  const decoded = decodeCursor<{ offset?: unknown }>(params.cursor)?.offset;
  const offset = typeof decoded === 'number' && Number.isSafeInteger(decoded) && decoded >= 0 ? decoded : 0;
  let request = client.rpc(rpc, { ...args, p_query: params.query?.trim() ?? '', p_offset: offset, p_limit: limit + 1 });
  if (params.signal) request = request.abortSignal(params.signal);
  const { data, error } = await request;
  if (error) {
    // Callers apply the same query/category filters to their legacy read.
    if (isMissingRpc(error, rpc)) return null;
    throw mapError(error);
  }
  return { rows: (data ?? []) as T[], offset, limit };
}

export function personalWindowPage<T>(items: T[], window: { rows: unknown[]; offset: number; limit: number }) {
  return { items, nextCursor: window.rows.length > window.limit ? encodeCursor({ offset: window.offset + window.limit }) : null };
}

/** Compatibility only: old REST reads are bounded by the server's row cap. */
export function matchesPersonalQuery(bev: Pick<BevSummary, 'name' | 'brand' | 'flavor'>, query: string): boolean {
  const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const text = normalize([bev.name, bev.brand, bev.flavor].filter(Boolean).join(' '));
  return normalize(query).trim().split(/\s+/).every(word => text.includes(word));
}
