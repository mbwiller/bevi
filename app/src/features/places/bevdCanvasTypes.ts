import type {
  BevdPin,
  BevdScope,
  LatLng,
  NearbySavedVenue,
  Venue,
  VenueHighlight,
  VenueMatch,
  VenuePin,
} from '@bevi/shared';
import type { MapRegion } from './mapCamera';

/** Discovery results and a post-only pin must never masquerade as current rankings. */
export type MapPlace = (BevdPin | VenuePin | VenueMatch | NearbySavedVenue | { venue: Venue; source: 'post' }) & {
  highlight?: VenueHighlight;
};
export interface BevdCanvasProps {
  pins: readonly MapPlace[];
  scope: BevdScope;
  selectedId: string | null;
  onSelect: (venueId: string) => void;
  onClear: () => void;
  camera?: MapRegion;
  onMove?: (region: MapRegion) => void;
  location?: LatLng | null;
  onGroup?: (ids: string[]) => void;
  onUnavailable?: () => void;
  /** Single branches actually rendered at this zoom. Clusters only carry a place count. */
  onVisible?: (ids: string[]) => void;
}
