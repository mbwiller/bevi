import type { RankedBev } from '@bevi/shared';
import { renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { api } from '@/api/client';
import { tasteSummary } from '@/features/onboarding/starter/StarterSummary';
import { PICK_VIEWABILITY, usePickViews, type PickView } from '../FirstPicks';

const previous = AppState.currentState;
let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));

afterEach(() => {
  AppState.currentState = previous;
  mockFocused = true;
  jest.restoreAllMocks();
});

it('only counts focused, visible recommendations in their original request positions', async () => {
  const recorded = jest.spyOn(api.recs, 'recordImpressions').mockResolvedValue(undefined);
  const first = { requestId: 'batch', bevId: 'tea', position: 3 };
  const second = { requestId: 'batch', bevId: 'juice', position: 7 };
  const { result, rerender } = await renderHook(() => usePickViews<{ view?: PickView }>([first, second]));
  expect(PICK_VIEWABILITY).toEqual({ itemVisiblePercentThreshold: 50, minimumViewTime: 500 });
  expect(recorded).not.toHaveBeenCalled();
  const notify = (view?: PickView, isViewable = true) =>
    result.current({
      viewableItems: [{ item: { view }, key: 'row', index: 0, isViewable, timestamp: 123 }],
      changed: [],
    });
  notify(undefined);
  notify({ ...first, requestId: 'stale' });
  notify({ ...first, position: 0 });
  notify(first, false);
  AppState.currentState = 'background';
  notify(first);
  AppState.currentState = 'active';
  expect(recorded).not.toHaveBeenCalled();
  notify(first);
  notify(first);
  expect(recorded).toHaveBeenCalledTimes(1);
  expect(recorded).toHaveBeenCalledWith('batch', [{ bevId: 'tea', position: 3 }]);
  mockFocused = false;
  await rerender({});
  notify(second);
  expect(recorded).toHaveBeenCalledTimes(1);
});

it('the taste summary uses actual Loved choices and does not invent one for a lukewarm set', () => {
  const tea = { bev: { categoryId: 'tea', name: 'Tea' }, bucket: 'LOVED' } as RankedBev;
  const juice = { bev: { categoryId: 'juice', name: 'Juice' }, bucket: 'FINE' } as RankedBev;
  expect(tasteSummary([tea, juice])).toContain('You loved Tea.');
  expect(tasteSummary([juice])).toContain('first favorite');
  expect(tasteSummary([tea, { ...tea, bev: { ...tea.bev, name: 'Chai' } }, juice])).toContain('Tea stands out');
  expect(tasteSummary([tea, { ...juice, bucket: 'LOVED' }])).toContain('across 2 categories');
});
