import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, isDrinkOrder, type DrinkOrder, type Usual, type UsualsApi } from '@bevi/shared';
import { requireUserId } from './currentUser';
import { isMissingRpc, optionalRpcError } from './errors';

/** Plain posts keep the existing endpoints, including during rollout. */
export function postOrder(order: DrinkOrder | undefined): DrinkOrder | undefined {
  if (order === undefined) return undefined;
  if (!isDrinkOrder(order)) throw new ApiError('validation', 'Check your drink options', { field: 'order' });
  return Object.keys(order).length ? order : undefined;
}

function validRevision({ id, revision }: Pick<Usual, 'id' | 'revision'>) {
  return (
    typeof id === 'string' &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) &&
    Number.isInteger(revision) &&
    revision >= 1 &&
    revision <= 2147483647
  );
}

function checkRevision(usual: Pick<Usual, 'id' | 'revision'>) {
  if (!validRevision(usual)) {
    throw new ApiError('validation', 'Invalid usual or revision', { field: 'revision' });
  }
}

function mapUsual(row: Usual): Usual {
  if (
    !row ||
    !validRevision(row) ||
    typeof row.bevId !== 'string' ||
    !row.bevId ||
    typeof row.name !== 'string' ||
    !row.name.trim() ||
    (row.brand !== null && typeof row.brand !== 'string') ||
    !isDrinkOrder(row.order) ||
    (row.score !== null && (!Number.isFinite(row.score) || row.score < 0 || row.score > 10))
  ) {
    throw new ApiError('unknown', 'Could not read this usual');
  }
  return row;
}

export function createUsualsApi(client: SupabaseClient): UsualsApi {
  return {
    async list() {
      await requireUserId(client);
      const { data, error } = await client.rpc('list_drink_usuals');
      if (isMissingRpc(error, 'list_drink_usuals')) return [];
      if (error) throw optionalRpcError(error, 'list_drink_usuals', 'My usuals');
      if (!Array.isArray(data)) throw new ApiError('unknown', 'Could not read your usuals');
      return data.map(mapUsual);
    },
    async save({ bevId, order, replace }) {
      await requireUserId(client);
      if (!isDrinkOrder(order)) throw new ApiError('validation', 'Check your drink options', { field: 'order' });
      if (replace) checkRevision(replace);
      const { data, error } = await client.rpc('save_drink_usual', {
        p_bev_id: bevId,
        p_order: order,
        p_id: replace?.id ?? null,
        p_revision: replace?.revision ?? null,
      });
      if (error) throw optionalRpcError(error, 'save_drink_usual', 'My usuals');
      return mapUsual(data as Usual);
    },
    async remove(input) {
      await requireUserId(client);
      checkRevision(input);
      const { error } = await client.rpc('remove_drink_usual', { p_id: input.id, p_revision: input.revision });
      if (error) throw optionalRpcError(error, 'remove_drink_usual', 'My usuals');
    },
  };
}
