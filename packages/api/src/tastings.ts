import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, type BeviApi, type TastingRecord } from '@bevi/shared';
import { requireUserId } from './currentUser';
import { isMissingRpc, optionalRpcError } from './errors';
import { bucketFromDb, mapVenue, publicUrl, type VenueJsonRow } from './mappers';
import { clampLimit, decodeCursor, encodeCursor } from './paging';
import { postOrder } from './orders';
import type { SnapshotCache } from './snapshot';
interface TastingRow extends Omit<TastingRecord, 'bucket' | 'photoUrls' | 'venue'> {
  bucket: number;
  photoPaths: string[];
  venue: VenueJsonRow | null;
}
function mapTasting(client: SupabaseClient, row: TastingRow): TastingRecord {
  const { photoPaths, venue, bucket, ...rest } = row;
  const photos = (photoPaths ?? []).flatMap((assetId) => {
    const url = publicUrl(client, 'bev-photos', assetId);
    return url ? [{ assetId, url }] : [];
  });
  return {
    ...rest,
    id: String(row.id),
    bucket: bucketFromDb(bucket),
    venue: venue ? mapVenue(venue) : null,
    photoUrls: photos.map((photo) => photo.url),
    photoAssetIds: photos.map((photo) => photo.assetId),
  };
}
export async function loadTastingSnapshots(client: SupabaseClient, ids: number[]): Promise<Map<string, TastingRecord>> {
  if (!ids.length) return new Map();
  const { data, error } = await client.rpc('get_tasting_snapshots', { p_ids: ids });
  // A new client may run before the additive migration. Legacy feed behavior remains usable.
  if (isMissingRpc(error, 'get_tasting_snapshots')) return new Map();
  if (error) throw optionalRpcError(error, 'get_tasting_snapshots', 'Post history');
  return new Map(
    (data as TastingRow[]).map((row) => {
      const mapped = mapTasting(client, row);
      return [mapped.id, mapped];
    }),
  );
}
export function createTastingsApi(client: SupabaseClient, snapshots?: SnapshotCache): NonNullable<BeviApi['tastings']> {
  return {
    async list(bevId, page) {
      await requireUserId(client);
      const limit = clampLimit(page?.limit);
      const cursor = decodeCursor<{ beforeId: number }>(page?.cursor);
      const { data, error } = await client.rpc('list_bev_tastings', {
        p_bev_id: bevId,
        p_limit: limit,
        p_before_id: cursor?.beforeId ?? null,
      });
      if (isMissingRpc(error, 'list_bev_tastings')) return { items: [], nextCursor: null };
      if (error) throw optionalRpcError(error, 'list_bev_tastings', 'Post history');
      const items = (data as TastingRow[]).map((row) => mapTasting(client, row));
      const last = items.at(-1);
      return { items, nextCursor: items.length === limit && last ? encodeCursor({ beforeId: Number(last.id) }) : null };
    },
    async log(input) {
      await requireUserId(client);
      if (input.occurredAt && !Number.isFinite(Date.parse(input.occurredAt)))
        throw new ApiError('validation', 'Invalid tasting date');
      const order = postOrder(input.order);
      const rpc = order ? 'log_tasting_with_order' : 'log_tasting';
      const { data, error } = await client.rpc(rpc, {
        ...(order ? { p_order: order } : {}),
        p_bev_id: input.bevId,
        p_request_id: input.requestId,
        p_note: input.note ?? null,
        p_venue_id: input.venueId ?? null,
        p_photo_paths: input.photoAssetIds ?? [],
        p_occurred_at: input.occurredAt ?? null,
      });
      if (error) throw optionalRpcError(error, rpc, order ? 'Drink customization' : 'Post history');
      return mapTasting(client, data as TastingRow);
    },
    async updateNote(id, note) {
      await requireUserId(client);
      const { error } = await client.rpc('edit_tasting', { p_event_id: Number(id), p_note: note });
      if (error) throw optionalRpcError(error, 'edit_tasting', 'Post history');
    },
    async updatePhotos(id, input) {
      await requireUserId(client);
      const eventId = Number(id);
      if (!/^\d+$/.test(id) || !Number.isSafeInteger(eventId) || eventId < 1)
        throw new ApiError('validation', 'Invalid post');
      for (const field of ['photoAssetIds', 'expectedPhotoAssetIds'] as const) {
        const ids = input[field];
        if (
          !Array.isArray(ids) ||
          ids.length > 3 ||
          ids.some((assetId) => typeof assetId !== 'string' || !assetId) ||
          new Set(ids).size !== ids.length
        )
          throw new ApiError('validation', 'Choose up to three different photos', { field });
      }
      const { error } = await client.rpc('edit_tasting_photos', {
        p_event_id: eventId,
        p_photo_paths: input.photoAssetIds,
        p_expected_photo_paths: input.expectedPhotoAssetIds,
      });
      if (error) throw optionalRpcError(error, 'edit_tasting_photos', 'Post photo editing');
    },
    async remove(id) {
      await requireUserId(client);
      const { error } = await client.rpc('edit_tasting', { p_event_id: Number(id), p_delete: true });
      if (error) throw optionalRpcError(error, 'edit_tasting', 'Post history');
      // A ranking may survive its post. A deleted preparation cannot support an order hint.
      snapshots?.invalidate();
    },
  };
}
