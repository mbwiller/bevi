import { MAX_HIGHLIGHT_VENUES, type VenueHighlight } from '@bevi/shared';
import { useQueries } from '@tanstack/react-query';
import { api } from '../client';
import { keys } from '../keys';
import { useAppConfig } from './feed';
import { BEVD_STALE_MS } from './places';

export function venueBatches(requested: readonly string[]) {
  const ids = [...new Set(requested.filter(Boolean))].sort();
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += MAX_HIGHLIGHT_VENUES) chunks.push(ids.slice(i, i + MAX_HIGHLIGHT_VENUES));
  return chunks;
}

/** Only branch IDs enter this cache. Optional enrichment never blocks opening a place. */
export function useVenueHighlights(owner: string | undefined, requested: readonly string[]) {
  const enabled = useAppConfig().data?.venueHighlightsEnabled === true && !!owner && !!api.venues.highlights;
  const batches = enabled ? venueBatches(requested) : [];
  const results = useQueries({
    queries: batches.map((ids) => ({
      queryKey: keys.venues.highlights(owner!, ids),
      staleTime: BEVD_STALE_MS,
      retry: false,
      queryFn: async (): Promise<VenueHighlight[]> => {
        if ((await api.getSession())?.userId !== owner) return [];
        const rows = await api.venues.highlights!(ids);
        return rows.filter((row) => ids.includes(row.venueId));
      },
    })),
  });
  const byId = new Map<string, VenueHighlight>();
  for (const result of results) {
    if (!result.isError) for (const row of result.data ?? []) byId.set(row.venueId, row);
  }
  return byId;
}
