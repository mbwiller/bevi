import type { SupabaseClient } from '@supabase/supabase-js';
import type { Page, Profile, WantToTryApi, WantToTryItem, WantToTryListParams } from '@bevi/shared';
import { mapError } from './errors';
import { requireUserId } from './currentUser';
import { mapBevSummary, mapProfile, type BevSummaryRow, type ProfileViewRow } from './mappers';
import { clampLimit, decodeCursor, toPage } from './paging';
import { matchesPersonalQuery, personalWindowPage, readPersonalWindow } from './personalLists';

interface OffsetCursor {
  offset: number;
}

interface WantToTryRow {
  created_at: string;
  source_user_id: string | null;
  bevs: (BevSummaryRow & { category_id: string }) | Array<BevSummaryRow & { category_id: string }>;
}

export function createWantToTryApi(client: SupabaseClient): WantToTryApi {
  return {
    async list(page?: WantToTryListParams): Promise<Page<WantToTryItem>> {
      const uid = await requireUserId(client);
      const limit = clampLimit(page?.limit);
      const { offset } = decodeCursor<OffsetCursor>(page?.cursor) ?? { offset: 0 };

      const window = await readPersonalWindow<WantToTryRow>(client, 'list_want_to_try_search', {
        p_category_id: page?.categoryId ?? null,
      }, page ?? {});
      let rows: WantToTryRow[];
      if (window) rows = window.rows.slice(0, window.limit);
      else {
        const { data, error } = await client.from('want_to_try')
          .select('created_at, source_user_id, bevs(*, bev_stats(*), bev_icons(path))')
          .eq('user_id', uid).order('created_at', { ascending: false });
        if (error) throw mapError(error);
        rows = (data as WantToTryRow[]).filter(row => {
          const bev = Array.isArray(row.bevs) ? row.bevs[0] : row.bevs;
          return bev && (!page?.categoryId || bev.category_id === page.categoryId)
            && (!page?.query?.trim() || matchesPersonalQuery(bev, page.query));
        }).slice(offset, offset + limit);
      }

      const viaIds = [...new Set(rows.map((r) => r.source_user_id).filter((id): id is string => id !== null))];
      const viaById = new Map<string, Profile>();
      if (viaIds.length > 0) {
        const { data: viaRows, error: viaError } = await client.from('profiles_view').select('*').in('id', viaIds);
        if (viaError) throw mapError(viaError);
        for (const row of viaRows as ProfileViewRow[]) viaById.set(row.id, mapProfile(client, row));
      }

      const items = rows.flatMap((row) => {
        const bevRow = Array.isArray(row.bevs) ? row.bevs[0] : row.bevs;
        if (!bevRow) return [];
        return {
          bev: mapBevSummary(client, bevRow),
          savedAt: row.created_at,
          via: row.source_user_id ? viaById.get(row.source_user_id) ?? null : null,
        };
      });
      return window ? personalWindowPage(items, window) : toPage(items, limit, () => ({ offset: offset + limit }) satisfies OffsetCursor);
    },

    async add(bevId: string, viaUserId?: string): Promise<void> {
      await requireUserId(client);
      const { error } = await client.rpc('add_want_to_try', {
        p_bev_id: bevId,
        p_source_ranking_id: null,
        p_via_user_id: viaUserId ?? null,
      });
      if (error) throw mapError(error);
    },

    async remove(bevId: string): Promise<void> {
      await requireUserId(client);
      const { error } = await client.rpc('remove_want_to_try', { p_bev_id: bevId });
      if (error) throw mapError(error);
    },
  };
}
