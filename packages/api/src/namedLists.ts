import type { NamedListsApi, NamedBevList, NamedBevListDetail } from '@bevi/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireUserId } from './currentUser';
import { isMissingRpc, optionalRpcError } from './errors';
import { mapBevSummary, type BevSummaryRow } from './mappers';
export function createNamedListsApi(client: SupabaseClient): NamedListsApi {
  async function edit(id: string, action: string, args: Record<string, unknown> = {}): Promise<NamedBevList> {
    await requireUserId(client);
    const { data, error } = await client.rpc('edit_named_list', { p_list_id: id, p_action: action, ...args });
    if (error) throw optionalRpcError(error, 'edit_named_list', 'Named lists');
    return data as NamedBevList;
  }
  return {
    async listMine() {
      await requireUserId(client);
      const { data, error } = await client.rpc('get_my_named_lists');
      if (isMissingRpc(error, 'get_my_named_lists')) return [];
      if (error) throw optionalRpcError(error, 'get_my_named_lists', 'Named lists');
      return (data ?? []) as NamedBevList[];
    },
    async create(name) {
      await requireUserId(client);
      const { data, error } = await client.rpc('create_named_list', { p_name: name });
      if (error) throw optionalRpcError(error, 'create_named_list', 'Named lists');
      return data as NamedBevList;
    },
    rename: (id, name) => edit(id, 'rename', { p_name: name }),
    async remove(id) {
      await edit(id, 'delete');
    },
    async get(id, shareToken) {
      await requireUserId(client);
      const { data, error } = await client.rpc('get_named_list', { p_list_id: id, p_share_token: shareToken ?? null });
      if (error) throw optionalRpcError(error, 'get_named_list', 'Named lists');
      const result = data as {
        list: NamedBevList;
        items: { bev: BevSummaryRow; position: number; ranked?: boolean; saved?: boolean }[];
      };
      return {
        list: result.list,
        items: result.items.map((r) => ({
          bev: mapBevSummary(client, r.bev),
          position: r.position,
          ranked: r.ranked,
          saved: r.saved,
        })),
      } satisfies NamedBevListDetail;
    },
    async addBev(id, bevId) {
      await edit(id, 'add', { p_bev_id: bevId });
    },
    async removeBev(id, bevId) {
      await edit(id, 'remove', { p_bev_id: bevId });
    },
    async moveBev(id, bevId, beforeBevId) {
      await edit(id, 'move', { p_bev_id: bevId, p_before_bev_id: beforeBevId });
    },
    setSharing: (id, shared) => edit(id, 'sharing', { p_shared: shared }),
  };
}
