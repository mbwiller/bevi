import type { BeviApi } from '@bevi/shared';

/** Bound the fan-out from one multi-select save (including Undo). */
export const VENUE_WRITE_CONCURRENCY = 4;

export interface VenueWriteResult {
  succeeded: string[];
  failed: { bevId: string; error: unknown }[];
}

/** Keep independent successes, and return failures in selection order for a precise retry/Undo. */
export async function setVenues(
  bevIds: readonly string[],
  venueId: string | null,
  write: BeviApi['rankings']['setVenue'],
): Promise<VenueWriteResult> {
  const ids = [...new Set(bevIds)];
  const outcomes: ({ ok: true } | { ok: false; error: unknown })[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(VENUE_WRITE_CONCURRENCY, ids.length) }, async () => {
    while (next < ids.length) {
      const index = next++;
      try {
        await write(ids[index]!, venueId);
        outcomes[index] = { ok: true };
      } catch (error) {
        outcomes[index] = { ok: false, error };
      }
    }
  }));
  const result: VenueWriteResult = { succeeded: [], failed: [] };
  outcomes.forEach((outcome, index) => {
    if (outcome.ok) result.succeeded.push(ids[index]!);
    else result.failed.push({ bevId: ids[index]!, error: outcome.error });
  });
  return result;
}
