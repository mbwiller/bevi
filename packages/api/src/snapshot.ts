// Both the compatible local path and the server use the same snapshot decoder.
// Only the local path retains raw snapshots on the device.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '@bevi/shared';
import { mapError } from './errors';
import { publicUrl } from './mappers';
import { decodeSnapshot, type SnapshotJson, type ViewerSnapshot } from './predictionEngine.ts';
import { createRemotePredictions, type RemotePredictions } from './remotePredictions';

export type { ViewerSnapshot } from './predictionEngine.ts';
const TTL_MS = 5 * 60 * 1000;

export function toViewerSnapshot(client: SupabaseClient, json: SnapshotJson): ViewerSnapshot {
  return decodeSnapshot(json, (bucket, path) => publicUrl(client, bucket, path));
}

export interface SnapshotCache {
  remote?: RemotePredictions;
  /** `userId`'s snapshot (the signed-in user), fetched at most once per few minutes per user. */
  get(userId: string): Promise<ViewerSnapshot>;
  /** Forget it (after a ranking, re-rank, removal, new Bev, or a sign-in/out). */
  invalidate(): void;
}

export function createSnapshotCache(client: SupabaseClient): SnapshotCache {
  let cached: { userId: string; at: number; value: Promise<ViewerSnapshot> } | null = null;
  let generation = 0;
  const remote = createRemotePredictions(client);
  return {
    remote,
    get(userId) {
      if (cached && cached.userId === userId && Date.now() - cached.at < TTL_MS) return cached.value;
      const mine = ++generation;
      const value = (async () => {
        const { data, error } = await client.rpc('get_prediction_snapshot');
        if (error) throw mapError(error);
        const json = data as SnapshotJson;
        // The session can change between reading the user id and this call;
        // never file another user's snapshot under this one's key.
        if (json.viewer.id !== userId) throw new ApiError('unauthorized', 'The signed-in user changed');
        return toViewerSnapshot(client, json);
      })();
      cached = { userId, at: Date.now(), value };
      // A failed fetch isn't cached.
      value.catch(() => {
        if (generation === mine) cached = null;
      });
      return value;
    },
    invalidate() {
      generation++;
      remote.invalidate();
      cached = null;
    },
  };
}
