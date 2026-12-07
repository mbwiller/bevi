import { setVenues } from '../setVenues';

it('runs at most four writes at once, completes every item, and keeps ordered successes/failures', async () => {
  let inFlight = 0;
  let peak = 0;
  const releases: (() => void)[] = [];
  const failed = new Error('offline');
  const write = jest.fn((id: string) => new Promise<null>((resolve, reject) => {
    peak = Math.max(peak, ++inFlight);
    releases.push(() => {
      inFlight--;
      if (id === 'b') reject(failed);
      else resolve(null);
    });
  }));
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
  const pending = setVenues(ids, 'place', write);
  expect(write).toHaveBeenCalledTimes(4);
  for (let i = 0; i < ids.length; i++) {
    releases[i]!();
    await Promise.resolve();
  }
  expect(await pending).toEqual({ succeeded: ids.filter((id) => id !== 'b'), failed: [{ bevId: 'b', error: failed }] });
  expect(peak).toBe(4);
  expect(inFlight).toBe(0);
  expect(write.mock.calls.map((call) => call[0])).toEqual(ids);
});

it('deduplicates ids and passes null through for Undo', async () => {
  const write = jest.fn(async () => null);
  expect(await setVenues(['a', 'a', 'b'], null, write)).toEqual({ succeeded: ['a', 'b'], failed: [] });
  expect(write.mock.calls).toEqual([['a', null], ['b', null]]);
});

it('does not write when nothing is selected', async () => {
  const write = jest.fn(async () => null);
  expect(await setVenues([], 'place', write)).toEqual({ succeeded: [], failed: [] });
  expect(write).not.toHaveBeenCalled();
});
