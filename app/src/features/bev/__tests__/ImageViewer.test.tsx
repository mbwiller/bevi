import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { renderRouter, screen as routerScreen } from 'expo-router/testing-library';
import { Dimensions, StyleSheet } from 'react-native';
import { type GestureTouchEvent, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import ImageScreen from '@/app/image/[url]';
import { radius, spacing } from '@/theme';

import { ImageViewer, openingTransform } from '../ImageViewer';
import * as imageOrigin from '../imageOrigin';
import { openingFrom, takeImageOrigin, windowRect } from '../imageOrigin';

const URL = 'https://example.test/photo.jpg';
const { width: WIDTH, height: HEIGHT } = Dimensions.get('window');

// The pan takes hold once the finger has moved past its slop, as on a device.
const swipe = (translationY: number, velocityY = 0, end: typeof State.END | typeof State.CANCELLED = State.END) =>
  act(() =>
    fireGestureHandler(getByGestureTestId('image-viewer-pan'), [
      { state: State.BEGAN, translationX: 0, translationY: 0 },
      { state: State.ACTIVE, translationX: 0, translationY: Math.sign(translationY) * 8, velocityX: 0, velocityY },
      { state: State.ACTIVE, translationX: 0, translationY, velocityX: 0, velocityY },
      { state: end, translationX: 0, translationY, velocityX: 0, velocityY },
    ]),
  );

it('shows the picture with a Close button that leaves', async () => {
  const onClose = jest.fn();
  await render(<ImageViewer url={URL} onClose={onClose} />);
  expect(screen.getByLabelText('Full-screen image')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('says so when there is no picture to show', async () => {
  await render(<ImageViewer url={null} onClose={jest.fn()} />);
  expect(screen.getByText('Image not available')).toBeTruthy();
});

describe('swiping down (T-26)', () => {
  it('leaves once dragged far enough down the screen', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await swipe(HEIGHT * 0.3);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves on a quick flick, however short', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await swipe(30, 1500);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays for a small slow drag: it springs back', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await swipe(40);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Full-screen image')).toBeTruthy();
  });

  it('stays when a long drag ends in a flick back up (a change of mind)', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await swipe(HEIGHT * 0.3, -1500);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays when pulled up, and when the drag is cancelled', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await swipe(-HEIGHT * 0.5, -2000);
    await swipe(HEIGHT * 0.5, 0, State.CANCELLED);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves once, however many times it is asked', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await swipe(HEIGHT * 0.5, 2000);
    await swipe(HEIGHT * 0.5, 2000);
    await fireEvent.press(screen.getByRole('button', { name: 'Close', hidden: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('the frame a picture opens from', () => {
  it('reads a view that can say where it is, and nothing else', () => {
    expect(windowRect({ getBoundingClientRect: () => ({ x: 10, y: 20, width: 155, height: 155 }) })).toEqual({ x: 10, y: 20, width: 155, height: 155 });
    expect(windowRect(null)).toBeNull();
    expect(windowRect({})).toBeNull();
    // Not laid out yet.
    expect(windowRect({ getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, height: 0 }) })).toBeNull();
  });

  it('is handed to the next viewer once', () => {
    openingFrom({ getBoundingClientRect: () => ({ x: 1, y: 2, width: 3, height: 4 }) });
    expect(takeImageOrigin()).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    expect(takeImageOrigin()).toBeNull();
  });

  it('is taken by a viewer as it opens, so a later one does not grow from a stale place', async () => {
    openingFrom({ getBoundingClientRect: () => ({ x: 1, y: 2, width: 3, height: 4 }) });
    await render(<ImageViewer url={URL} onClose={jest.fn()} />);
    expect(takeImageOrigin()).toBeNull();
  });
});

describe('a profile photo, round (T-29)', () => {
  it('is drawn as a circle that fills the screen across, cropped to fit', async () => {
    await render(<ImageViewer url={URL} onClose={jest.fn()} round />);
    const photo = screen.getByLabelText('Profile photo');
    expect(photo.props.contentFit ?? photo.props.resizeMode).toBe('cover');
    expect(screen.queryByLabelText('Full-screen image')).toBeNull();
    const frame = StyleSheet.flatten(screen.getByTestId('image-viewer-picture').props.style);
    // No body frame can be read in jest: the diameter is the window's smaller side, inside the body's padding.
    const side = Math.min(WIDTH, HEIGHT) - 2 * spacing.gutter;
    expect(frame).toMatchObject({ width: side, height: side, borderRadius: radius.pill, overflow: 'hidden', alignSelf: 'center' });
  });

  it('takes its diameter from the measured body: the smaller side, inside the padding', async () => {
    const spy = jest.spyOn(imageOrigin, 'windowRect').mockReturnValue({ x: 0, y: 100, width: 390, height: 600 });
    await render(<ImageViewer url={URL} onClose={jest.fn()} round />);
    const frame = StyleSheet.flatten(screen.getByTestId('image-viewer-picture').props.style);
    expect(frame).toMatchObject({ width: 390 - 2 * spacing.gutter, height: 390 - 2 * spacing.gutter });
    spy.mockRestore();
  });

  it('without round, the picture is the rectangle, fitted whole, as before', async () => {
    await render(<ImageViewer url={URL} onClose={jest.fn()} />);
    expect(screen.getByLabelText('Full-screen image').props.contentFit ?? screen.getByLabelText('Full-screen image').props.resizeMode).toBe('contain');
    expect(screen.queryByLabelText('Profile photo')).toBeNull();
    const frame = StyleSheet.flatten(screen.getByTestId('image-viewer-picture').props.style);
    expect(frame.borderRadius).toBeUndefined();
    expect(frame.flex).toBe(1);
  });

  it('closes once with the Close button', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} round />);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close', hidden: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes once with a swipe down, and springs back from a small one', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} round />);
    await swipe(40);
    expect(onClose).not.toHaveBeenCalled();
    await swipe(HEIGHT * 0.3);
    await swipe(HEIGHT * 0.3);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('starts exactly over the avatar: centred on it, scaled to its width against the diameter', () => {
    const avatar = { x: 145, y: 120, width: 100, height: 100 };
    const body = { x: 0, y: 100, width: 390, height: 600 };
    const d = 390 - 2 * spacing.gutter;
    const from = openingTransform(avatar, body, true);
    expect(from).toEqual({ x: 195 - 195, y: 170 - 400, scale: 100 / d });
    // At open = 0 the circle's diameter is the avatar's, and its centre the avatar's.
    expect(d * from.scale).toBeCloseTo(avatar.width);
    expect(body.x + body.width / 2 + from.x).toBe(avatar.x + avatar.width / 2);
    expect(body.y + body.height / 2 + from.y).toBe(avatar.y + avatar.height / 2);
  });

  it('the rectangle starts as it always has: scaled against the whole body width', () => {
    const tile = { x: 10, y: 200, width: 155, height: 155 };
    const body = { x: 0, y: 100, width: 390, height: 600 };
    expect(openingTransform(tile, body, false)).toEqual({
      x: tile.x + tile.width / 2 - (body.x + body.width / 2),
      y: tile.y + tile.height / 2 - (body.y + body.height / 2),
      scale: tile.width / body.width,
    });
  });

  it('a photo that fails to load says so, and Close still leaves once', async () => {
    openingFrom({ getBoundingClientRect: () => ({ x: 145, y: 120, width: 100, height: 100 }) });
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} round />);
    await fireEvent(screen.getByLabelText('Profile photo'), 'error', { nativeEvent: { error: 'failed' } });
    expect(screen.getByText('Image not available')).toBeTruthy();
    expect(screen.queryByLabelText('Profile photo')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('still says so when there is no picture to show', async () => {
    await render(<ImageViewer url={null} onClose={jest.fn()} round />);
    expect(screen.getByText('Image not available')).toBeTruthy();
  });
});

describe('the route\'s shape', () => {
  const open = (query: string) =>
    renderRouter({ 'image/[url]': ImageScreen }, { initialUrl: `/image/${encodeURIComponent(URL)}${query}` });

  it('shape=circle opens the round viewer', async () => {
    await open('?shape=circle');
    expect(await routerScreen.findByLabelText('Profile photo')).toBeTruthy();
    expect(routerScreen.queryByLabelText('Full-screen image')).toBeNull();
  });

  it.each(['', '?shape=square', '?shape=Circle'])('%p opens the rectangle', async (query) => {
    await open(query);
    expect(await routerScreen.findByLabelText('Full-screen image')).toBeTruthy();
    expect(routerScreen.queryByLabelText('Profile photo')).toBeNull();
  });
});

describe('zooming, and tapping off the picture', () => {
  // The body is laid out 400×800, so the picture's box is that inside its padding.
  const layOut = () => fireEvent(screen.getByTestId('image-viewer-body'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
  // A 400×400 photo, fitted to that box: a square band across its middle.
  const load = () => fireEvent(screen.getByLabelText('Full-screen image'), 'load', { nativeEvent: { source: { width: 400, height: 400 } } });
  const tapAt = (id: string, x: number, y: number) =>
    act(() =>
      fireGestureHandler(getByGestureTestId(id), [
        { state: State.BEGAN, x, y },
        { state: State.ACTIVE, x, y },
        { state: State.END, x, y },
      ]),
    );
  const pinch = (scale: number) =>
    act(() =>
      fireGestureHandler(getByGestureTestId('image-viewer-pinch'), [
        { state: State.BEGAN, scale: 1, focalX: 200, focalY: 400 },
        { state: State.ACTIVE, scale: 1, focalX: 200, focalY: 400 },
        { state: State.ACTIVE, scale, focalX: 200, focalY: 400 },
        { state: State.END, scale, focalX: 200, focalY: 400 },
      ]),
    );

  it('closes on a tap above or below the picture', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await layOut();
    await load();
    await tapAt('image-viewer-tap', 200, 60);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays on a tap on the picture itself', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await layOut();
    await load();
    await tapAt('image-viewer-tap', 200, 400);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('pinched in, the picture covers more of the screen, so a tap there no longer closes it', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await layOut();
    await load();
    await pinch(3);
    await tapAt('image-viewer-tap', 200, 60);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('zoomed, a drag down moves the picture instead of closing the viewer; fitted again, it closes', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await layOut();
    await load();
    await pinch(2);
    await swipe(HEIGHT * 0.5, 2000);
    expect(onClose).not.toHaveBeenCalled();
    // A double tap fits it again.
    await tapAt('image-viewer-double-tap', 200, 400);
    await swipe(HEIGHT * 0.5, 2000);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('zoomed, a tap in the margin around the picture still closes it (the picture is clipped to its box)', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await layOut();
    await load();
    await pinch(4);
    await tapAt('image-viewer-tap', 4, 4);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a tap or a double tap fails once a second finger is down, so a quick pinch neither closes nor zooms', async () => {
    await render(<ImageViewer url={URL} onClose={jest.fn()} />);
    for (const id of ['image-viewer-tap', 'image-viewer-double-tap']) {
      const onTouchesDown = getByGestureTestId(id).handlers.onTouchesDown!;
      const manager = { handlerTag: 1, fail: jest.fn(), activate: jest.fn(), begin: jest.fn(), end: jest.fn() };
      const touches = (numberOfTouches: number) => ({ numberOfTouches }) as unknown as GestureTouchEvent;
      onTouchesDown(touches(1), manager);
      expect(manager.fail).not.toHaveBeenCalled();
      onTouchesDown(touches(2), manager);
      expect(manager.fail).toHaveBeenCalledTimes(1);
    }
  });

  it('pinched out past fitted, it settles back to fitted', async () => {
    const onClose = jest.fn();
    await render(<ImageViewer url={URL} onClose={onClose} />);
    await layOut();
    await load();
    await pinch(0.5);
    await tapAt('image-viewer-tap', 200, 60);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Round, the body 400×800 holds a circle of diameter 400 - 2 × gutter, centred at (200, 400).
  describe('a round profile photo', () => {
    const r = (400 - 2 * spacing.gutter) / 2;
    // The first layout sets the diameter, which renders again; jest's reanimated mock makes new
    // shared values on every render (a device keeps them), so the box is laid out once more.
    const layOutRound = async () => {
      await layOut();
      await layOut();
    };

    it('stays on a tap on the circle, and closes on a tap off it, even in the corner of its square', async () => {
      const onClose = jest.fn();
      await render(<ImageViewer url={URL} onClose={onClose} round />);
      await layOutRound();
      await tapAt('image-viewer-tap', 200, 400);
      expect(onClose).not.toHaveBeenCalled();
      await tapAt('image-viewer-tap', 200 + r * 0.6, 400 + r * 0.6);
      expect(onClose).not.toHaveBeenCalled();
      await tapAt('image-viewer-tap', 200 + r * 0.8, 400 + r * 0.8);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('zoomed, it stays clipped to its circle: a tap off the circle still closes', async () => {
      const onClose = jest.fn();
      await render(<ImageViewer url={URL} onClose={onClose} round />);
      await layOutRound();
      await pinch(4);
      await tapAt('image-viewer-tap', 200, 400 - r - 20);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('zoomed by a double tap, a drag down moves the photo instead of closing; fitted again, it closes', async () => {
      const onClose = jest.fn();
      await render(<ImageViewer url={URL} onClose={onClose} round />);
      await layOutRound();
      await tapAt('image-viewer-double-tap', 200, 400);
      await swipe(HEIGHT * 0.5, 2000);
      expect(onClose).not.toHaveBeenCalled();
      await tapAt('image-viewer-double-tap', 200, 400);
      await swipe(HEIGHT * 0.5, 2000);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
