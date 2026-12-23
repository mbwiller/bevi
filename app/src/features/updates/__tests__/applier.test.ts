import { createUpdateApplier, LAUNCH_RELOAD_WINDOW_MS, type UpdatesApi } from '../applier';

function fakeUpdates(over: Partial<UpdatesApi> = {}) {
  return {
    checkForUpdateAsync: jest.fn(async () => ({ isAvailable: true })),
    fetchUpdateAsync: jest.fn(async () => ({ isNew: true })),
    reloadAsync: jest.fn(async () => {}),
    ...over,
  };
}

it('at launch, a new update is downloaded and applied at once', async () => {
  const api = fakeUpdates();
  await createUpdateApplier(api).launch();
  expect(api.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  expect(api.reloadAsync).toHaveBeenCalledTimes(1);
});

it('nothing new: no download, no restart', async () => {
  const api = fakeUpdates({ checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false })) });
  const applier = createUpdateApplier(api);
  await applier.launch();
  await applier.resumed();
  expect(api.fetchUpdateAsync).not.toHaveBeenCalled();
  expect(api.reloadAsync).not.toHaveBeenCalled();
});

it('a slow launch download waits for the next return, which applies it without downloading again', async () => {
  let t = 0;
  const api = fakeUpdates({
    fetchUpdateAsync: jest.fn(async () => {
      t += LAUNCH_RELOAD_WINDOW_MS + 1;
      return { isNew: true };
    }),
  });
  const applier = createUpdateApplier(api, () => t);
  await applier.launch();
  expect(api.reloadAsync).not.toHaveBeenCalled();
  await applier.resumed();
  expect(api.reloadAsync).toHaveBeenCalledTimes(1);
  expect(api.checkForUpdateAsync).toHaveBeenCalledTimes(1);
});

it('coming back from the background checks again and applies what it finds', async () => {
  const check = jest.fn().mockResolvedValueOnce({ isAvailable: false }).mockResolvedValueOnce({ isAvailable: true });
  const api = fakeUpdates({ checkForUpdateAsync: check });
  const applier = createUpdateApplier(api);
  await applier.launch();
  expect(api.reloadAsync).not.toHaveBeenCalled();
  await applier.resumed();
  expect(api.reloadAsync).toHaveBeenCalledTimes(1);
});

it('a failed check is silent and retried on the next return', async () => {
  const check = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ isAvailable: true });
  const api = fakeUpdates({ checkForUpdateAsync: check });
  const applier = createUpdateApplier(api);
  await expect(applier.launch()).resolves.toBeUndefined();
  await applier.resumed();
  expect(api.reloadAsync).toHaveBeenCalledTimes(1);
});

it('one check at a time', async () => {
  let release!: () => void;
  const api = fakeUpdates({ checkForUpdateAsync: jest.fn(() => new Promise<{ isAvailable: boolean }>((r) => (release = () => r({ isAvailable: false })))) });
  const applier = createUpdateApplier(api);
  const first = applier.launch();
  await applier.resumed();
  release();
  await first;
  expect(api.checkForUpdateAsync).toHaveBeenCalledTimes(1);
});
