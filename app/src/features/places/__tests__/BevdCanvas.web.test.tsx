/**
 * @jest-environment jsdom
 */
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '@/api/client';
import { controls, ME } from '@/testing/fakeApi';
import type { VenueMatch } from '@bevi/shared';
import { BevdCanvas } from '../BevdCanvas.web';

const mockSession = jest.fn();
jest.mock('@/features/map/config', () => ({ mapConfig: { ok: true, key: 'placeholder', mapId: 'example' } }));
jest.mock('@/features/map/googleMaps', () => ({
  attach: jest.fn(),
  detach: jest.fn(),
  getMapStatus: () => 'idle',
  subscribeMapStatus: () => () => {},
  loadMap: () => mockSession(),
}));

let pin: VenueMatch;
beforeEach(async () => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  pin = (await api.venues.search({ query: 'Yorkville Coffee' }))[0]!;
});

it('mounts a clickable branch, reports the settled viewport, and removes the marker and listeners', async () => {
  const markers: Marker[] = [];
  class Marker extends EventTarget {
    map: unknown;
    constructor(public options: { map: unknown; content: HTMLElement; title: string }) {
      super();
      this.map = options.map;
      markers.push(this);
    }
  }
  const listeners = new Map<string, () => void>();
  const map = {
    setOptions: jest.fn(),
    fitBounds: jest.fn(),
    getDiv: () => ({ clientWidth: 390 }),
    getBounds: () => ({ toJSON: () => ({ north: 41, south: 40, east: -73, west: -74 }) }),
    getMapCapabilities: () => ({ isAdvancedMarkersAvailable: true }),
    addListener: (name: string, action: () => void) => {
      listeners.set(name, action);
      return { remove: () => listeners.delete(name) };
    },
  };
  mockSession.mockResolvedValue({
    map,
    attribution: document.createElement('div'),
    marker: { AdvancedMarkerElement: Marker },
  });
  const onSelect = jest.fn(),
    onMove = jest.fn(),
    onClear = jest.fn();
  const tree = await render(
    <BevdCanvas pins={[pin]} scope="all" selectedId={null} onSelect={onSelect} onMove={onMove} onClear={onClear} />,
  );
  await waitFor(() => expect(markers).toHaveLength(1));
  expect(map.setOptions).toHaveBeenCalledWith(expect.objectContaining({ restriction: null }));
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  expect(markers[0]!.options.title).toContain(pin.venue.name);
  markers[0]!.dispatchEvent(new Event('gmp-click'));
  expect(onSelect).toHaveBeenCalledWith(pin.venue.id);
  await act(async () => listeners.get('idle')!());
  expect(onMove).toHaveBeenCalledWith({ latitude: 40.5, longitude: -73.5, latitudeDelta: 1, longitudeDelta: 1 });
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  expect(markers).toHaveLength(1);
  listeners.get('click')!();
  expect(onClear).toHaveBeenCalled();
  const drink = { bevId: 'coffee', name: '<b>Cold brew</b>', brand: null };
  const highlight = {
    venueId: pin.venue.id,
    prediction: { ...drink, score: 8.15, confidence: 0.7 },
    savedCount: 3,
    saved: [drink],
    friendCount: 2,
    friendFavorite: drink,
  };
  await tree.rerender(
    <BevdCanvas
      pins={[{ ...pin, highlight }]}
      scope="all"
      selectedId={null}
      onSelect={onSelect}
      onMove={onMove}
      onClear={onClear}
    />,
  );
  await waitFor(() => expect(markers).toHaveLength(2));
  expect(markers[0]!.map).toBeNull();
  expect(markers[1]!.options.content.textContent).toBe('~8.232');
  expect(markers[1]!.options.content.querySelectorAll('svg')).toHaveLength(2);
  expect(markers[1]!.options.content.querySelector('b')).toBeNull();
  expect(markers[1]!.options.title).toContain('You might rate <b>Cold brew</b> 8.2');
  markers[1]!.dispatchEvent(new Event('gmp-click'));
  expect(onSelect).toHaveBeenCalledTimes(2);
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  await tree.unmount();
  expect(markers[1]!.map).toBeNull();
  expect(markers[0]!.map).toBeNull();
  expect(listeners.size).toBe(0);
});

it('keeps a tappable list when Google cannot load', async () => {
  mockSession.mockRejectedValue(new Error('unavailable'));
  const onUnavailable = jest.fn();
  await render(
    <BevdCanvas
      pins={[pin]}
      scope="all"
      selectedId={null}
      onSelect={jest.fn()}
      onClear={jest.fn()}
      onUnavailable={onUnavailable}
    />,
  );
  expect(await screen.findByTestId('bevd-place-list')).toBeTruthy();
  expect(onUnavailable).toHaveBeenCalled();
});
