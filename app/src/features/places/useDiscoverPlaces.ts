import { NYC_BOUNDS } from '@bevi/shared';
import { useMemo } from 'react';

import { useVenueSearch, useVenuesInView } from '@/api/hooks';
import { type MapRegion } from './mapCamera';
import { discoverPlaces } from './mapPlaces';

/** The catalog endpoint only covers NYC. Directory search also finds branches with no catalog. */
export function useDiscoverPlaces(enabled: boolean, query: string, area: MapRegion, restricted: boolean) {
  const center = { lat: area.latitude, lng: area.longitude };
  const bounds = {
    west: center.lng - area.longitudeDelta / 2,
    east: center.lng + area.longitudeDelta / 2,
    south: center.lat - area.latitudeDelta / 2,
    north: center.lat + area.latitudeDelta / 2,
  };
  const city =
    bounds.north > NYC_BOUNDS.south &&
    bounds.south < NYC_BOUNDS.north &&
    bounds.east > NYC_BOUNDS.west &&
    bounds.west < NYC_BOUNDS.east;
  const directory = useVenueSearch(query, center, enabled);
  const zoom = Math.log2(360 / area.longitudeDelta);
  const includeCatalog = enabled && !query && city;
  const catalog = useVenuesInView(includeCatalog ? { bounds, zoom } : null);
  const region = !query || restricted ? area : null;
  const data = useMemo(
    () =>
      discoverPlaces(
        directory.isPlaceholderData ? [] : (directory.data ?? []),
        includeCatalog && !catalog.isPlaceholderData ? (catalog.data ?? []) : [],
        region,
      ),
    [directory.data, directory.isPlaceholderData, catalog.data, catalog.isPlaceholderData, includeCatalog, region],
  );
  return {
    data,
    loading:
      directory.isLoading ||
      directory.isPlaceholderData ||
      (includeCatalog && (catalog.isLoading || catalog.isPlaceholderData)),
    error: directory.error ?? (includeCatalog ? catalog.error : null),
    retry: () => {
      void directory.refetch();
      if (includeCatalog) void catalog.refetch();
    },
  };
}
