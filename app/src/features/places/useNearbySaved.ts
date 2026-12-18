import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useId } from 'react';

import { keys } from '@/api/keys';
import { savedReminder } from '@/features/notifications/nearby/reminders';

/** Each tap starts a fresh read. No coordinates or menu names in the key.
 * The same reset as map highlights clears results after a save, rank or
 * age-gate change. Only recheck while the person is looking at this view. */
export function useNearbySaved(owner: string | undefined, request: number | null) {
  const instance = useId();
  const focused = useIsFocused();
  const active = request !== null && !!owner && focused;
  const query = useQuery({
    queryKey: keys.venues.nearbySaved(owner ?? '', instance, request),
    enabled: active,
    // Never leave a location check queued until a later connection.
    networkMode: 'always',
    gcTime: 0,
    staleTime: 0,
    retry: false,
    queryFn: () => savedReminder(owner!),
  });
  return {
    result: active && query.isSuccess && !query.isFetching ? query.data : null,
    loading: request !== null && (query.isPending || query.isFetching),
    error: query.error,
    retry: () => void query.refetch(),
  };
}
