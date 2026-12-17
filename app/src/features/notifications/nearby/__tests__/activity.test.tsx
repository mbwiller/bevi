import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { api } from '@/api/client';
import { useRerankBev, useSubmitRanking, useAddWantToTry, useRemoveWantToTry, useRemoveRanking } from '@/api/hooks';
import { useLogTasting } from '@/api/hooks/tastings';
import { controls, ME } from '@/testing/fakeApi';
import * as reminders from '../reminders';

it('quiets this phone for a successful rank, re-rank and tasting, never a failed write', async () => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  const quiet = jest.spyOn(reminders, 'quietNearbyToday').mockResolvedValue(undefined);
  const refresh = jest.spyOn(reminders, 'refreshSavedNearby').mockResolvedValue(undefined);
  try {
    const { result } = await renderHook(
      () => ({
        submit: useSubmitRanking(),
        rerank: useRerankBev(),
        log: useLogTasting(),
        add: useAddWantToTry(),
        remove: useRemoveWantToTry(),
        unrank: useRemoveRanking(),
      }),
      { wrapper: Wrapper },
    );
    const { bevId, bucket } = (await api.rankings.listMine()).items[0]!;
    await api.rankings.removeRanking(bevId);
    const expectedBucketSize = (await api.rankings.listBucket(bucket)).length;
    const input = { bevId, bucket, expectedBucketSize, insertIndex: 0, comparisons: [] };
    controls.failNext('network', 'rankings.submitRanking');
    await act(async () => {
      await expect(result.current.submit.mutateAsync(input)).rejects.toMatchObject({ code: 'network' });
    });
    expect(quiet).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.add.mutateAsync({ bevId });
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      await result.current.remove.mutateAsync(bevId);
    });
    expect(refresh).toHaveBeenCalledTimes(2);
    await act(async () => {
      await result.current.submit.mutateAsync(input);
    });
    expect(quiet).toHaveBeenCalledTimes(1);
    await act(async () => {
      await result.current.rerank.mutateAsync(input);
    });
    expect(quiet).toHaveBeenCalledTimes(2);
    await act(async () => {
      await result.current.log.mutateAsync({ bevId, requestId: 'log-nearby-test' });
    });
    expect(quiet).toHaveBeenCalledTimes(3);
    expect(refresh).toHaveBeenCalledTimes(4); // rank and re-rank, no extra lookup for a tasting
    await act(async () => {
      await result.current.unrank.mutateAsync(bevId);
    });
    expect(refresh).toHaveBeenCalledTimes(5);
  } finally {
    refresh.mockRestore();
    quiet.mockRestore();
    client.clear();
  }
});
