import { useInfiniteQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, isApiError, type LogTastingInput, type UpdateTastingPhotosInput } from '@bevi/shared';
import { api } from '../client';
import { quietNearbyToday } from '@/features/notifications/nearby/reminders';
import { keys } from '../keys';
import { cursorPaging, invalidateAfterTasteChange } from './util';
function capability() {
  if (!api.tastings) throw new ApiError('not_found', 'Tasting history is unavailable');
  return api.tastings;
}
function refresh(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: keys.tastings.all }),
    qc.invalidateQueries({ queryKey: keys.feed() }),
    qc.invalidateQueries({ queryKey: keys.explore() }),
  ]);
}
export function useTastings(bevId: string, ownerId?: string) {
  return useInfiniteQuery({
    queryKey: keys.tastings.bev(bevId, ownerId),
    queryFn: ({ pageParam }) => capability().list(bevId, { cursor: pageParam, limit: 20 }),
    ...cursorPaging,
  });
}
export function useLogTasting(ownerId?: string) {
  const qc = useQueryClient();
  return useMutation({
    // Never queue an offline post for a later session or retry it implicitly.
    networkMode: 'always',
    retry: false,
    mutationFn: async (input: LogTastingInput) => {
      if (ownerId && (await api.getSession())?.userId !== ownerId) {
        throw new ApiError('unauthorized', 'The signed-in account changed');
      }
      return capability().log(input);
    },
    onSuccess: () => {
      void quietNearbyToday();
      void refresh(qc);
    },
  });
}
export function useUpdateTastingNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => capability().updateNote(id, note),
    onSuccess: () => refresh(qc),
  });
}
export function useUpdateTastingPhotos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & UpdateTastingPhotosInput) => {
      const tastings = capability();
      if (!tastings.updatePhotos) throw new ApiError('not_found', 'Photo editing is unavailable');
      return tastings.updatePhotos(id, input);
    },
    onSuccess: () => refresh(qc),
    onError: (error) => {
      if (isApiError(error) && error.code === 'conflict') return refresh(qc);
    },
  });
}
export function useRemoveTasting() {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (id: string) => capability().remove(id),
    onSuccess: () => Promise.all([refresh(qc), invalidateAfterTasteChange(qc)]),
  });
}
