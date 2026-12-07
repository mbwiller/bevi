import { render } from '@testing-library/react-native';

import { Shimmer } from '../BevImage';

let mockReduced = false;
let mockStyle: () => { opacity: number };
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduced,
  useAnimatedStyle: (worklet: () => { opacity: number }) => { mockStyle = worklet; return worklet(); },
  withTiming: jest.fn((to: number) => to),
  withRepeat: jest.fn((to: number) => to),
  cancelAnimation: jest.fn(),
}));
const { withRepeat, cancelAnimation } = jest.requireMock('react-native-reanimated') as {
  withRepeat: jest.Mock; cancelAnimation: jest.Mock;
};
beforeEach(() => { mockReduced = false; withRepeat.mockClear(); cancelAnimation.mockClear(); });

it('holds the waiting veil still under Reduce Motion', async () => {
  mockReduced = true;
  await render(<Shimmer />);
  expect(withRepeat).not.toHaveBeenCalled();
  expect(mockStyle()).toEqual({ opacity: 0.3 });
});

it('cancels the waiting animation when removed', async () => {
  const { unmount } = await render(<Shimmer />);
  expect(withRepeat).toHaveBeenCalledWith(1, -1, true);
  await unmount();
  expect(cancelAnimation).toHaveBeenCalledTimes(1);
});
