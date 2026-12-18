import type { SupabaseClient } from '@supabase/supabase-js';
import { MIN_N_USER, predictScore } from '@bevi/ranking';
import {
  ApiError,
  MAP_PREDICTION_MIN_CONFIDENCE,
  MAX_HIGHLIGHT_VENUES,
  type MenuDrink,
  type VenueHighlight,
  type VenuesApi,
} from '@bevi/shared';
import { requireUserId } from './currentUser';
import { isMissingRpc, mapError } from './errors';
import { mapVenue, type VenueJsonRow } from './mappers';
import type { SnapshotCache, ViewerSnapshot } from './snapshot';

interface SavedRow {
  saved_count: number;
  saved: MenuDrink[];
}

interface HighlightRow extends SavedRow {
  venue_id: string;
  friend_count: number;
  friend_favorite: MenuDrink | null;
  candidate_ids: string[];
}

interface NearbyRow extends SavedRow {
  venue: VenueJsonRow;
  distance_m: number;
}

type Estimate = VenueHighlight['prediction'];

function validDrink(drink: MenuDrink | null): drink is MenuDrink {
  return (
    !!drink && typeof drink.bevId === 'string' && !!drink.bevId && typeof drink.name === 'string' && !!drink.name.trim()
  );
}

function savedMenu(row: SavedRow) {
  const saved = Array.isArray(row.saved) ? row.saved.filter(validDrink).slice(0, 3) : [];
  return saved.length && Number.isInteger(row.saved_count) && row.saved_count >= saved.length
    ? { savedCount: row.saved_count, saved }
    : { savedCount: 0, saved: [] };
}

// The same drink often appears at dozens of branches. Do this work once per
// immutable snapshot, including across map pans. A new account or ranking
// gets a different snapshot and the old estimates can be garbage collected.
const estimates = new WeakMap<ViewerSnapshot, Map<string, Estimate>>();

async function predictions(cache: SnapshotCache, uid: string, rows: HighlightRow[]) {
  const ids = new Set(rows.flatMap((row) => row.candidate_ids ?? []));
  if (!ids.size) return;
  try {
    const remote = await cache.remote?.scores(uid, [...ids]);
    if (remote) {
      const result = new Map<string, Estimate>();
      for (const [bevId, { name, brand, prediction }] of remote) {
        if (prediction.confidence >= MAP_PREDICTION_MIN_CONFIDENCE) {
          result.set(bevId, { bevId, name, brand, score: prediction.score, confidence: prediction.confidence });
        }
      }
      return result;
    }
  } catch {
    return; // Keep saved drinks and friends even if optional estimates failed.
  }
  const current = await cache.get(uid).catch(() => null);
  if (!current || current.viewer.id !== uid || current.viewer.rankingCount < MIN_N_USER) return;
  const { snapshot, summaries } = current;
  let byId = estimates.get(current);
  if (!byId) {
    byId = new Map();
    estimates.set(current, byId);
  }
  let calculated = 0;
  for (const id of ids) {
    if (byId.has(id)) continue;
    const bev = summaries.get(id);
    byId.set(id, null);
    if (!bev || !snapshot.bevs[id]) continue;
    try {
      const p = predictScore(snapshot, uid, id);
      if (
        Number.isFinite(p.score) &&
        p.score >= 0 &&
        p.score <= 10 &&
        p.confidence >= MAP_PREDICTION_MIN_CONFIDENCE &&
        p.confidence <= 1
      ) {
        byId.set(id, {
          bevId: id,
          name: bev.name,
          brand: bev.brand,
          score: Math.round(p.score * 100) / 100,
          confidence: p.confidence,
        });
      }
    } catch {
      // No estimate for an unavailable drink. Saved and friend data still stand.
    }
    if (++calculated % 24 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return byId;
}

export function createPlaceSignals(
  client: SupabaseClient,
  snapshots: SnapshotCache,
): Pick<VenuesApi, 'highlights' | 'nearbySaved'> {
  return {
    async highlights(venueIds) {
      const uid = await requireUserId(client);
      const ids = [...new Set(venueIds)];
      if (!ids.length) return [];
      if (
        ids.length > MAX_HIGHLIGHT_VENUES ||
        ids.some((id) => !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
      ) {
        throw new ApiError('validation', 'Invalid map area', { field: 'venueIds' });
      }
      const { data, error } = await client.rpc('venue_highlights', { p_venue_ids: ids });
      if (isMissingRpc(error, 'venue_highlights')) return [];
      if (error) throw mapError(error);
      const rows = (data ?? []) as HighlightRow[];
      const scores = await predictions(snapshots, uid, rows);
      return rows.flatMap((row) => {
        let prediction: Estimate = null;
        for (const id of row.candidate_ids ?? []) {
          const next = scores?.get(id);
          if (next && (!prediction || next.score > prediction.score)) prediction = next;
        }
        const menu = savedMenu(row);
        const favorite = row.friend_count > 0 && validDrink(row.friend_favorite) ? row.friend_favorite : null;
        if (!prediction && !menu.savedCount && !favorite) return [];
        return [
          {
            venueId: row.venue_id,
            ...menu,
            friendCount: favorite ? row.friend_count : 0,
            friendFavorite: favorite,
            prediction,
          },
        ];
      });
    },

    async nearbySaved({ lat, lng }, options) {
      await requireUserId(client);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
        throw new ApiError('validation', 'Invalid position', { field: 'position' });
      const { data, error } = await client.rpc('nearby_saved_venues', {
        p_lat: Math.round(lat * 1000) / 1000,
        p_lng: Math.round(lng * 1000) / 1000,
        ...(options?.forMonitoring === true ? { p_for_monitoring: true } : {}),
      });
      if (isMissingRpc(error, 'nearby_saved_venues')) return [];
      if (error) throw mapError(error);
      return ((data ?? []) as NearbyRow[]).flatMap((row) => {
        const menu = savedMenu(row);
        if (!menu.savedCount || !row.venue?.id) return [];
        return [{ venue: mapVenue(row.venue), distanceMeters: row.distance_m, ...menu }];
      });
    },
  };
}
