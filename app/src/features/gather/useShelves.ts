import { isApiError } from '@bevi/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { api } from '@/api/client';
import { flattenPages, useMe, useMyRankings } from '@/api/hooks';
import { namedListsApi, NAMED_LISTS_KEY } from '@/features/lists/NamedListsScreen';

import { shelfDirectory } from './shelfModel';

export function useShelves(filter?: string) {
  const me = useMe();
  const canSeeAlcohol = me.data?.canSeeAlcohol === true;
  const rankings = useMyRankings({ sort: 'score', limit: 50 });
  const ranked = useMemo(() => flattenPages(rankings.data), [rankings.data]);
  const mine = useQuery({
    queryKey: NAMED_LISTS_KEY,
    queryFn: () => namedListsApi().listMine(),
    enabled: !!api.lists,
  });
  const shelves = useMemo(
    () => shelfDirectory(canSeeAlcohol, mine.isError ? [] : (mine.data ?? [])),
    [canSeeAlcohol, mine.data, mine.isError],
  );
  const shelf = shelves.find(({ id }) => id === filter);
  // Only the selected, owned list is fetched. Never resolve IDs supplied by a URL on their own.
  const id = shelf?.list?.id;
  const detail = useQuery({
    queryKey: [...NAMED_LISTS_KEY, id, null],
    queryFn: () => namedListsApi().get(id!),
    enabled: !!id,
    staleTime: 0,
  });
  const inaccessible = isApiError(detail.error) &&
    ['not_found', 'unauthorized', 'age_restricted'].includes(detail.error.code);
  const list = id && !inaccessible && detail.data?.list.id === id ? detail.data : undefined;
  const waiting = (!!api.lists && !!filter?.startsWith('list-') && mine.isPending) ||
    (filter === 'alcohol' && me.isPending) || (!!id && detail.isPending);

  return { canSeeAlcohol, ranked, rankings, shelves, shelf, mine, detail, list, waiting };
}
