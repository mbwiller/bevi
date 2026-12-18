import type { BevdPin, BevdScope } from '@bevi/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { api } from '@/api/client';
import { bevdPinPeople } from '@/features/map/pinContent';
import { ME, controls } from '@/testing/fakeApi';
import { AppearanceProvider, useAppearance } from '@/theme';
import { APPEARANCE_KEY } from '@/theme/Appearance';

import { BevdCanvas } from '../BevdCanvas';
import { BevdCanvas as WebCanvas } from '../BevdCanvas.web';

let pin: BevdPin;
beforeEach(async () => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  const venue = (await api.venues.search({ query: 'yorkville' }))[0]!.venue;
  pin = { venue, bevCount: 4, mineCount: 0, latestAt: '2026-12-01T00:00:00Z', people: [
    { id: 'a', handle: 'anna', avatarUrl: 'https://example.test/anna.jpg' },
    { id: 'b', handle: 'ben', avatarUrl: null },
    { id: 'c', handle: 'cora', avatarUrl: null },
  ] };
});

it('the native Friends pin shows its latest person, preserves the count, and opens the venue', async () => {
  const onSelect = jest.fn();
  await render(<BevdCanvas pins={[pin]} scope="friends" selectedId={null} onSelect={onSelect} onClear={jest.fn()} />);
  expect(screen.getByLabelText('anna')).toBeTruthy();
  expect(screen.queryByText('A')).toBeNull();
  expect(screen.getByText('4')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /@anna$/ }));
  expect(onSelect).toHaveBeenCalledWith(pin.venue.id);
});

it('a missing photo uses the shared avatar initials', async () => {
  pin.people[0]!.avatarUrl = null;
  await render(<BevdCanvas pins={[pin]} scope="friends" selectedId={null} onSelect={jest.fn()} onClear={jest.fn()} />);
  expect(screen.getByText('A')).toBeTruthy();
  expect(screen.getByLabelText('anna')).toBeTruthy();
});

function PaletteControl() {
  const appearance = useAppearance();
  return (
    <Text onPress={() => appearance?.choose('matcha')} accessibilityRole="button">
      Switch to Matcha
    </Text>
  );
}

it('refreshes frozen native pin and cluster artwork across light palettes without resetting the camera', async () => {
  await AsyncStorage.setItem(APPEARANCE_KEY, 'chai');
  const onSelect = jest.fn();
  const onGroup = jest.fn();
  const pins = [pin, ...['near', 'next'].map((id) => ({ ...pin, venue: { ...pin.venue, id } }))];
  await render(
    <AppearanceProvider>
      <PaletteControl />
      <BevdCanvas pins={pins} scope="mine" selectedId={pin.venue.id}
        onSelect={onSelect} onGroup={onGroup} onClear={jest.fn()} />
    </AppearanceProvider>,
  );
  const canvas = screen.getByTestId('bevd-map');
  await fireEvent(canvas.parent!, 'layout', { nativeEvent: { layout: { width: 393 } } });
  const single = () => screen.getByRole('button', { name: new RegExp('^' + pin.venue.name) });
  const cluster = () => screen.getByLabelText('2 places, zoom in');
  const oldPin = single();
  const oldGroup = cluster();
  await fireEvent.press(screen.getByText('Switch to Matcha'));
  await AsyncStorage.removeItem(APPEARANCE_KEY);
  expect(Object.is(screen.getByTestId('bevd-map'), canvas)).toBe(true);
  expect(Object.is(single(), oldPin)).toBe(false);
  expect(Object.is(cluster(), oldGroup)).toBe(false);
  await fireEvent.press(single());
  await fireEvent.press(cluster());
  expect(onSelect).toHaveBeenCalledWith(pin.venue.id);
  expect(onGroup).toHaveBeenCalledWith(['near', 'next']);
});

it.each(['mine', 'all'] as BevdScope[])('native %s pins keep their place glyph, without people', async (scope) => {
  await render(<BevdCanvas pins={[pin]} scope={scope} selectedId={null} onSelect={jest.fn()} onClear={jest.fn()} />);
  expect(screen.queryByLabelText('anna')).toBeNull();
  expect(screen.getByText('4')).toBeTruthy();
  expect(screen.getByRole('button', { name: new RegExp(`^${pin.venue.name}`) }).props.accessibilityLabel).not.toContain('@anna');
});

it('the web Friends list shows up to three people and includes them in the row label', async () => {
  pin.people.push({ id: 'd', handle: 'dani', avatarUrl: null });
  const onSelect = jest.fn();
  await render(<WebCanvas pins={[pin]} scope="friends" selectedId={null} onSelect={onSelect} onClear={jest.fn()} />);
  expect(screen.getByLabelText('anna, ben, cora')).toBeTruthy();
  expect(screen.queryByLabelText('dani')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /@anna, @ben, @cora$/ }));
  expect(onSelect).toHaveBeenCalledWith(pin.venue.id);
});

it.each(['mine', 'all'] as BevdScope[])('the web %s list keeps the existing row without avatars', async (scope) => {
  await render(<WebCanvas pins={[pin]} scope={scope} selectedId={null} onSelect={jest.fn()} onClear={jest.fn()} />);
  expect(screen.queryByLabelText('anna, ben, cora')).toBeNull();
});

it('a persisted old pin with no people falls back to the place glyph', async () => {
  delete (pin as Partial<BevdPin>).people;
  expect(bevdPinPeople(pin, 'friends')).toEqual([]);
  await render(<BevdCanvas pins={[pin]} scope="friends" selectedId={null} onSelect={jest.fn()} onClear={jest.fn()} />);
  expect(screen.queryByLabelText('anna')).toBeNull();
  expect(screen.getByRole('button', { name: new RegExp(`^${pin.venue.name}`) })).toBeTruthy();
});

it('shows real drink estimates and counts on native pins, updates the marker, and falls back to a named web row', async () => {
  const drink = {bevId:'dr-1',name:'Iced matcha',brand:'Cup'};
  const highlight = {venueId:pin.venue.id,prediction:{...drink,score:9.17,confidence:0.8},friendCount:3,friendFavorite:drink,savedCount:2,saved:[drink]};
  const onSelect=jest.fn();
  const props={pins:[{...pin,highlight}],scope:'all' as const,selectedId:null,onSelect,onClear:jest.fn()};
  const view=await render(<BevdCanvas {...props}/>);
  expect(screen.getByText('~9.2')).toBeTruthy();
  expect(screen.getByText('2')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button',{name:/2 saved · 3 friends loved drinks here · You might rate Iced matcha 9.2/}));
  expect(onSelect).toHaveBeenCalledWith(pin.venue.id);
  await view.rerender(<BevdCanvas {...props} pins={[{...pin,highlight:{...highlight,prediction:null,savedCount:0,saved:[]}}]}/>);
  expect(screen.queryByText('~9.2')).toBeNull();
  expect(screen.queryByText('2')).toBeNull();
  expect(screen.getByText('3')).toBeTruthy();
  await view.rerender(<WebCanvas {...props}/>);
  expect(screen.getByText('2 saved · 3 friends loved drinks here · You might rate Iced matcha 9.2')).toBeTruthy();
});
