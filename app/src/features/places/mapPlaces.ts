import type { BevdScope, FeedItem, LatLng } from '@bevi/shared';

import { bevdPinPeople } from '@/features/map/pinContent';
import { drinkName, pinSummary } from './highlights';
import { bevCount, pinSubtitle, placeDetail } from './copy';
import type { MapPlace } from './bevdCanvasTypes';
import type { MapRegion } from './mapCamera';

export const peopleFor = (pin: MapPlace, scope: BevdScope) => ('people' in pin ? bevdPinPeople(pin, scope) : []);
export function placeLine(pin: MapPlace) {
  if ('mineCount' in pin) return pinSubtitle(pin);
  if ('saved' in pin && pin.saved.length) return pin.saved.map(drinkName).join(', ');
  const count = 'bevCount' in pin ? bevCount(pin.bevCount) : null;
  return [count, placeDetail(pin.venue)].filter(Boolean).join(' · ');
}
export function pinLabel(pin: MapPlace, scope: BevdScope, peopleLimit = 1) {
  return [
    pin.venue.name,
    placeLine(pin),
    pinSummary(pin.highlight),
    ...peopleFor(pin, scope)
      .slice(0, peopleLimit)
      .map((p) => '@' + p.handle),
  ]
    .filter(Boolean)
    .join(', ');
}

/** Only the server-visible post can provide a historical pin. Never trust a place supplied through a route. */
export function matchingPost(
  post: FeedItem | null | undefined,
  venueId: string | null,
  scope: BevdScope,
  me: string | undefined,
) {
  if (!post || !me || scope === 'all' || (post.actor.id === me) !== (scope === 'mine')) return null;
  const venue = post.tasting ? post.tasting.venue : post.venue;
  return venue && venue.id === venueId ? { post, venue } : null;
}

function fold(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function filterPlaces(pins: readonly MapPlace[], query: string) {
  const tokens = fold(query.trim()).split(/\s+/);
  return pins.filter(({ venue: v }) => {
    const haystack = fold([v.name, v.address, v.borough, v.neighborhood].join(' '));
    return tokens.every((t) => haystack.includes(t));
  });
}

export function inRegion(point: LatLng, r: MapRegion) {
  return (
    Math.abs(point.lat - r.latitude) <= r.latitudeDelta / 2 &&
    Math.abs(((point.lng - r.longitude + 540) % 360) - 180) <= r.longitudeDelta / 2
  );
}

/** Merge by branch, retaining real catalog counts and the more specific place type from search. */
export function discoverPlaces(matches: readonly MapPlace[], catalog: readonly MapPlace[], area: MapRegion | null) {
  const byId = new Map<string, MapPlace>();
  for (const p of [...matches, ...catalog]) {
    if (area && !inRegion(p.venue, area)) continue;
    const first = byId.get(p.venue.id);
    byId.set(p.venue.id, first ? { ...p, venue: first.venue } : p);
  }
  return [...byId.values()];
}

export interface PinGroup {
  pin: MapPlace;
  ids: string[];
}

/** World-anchored cells keep groups stable when panning. Never hide a selected venue in a count. */
export function groupPins(
  pins: readonly MapPlace[],
  region: MapRegion,
  width: number,
  selectedId: string | null,
): PinGroup[] {
  const cells = new Map<string, PinGroup>();
  const step = 2 ** Math.floor(Math.log2((region.longitudeDelta * 56) / Math.max(1, width)));
  const latStep = step * Math.max(0.1, Math.cos((region.latitude * Math.PI) / 180));
  for (const pin of pins) {
    const { id, lat, lng } = pin.venue;
    const cell = width <= 0 || id === selectedId ? 'pin:' + id : Math.floor(lng / step) + ':' + Math.floor(lat / latStep);
    const group = cells.get(cell);
    if (group) group.ids.push(id);
    else cells.set(cell, { pin, ids: [id] });
  }
  return [...cells.values()];
}

/** Straight-line distance on the device only. This is not a walking time or a route estimate. */
export function metresFrom(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
