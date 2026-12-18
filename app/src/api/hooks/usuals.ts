import { ApiError, type UsualsApi } from '@bevi/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../client';
import { keys } from '../keys';

export function supportsUsuals(orders: boolean) {
  return orders && !!api.usuals;
}

async function forOwner(ownerId: string): Promise<UsualsApi> {
  if (!api.usuals) throw new ApiError('unsupported', 'My usuals is unavailable');
  if (!ownerId || (await api.getSession())?.userId !== ownerId) throw new ApiError('unauthorized', 'Account changed');
  return api.usuals;
}

export function useUsuals(ownerId: string | undefined, enabled: boolean, fresh = false) {
  return useQuery({
    queryKey: keys.usuals.mine(ownerId ?? ''),
    enabled: supportsUsuals(enabled) && !!ownerId,
    networkMode: 'always',
    refetchOnMount: fresh ? 'always' : true,
    retry: false,
    staleTime: fresh ? 0 : 30_000,
    queryFn: async () => (await forOwner(ownerId!)).list(),
  });
}

function useUsualMutation<T, R>(ownerId: string, send: (service: UsualsApi, input: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (input: T) => send(await forOwner(ownerId), input),
    // A stale edit, lost response or removal on another device all need a fresh list.
    onSettled: () => qc.invalidateQueries({ queryKey: keys.usuals.mine(ownerId) }),
  });
}

export function useSaveUsual(ownerId: string) {
  return useUsualMutation(ownerId, (service, input: Parameters<UsualsApi['save']>[0]) => service.save(input));
}

export function useRemoveUsual(ownerId: string) {
  return useUsualMutation(ownerId, (service, input: Parameters<UsualsApi['remove']>[0]) => service.remove(input));
}
