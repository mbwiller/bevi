import { openAt, type LatLng, type NearbySavedVenue, type Venue, type VenueMatch } from '@bevi/shared';
import type { LocationRegion } from 'expo-location';

import { metresFrom } from '@/features/places/mapPlaces';

export const AREA = 'nearby-area';
export const SPOT = 'drink-spot:';
export const NEARBY_METRES = 300;

/** Use phone time, including when travelling. Never turn an invalid timestamp into an invitation. */
export function today(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/** The local date is stable across time zones even when local midnight moves. */
export function dayStamp(now: Date) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
}

export function daytime(now: Date) {
  return now.getHours() >= 10 && now.getHours() < 19;
}

export function inactiveSinceMidnight(latest: { createdAt: string } | undefined, midnight: number) {
  return !latest || Date.parse(latest.createdAt) < midnight;
}

export function validPoint({ lat, lng }: LatLng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function rounded(point: LatLng, precision = 1000) {
  const round = (value: number) => Math.round(value * precision) / precision;
  return { lat: round(point.lat), lng: round(point.lng) };
}

export function isDrinkSpot(v: Venue) {
  return (v.placeType === 'cafe' || v.placeType === 'store') && !!v.id && !!v.name.trim() && validPoint(v);
}

/** A shop can be closed at setup and open on arrival, or vice versa. */
export function availableForReminder(venue: Venue, at: Date) {
  return !venue.hoursKnown || openAt(venue.hoursOsm, at) !== false;
}

/** Only Bevi directory cafés and shops. Check actual distance locally, independent
 * of the order and distance returned for the rounded search centre. */
export function drinkSpots(here: LatLng, matches: VenueMatch[]) {
  return matches
    .map(({ venue }) => venue)
    .filter(isDrinkSpot)
    .map((venue) => ({ venue, metres: metresFrom(here, venue) }))
    .filter((s) => s.metres <= 2000)
    .sort((a, b) => a.metres - b.metres);
}

/** The RPC searches a little beyond the rounded centre. Apply the exact
 * radius on the phone and require a real matching drink, even for a deep link. */
export function savedSpots(here: LatLng, rows: NearbySavedVenue[], radius = 2000) {
  return rows
    .filter(
      ({ venue, savedCount, saved }) =>
        isDrinkSpot(venue) && savedCount > 0 && saved.length > 0 && saved.some((drink) => drink.bevId && drink.name.trim()),
    )
    .map((row) => ({ ...row, distanceMeters: metresFrom(here, row.venue) }))
    .filter((row) => row.distanceMeters <= radius)
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/** iOS allows 20 regions. Keep one for refreshing the selection when leaving
 * the neighbourhood. Its centre is rounded to a roughly kilometre-wide grid.
 * A group of shops sharing a block only needs a single entry trigger. */
export function regions(here: LatLng, spots: ReturnType<typeof drinkSpots>): LocationRegion[] {
  const area = rounded(here, 100);
  const result: LocationRegion[] = [
    { identifier: AREA, latitude: area.lat, longitude: area.lng, radius: 1500, notifyOnEnter: false, notifyOnExit: true },
  ];
  const chosen: LatLng[] = [];
  for (const { venue } of spots) {
    if (chosen.some((point) => metresFrom(point, venue) < 150)) continue;
    chosen.push(venue);
    result.push({
      identifier: SPOT + venue.id,
      latitude: venue.lat,
      longitude: venue.lng,
      radius: 200,
      notifyOnEnter: true,
      notifyOnExit: false,
    });
    if (result.length === 20) break;
  }
  return result;
}
