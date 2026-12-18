import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ApiError,
  MAX_LOCAL_CANDIDATES,
  canonicalRetailCode,
  isCatalogSuggestion,
  type DiscoveryApi,
  type LocalPick,
  type MenuEvidence,
} from '@bevi/shared';
import { requireUserId } from './currentUser';
import { isMissingRpc, mapError, optionalRpcError } from './errors';
import { mapBevSummary, mapVenue, type BevSummaryRow, type VenueJsonRow } from './mappers';

const uuid = (s: string) => /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(s);

interface Listing {
  source: MenuEvidence['source'];
  verified_at: string | null;
}

interface NearbyRow extends Listing {
  venue: VenueJsonRow;
  bev: BevSummaryRow;
  distance_m: number;
  open_now: boolean | null;
  saved: boolean;
  friend_loves: number;
  caffeine: LocalPick['caffeine'];
}

function evidence(id: string, row: Listing): MenuEvidence | null {
  if (!uuid(id) || (row.source !== 'menu' && row.source !== 'chain')) return null;
  const checked = row.verified_at;
  return {
    bevId: id,
    source: row.source,
    verifiedAt: checked && Date.parse(checked) <= Date.now() ? checked : null,
  };
}

function pick(client: SupabaseClient, row: NearbyRow): LocalPick[] {
  const item = row?.bev && evidence(row.bev.id, row);
  if (
    !item ||
    !row.venue ||
    !uuid(row.venue.id) ||
    !row.venue.name ||
    !row.bev.name ||
    row.open_now === false ||
    !Number.isInteger(row.distance_m) ||
    row.distance_m < 0 ||
    row.distance_m > 2000
  )
    return [];
  const venue = mapVenue(row.venue);
  if (
    !Number.isFinite(venue.lat) ||
    !Number.isFinite(venue.lng) ||
    Math.abs(venue.lat) > 90 ||
    Math.abs(venue.lng) > 180 ||
    row.venue.lat == null ||
    row.venue.lng == null
  )
    return [];
  return [
    {
      ...item,
      venue,
      bev: mapBevSummary(client, row.bev),
      distanceMeters: row.distance_m,
      openNow: row.open_now === true && venue.hoursKnown ? true : null,
      saved: row.saved === true,
      friendLoves: Number.isSafeInteger(row.friend_loves) && row.friend_loves > 0 ? row.friend_loves : 0,
      caffeine: row.caffeine !== null && [0, 1, 2, 3].includes(row.caffeine) ? row.caffeine : null,
    },
  ];
}

export function createDiscoveryApi(client: SupabaseClient): DiscoveryApi {
  async function read<T>(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<T[]> {
    await requireUserId(client);
    const request = client.rpc(name, args);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (error && isMissingRpc(error, name)) return [];
    if (error) throw mapError(error);
    return Array.isArray(data) ? data : [];
  }

  return {
    async nearby(near, candidates, signal) {
      if (
        !Number.isFinite(near?.lat) ||
        !Number.isFinite(near?.lng) ||
        Math.abs(near.lat) > 90 ||
        Math.abs(near.lng) > 180
      )
        throw new ApiError('validation', 'Choose a location.');
      const rows = await read<NearbyRow>(
        'nearby_drink_picks',
        {
          p_lat: Number(near.lat.toFixed(3)),
          p_lng: Number(near.lng.toFixed(3)),
          p_candidate_ids: [...new Set(candidates.filter(uuid))].slice(0, MAX_LOCAL_CANDIDATES),
        },
        signal,
      );
      return rows.flatMap((row) => pick(client, row)).slice(0, 20);
    },
    async menu(venueId, signal) {
      if (!uuid(venueId)) return [];
      const rows = await read<Listing & { bev_id: string }>('get_menu_evidence', { p_venue_id: venueId }, signal);
      return rows.flatMap((row) => (row ? (evidence(row.bev_id, row) ?? []) : []));
    },
    async suggest(input) {
      if (
        !isCatalogSuggestion(input) ||
        ('bevId' in input && !uuid(input.bevId)) ||
        ('venueId' in input && !uuid(input.venueId))
      ) {
        throw new ApiError('validation', 'Check the drink, place or barcode and try again.');
      }
      await requireUserId(client);
      const { error } = await client.rpc('suggest_catalog_update', {
        p_kind: input.kind,
        p_venue_id: 'venueId' in input ? input.venueId : null,
        p_bev_id: 'bevId' in input ? input.bevId : null,
        p_barcode: input.kind === 'barcode' ? canonicalRetailCode(input.barcode) : null,
      });
      if (error) throw optionalRpcError(error, 'suggest_catalog_update', 'Catalog review');
    },
  };
}
