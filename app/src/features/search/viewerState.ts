import type { BevSearchResult } from '@bevi/shared';
import { useMemo } from 'react';

import { useBevViewerStates } from '@/api/hooks';

/** Modern search rows already carry flags. Popular (and older search results)
 * fill missing flags in batches; absence is unknown, never an unsaved state. */
export function useSearchViewerState(bevs: readonly BevSearchResult[], enabled = true) {
  const ids = enabled ? bevs.filter(b => b.isRanked === undefined || b.inWantToTry === undefined).map(b => b.id) : [];
  const query = useBevViewerStates(ids, { enabled });
  const rows = useMemo(() => {
    const states = new Map(query.data?.map(s => [s.bevId, s]));
    return bevs.map(b => {
      const state = states.get(b.id);
      return state ? { ...b, isRanked: b.isRanked ?? state.isRanked, inWantToTry: b.inWantToTry ?? state.inWantToTry } : b;
    });
  }, [bevs, query.data]);
  return { bevs: rows, query };
}
