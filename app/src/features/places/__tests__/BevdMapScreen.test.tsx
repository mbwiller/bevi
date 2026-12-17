// The Map tab against the FakeApi (BEV-22), drawn as the list of places: You and Friends, the
// nudge, the sheet a place opens, the empty states and arriving from a post's place line.

import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { Linking, Share } from 'react-native';
import { api } from '@/api/client';
import { applyBlock } from '@/api/hooks/safety';
import { keys } from '@/api/keys';
import * as position from '../position';
import * as reminders from '@/features/notifications/nearby/reminders';
import { controls } from '@/testing/fakeApi';
import { FRIEND, ME } from '@/testing/fakeApi/people';

import { BevdMapScreen } from '../BevdMapScreen';
import { ADD_LOCATIONS, ADD_THEM, MAP_EMPTY_ACTION, MAP_EMPTY_FRIENDS, MAP_EMPTY_TITLE } from '../copy';

const mockPush = jest.fn();
const mockSetParams = jest.fn();
let mockParams: { venue?: string; scope?: string; post?: string; nearby?: string } = {};
const mockRouter = { push: mockPush, setParams: mockSetParams, back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
}));

// FlashList's own jest setup (@shopify/flash-list/jestSetup): a 400 × 900 window of 100pt rows.
jest.mock('@shopify/flash-list/dist/recyclerview/utils/measureLayout', () => ({
  ...jest.requireActual('@shopify/flash-list/dist/recyclerview/utils/measureLayout'),
  measureParentSize: () => ({ x: 0, y: 0, width: 400, height: 900 }),
  measureFirstChildLayout: () => ({ x: 0, y: 0, width: 400, height: 900 }),
  measureItemLayout: () => ({ x: 0, y: 0, width: 100, height: 100 }),
}));

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(30000);
let client: QueryClient;

const HERE = { lat: 40.7762, lng: -73.9495 };

beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  mockParams = {};
  mockPush.mockClear();
  mockSetParams.mockClear();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

/**
 * Tags Bevs with places: two of mine at the first venue and the second, and one of a friend's at
 * the first. Returns the two venues.
 */
async function seedPlaces() {
  const [first, second] = (await api.venues.search({ query: '', near: HERE, limit: 2 })).map((m) => m.venue);
  controls.signInAs(FRIEND.handle);
  const theirs = (await api.rankings.listMine()).items[0]!;
  await api.rankings.setVenue(theirs.bev.id, first!.id);
  controls.signInAs(ME.handle);
  const [a, b] = (await api.rankings.listMine()).items;
  await api.rankings.setVenue(a!.bev.id, first!.id);
  await api.rankings.setVenue(b!.bev.id, second!.id);
  return { first: first!, second: second!, mine: [a!, b!] as const, theirs };
}

async function renderScreen() {
  await render(
    <QueryClientProvider client={client}>
      <BevdMapScreen />
    </QueryClientProvider>,
  );
}

it('with no places yet it says so, counts the Bevs that have none, and adds them without leaving the map', async () => {
  await renderScreen();
  expect(await screen.findByText(MAP_EMPTY_TITLE)).toBeTruthy();
  const ranked = (await api.rankings.listMine()).items.length;
  expect(await screen.findByText(`${ranked} of your Bevs have no location yet.`)).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: ADD_LOCATIONS }));
  expect(await screen.findByText(`1 of ${ranked}`)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it("with nothing Bev'd yet the empty map still leads to Bev'd", async () => {
  for (const r of (await api.rankings.listMine({ page: { limit: 50 } })).items) await api.rankings.removeRanking(r.bevId);
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: MAP_EMPTY_ACTION }));
  expect(mockPush).toHaveBeenCalledWith('/lists');
});

it('"Add them" on the line under the tabs opens the one-at-a-time sheet over the map', async () => {
  await seedPlaces();
  const ranked = (await api.rankings.listMine()).items.length;
  await renderScreen();
  const nudge = await screen.findByTestId('bevd-map-nudge');
  expect(within(nudge).getByText(ADD_THEM)).toBeTruthy();

  await fireEvent.press(nudge);
  expect(await screen.findByText(`1 of ${ranked - 2}`)).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it('keeps You and Friends separate and opens on You: a place per venue with how many Bevs you had there', async () => {
  const { first, second } = await seedPlaces();
  await renderScreen();

  expect(screen.getByText('You')).toBeTruthy();
  expect(screen.getByText('Friends')).toBeTruthy();
  expect(screen.queryByText('Everyone')).toBeNull();
  // The friend's Bev at the first place is not counted here.
  expect(await screen.findByRole('button', { name: new RegExp(`^${first.name}, 1 Bev ·`) })).toBeTruthy();
  expect(screen.getByRole('button', { name: new RegExp(`^${second.name}, 1 Bev ·`) })).toBeTruthy();
});

it('Friends shows only the places of people you follow, and You brings yours back', async () => {
  const { first, second } = await seedPlaces();
  await renderScreen();
  await screen.findByRole('button', { name: new RegExp(`^${second.name}`) });

  await fireEvent.press(screen.getByText('Friends'));
  await waitFor(() => expect(screen.queryByRole('button', { name: new RegExp(`^${second.name}`) })).toBeNull());
  expect(await screen.findByRole('button', { name: new RegExp(`^${first.name}, 1 Bev ·`) })).toBeTruthy();

  await fireEvent.press(screen.getByText('You'));
  expect(await screen.findByRole('button', { name: new RegExp(`^${second.name}, 1 Bev ·`) })).toBeTruthy();
  expect(await screen.findByRole('button', { name: new RegExp(`^${first.name}, 1 Bev ·`) })).toBeTruthy();
});

it('Friends with nothing to show does not send you to your own list', async () => {
  const [a] = (await api.rankings.listMine()).items;
  const [here] = (await api.venues.search({ query: '', near: HERE, limit: 1 })).map((m) => m.venue);
  await api.rankings.setVenue(a!.bev.id, here!.id);
  await renderScreen();
  await screen.findByRole('button', { name: new RegExp(`^${here!.name}`) });

  await fireEvent.press(screen.getByText('Friends'));
  expect(await screen.findByText(MAP_EMPTY_FRIENDS)).toBeTruthy();
  expect(screen.queryByRole('button', { name: MAP_EMPTY_ACTION })).toBeNull();
});

it('a place opens what was had there: whose, which Bev, and the Bev opens from it', async () => {
  const { first, mine, theirs } = await seedPlaces();
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${first.name}`) }));

  // You: only what you had there.
  const sheet = await screen.findByTestId('sheet');
  expect(await within(sheet).findByText(mine[0].bev.name)).toBeTruthy();
  expect(within(sheet).getByText(/^You · /)).toBeTruthy();
  expect(within(sheet).queryByText(theirs.bev.name)).toBeNull();

  // The Bev opens once the sheet has closed, not in the same tick: iOS is still dismissing the Modal then.
  const opened = { pathname: '/bev/[id]', params: { id: mine[0].bev.id } };
  await fireEvent.press(within(sheet).getByText(mine[0].bev.name));
  expect(mockPush).not.toHaveBeenCalledWith(opened);
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(opened), { timeout: 3000 });
});

it('under Friends a place opens what the people you follow had there', async () => {
  const { first, second, mine, theirs } = await seedPlaces();
  await renderScreen();
  await screen.findByRole('button', { name: new RegExp(`^${second.name}`) });
  await fireEvent.press(screen.getByText('Friends'));
  await waitFor(() => expect(screen.queryByRole('button', { name: new RegExp(`^${second.name}`) })).toBeNull());
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${first.name}, 1 Bev ·`) }));

  const sheet = await screen.findByTestId('sheet');
  expect(await within(sheet).findByText(theirs.bev.name)).toBeTruthy();
  expect(within(sheet).getByText(/^Friend · /)).toBeTruthy();
  expect(within(sheet).queryByText(mine[0].bev.name)).toBeNull();
});

it('arriving from a post (?venue=) opens on that place and forgets the param', async () => {
  const { second, mine } = await seedPlaces();
  mockParams = { venue: second.id };
  await renderScreen();

  const sheet = await screen.findByTestId('sheet');
  expect(await within(sheet).findByText(mine[1].bev.name)).toBeTruthy();
  expect(mockSetParams).toHaveBeenCalledWith({ venue: undefined, scope: undefined });
});

it("arriving from a friend's post (?venue=&scope=friends) opens Friends on that place", async () => {
  const { first, theirs } = await seedPlaces();
  mockParams = { venue: first.id, scope: 'friends' };
  await renderScreen();

  const sheet = await screen.findByTestId('sheet');
  expect(await within(sheet).findByText(theirs.bev.name)).toBeTruthy();
  expect(mockSetParams).toHaveBeenCalledWith({ venue: undefined, scope: undefined });
});

it('the nudge goes once every Bev has a place', async () => {
  const [here] = (await api.venues.search({ query: '', near: HERE, limit: 1 })).map((m) => m.venue);
  for (const r of (await api.rankings.listMine({ page: { limit: 100 } })).items)
    await api.rankings.setVenue(r.bev.id, here!.id);
  await renderScreen();
  await screen.findByRole('button', { name: new RegExp(`^${here!.name}`) });
  expect(screen.queryByTestId('bevd-map-nudge')).toBeNull();
});

it('a failed load can be retried', async () => {
  await seedPlaces();
  controls.failNext('network', 'venues.bevdMap');
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: /try again|retry/i }));
  expect(await screen.findAllByRole('button', { name: / Bevs? / })).not.toHaveLength(0);
});

it('opens directions at this branch, its website and a shareable Google Maps link without the viewer location', async () => {
  const { first } = await seedPlaces();
  const links = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  const locate = jest.spyOn(position, 'currentPosition');
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp('^' + first.name) }));
  await fireEvent.press(await screen.findByLabelText('Directions in Google Maps'));
  expect(links).toHaveBeenCalledWith('https://www.google.com/maps/dir/?api=1&destination=40.7762%2C-73.9495');
  await fireEvent.press(screen.getByLabelText('Website'));
  expect(links).toHaveBeenCalledWith(first.website);
  await fireEvent.press(screen.getByLabelText('Google Maps'));
  await fireEvent.press(screen.getByLabelText('Share place'));
  expect(share).toHaveBeenCalledWith({ url: links.mock.calls[2]![0] });
  expect(decodeURIComponent(links.mock.calls[2]![0])).toContain(first.address);
  expect(locate).not.toHaveBeenCalled();
  links.mockRejectedValueOnce(new Error('failed'));
  await fireEvent.press(screen.getByLabelText('Directions in Google Maps'));
  expect(await screen.findByText(/Couldn't open this link/)).toBeTruthy();
});

it('opens an occasion at its original branch even with no current ranking pin', async () => {
  const [mine] = (await api.rankings.listMine()).items;
  const venue = (await api.venues.search({ query: 'Lexington Deli' }))[0]!.venue;
  const record = await api.tastings!.log({ bevId: mine!.bev.id, venueId: venue.id, requestId: 'historical-place' });
  mockParams = { venue: venue.id, post: record.id, scope: 'mine' };
  await renderScreen();
  const sheet = within(await screen.findByTestId('sheet'));
  expect(await sheet.findByText('From this post')).toBeTruthy();
  expect(sheet.getByText(venue.name)).toBeTruthy();
  expect(sheet.getByText(mine!.bev.name)).toBeTruthy();
  expect(sheet.queryByText('Website')).toBeNull();
  expect(sheet.queryByText(/Nothing to show/)).toBeNull();
  expect(sheet.getByLabelText('Directions in Google Maps')).toBeTruthy();
  expect((await api.venues.bevdMap()).length).toBe(0);
});

it('does not trust a mismatched or stale post link as a source of place details', async () => {
  const [mine] = (await api.rankings.listMine()).items;
  const venue = (await api.venues.search({ query: 'Lexington Deli' }))[0]!.venue;
  const record = await api.tastings!.log({ bevId: mine!.bev.id, venueId: venue.id, requestId: 'wrong-place' });
  mockParams = { venue: 'wrong-id', post: record.id, scope: 'mine' };
  await renderScreen();
  const sheet = within(await screen.findByTestId('sheet'));
  expect(await sheet.findByText(/Nothing to show/)).toBeTruthy();
  expect(sheet.queryByLabelText('Directions in Google Maps')).toBeNull();
  expect(sheet.queryByText(venue.name)).toBeNull();
});

it('filters current places by address, switches to the accessible list and opens the same branch', async () => {
  const { first, second } = await seedPlaces();
  await renderScreen();
  await fireEvent.changeText(await screen.findByPlaceholderText('Search these places'), first.address!);
  await waitFor(() => expect(screen.queryByRole('button', { name: new RegExp('^' + second.name) })).toBeNull());
  await fireEvent.press(screen.getByLabelText('Show place list'));
  const list = within(await screen.findByTestId('bevd-place-list'));
  await fireEvent.press(await list.findByText(first.name));
  expect(await screen.findByLabelText('Directions in Google Maps')).toBeTruthy();
});

it('Discover finds a branch, fetches its drink states together and saves from the sheet', async () => {
  const search = jest.spyOn(api.venues, 'search');
  const states = jest.spyOn(api.bevs, 'getViewerStates');
  const save = jest.spyOn(api.wantToTry, 'add');
  await renderScreen();
  await fireEvent.press(screen.getByText('Discover'));
  await fireEvent.changeText(await screen.findByPlaceholderText('Search name or address'), 'Yorkville Coffee');
  await waitFor(() => expect(search).toHaveBeenCalledWith(expect.objectContaining({ query: 'Yorkville Coffee' })));
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Lexington Deli/ })).toBeNull());
  await fireEvent.press(await screen.findByRole('button', { name: /^Yorkville Coffee Works/ }));
  const sheet = within(await screen.findByTestId('sheet'));
  expect(await sheet.findByText('Drinks listed on Bevi')).toBeTruthy();
  const venue = await api.venues.get('venue-1');
  expect(await sheet.findByText(venue.bevs[0]!.name)).toBeTruthy();
  expect(sheet.queryByText(/Nothing to show/)).toBeNull();
  const saves = await sheet.findAllByLabelText('Save to Want to Try');
  expect(states).toHaveBeenCalledWith(venue.bevs.map((b) => b.id).sort(), expect.anything());
  await fireEvent.press(saves[0]!);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(await sheet.findAllByLabelText('Saved to Want to Try')).not.toHaveLength(0);
});

it('panning does not start a new directory search until Search this area is pressed', async () => {
  const search = jest.spyOn(api.venues, 'search');
  await renderScreen();
  await fireEvent.press(screen.getByText('Discover'));
  await screen.findByRole('button', { name: /^Yorkville Coffee Works/ });
  const calls = search.mock.calls.length;
  await fireEvent(screen.getByTestId('bevd-map'), 'regionChangeComplete', {
    latitude: 41,
    longitude: -74,
    latitudeDelta: 0.02,
    longitudeDelta: 0.02,
  });
  expect(search).toHaveBeenCalledTimes(calls);
  await fireEvent.press(await screen.findByLabelText('Search this area'));
  await waitFor(() => expect(search).toHaveBeenCalledWith({ query: '', near: { lat: 41, lng: -74 } }));
  expect(await screen.findByText(/No matches here/)).toBeTruthy();
  expect(screen.getByTestId('bevd-map')).toBeTruthy();
});

it('opens a nearby reminder on the current café list with distances and directions', async () => {
  mockParams = { nearby: '1' };
  const lookup = jest.spyOn(reminders, 'reminderPosition').mockResolvedValue(HERE);
  const matches = await api.venues.search({ query: '', near: HERE });
  jest.spyOn(api.venues, 'search').mockResolvedValue(
    matches.map((row) => ({ ...row, venue: { ...row.venue, hoursKnown: false } })),
  );
  await renderScreen();
  const cafe = await screen.findByRole('button', { name: /^Yorkville Coffee Works/ });
  expect(lookup).toHaveBeenCalledTimes(1);
  expect(mockSetParams).toHaveBeenCalledWith({ nearby: undefined });
  expect(screen.getByLabelText('Show map')).toBeTruthy();
  expect(screen.queryByText('Lexington Deli')).toBeNull();
  await fireEvent.press(cafe);
  expect(await screen.findByRole('button', { name: /Directions/ })).toBeTruthy();
});

it('a stale reminder never asks for permission when location is unavailable', async () => {
  mockParams = { nearby: '1' };
  jest.spyOn(reminders, 'reminderPosition').mockResolvedValue(null);
  const ask = jest.spyOn(position, 'currentPosition');
  const search = jest.spyOn(api.venues, 'search');
  await renderScreen();
  expect(await screen.findByText(/Couldn’t check what’s nearby/)).toBeTruthy();
  expect(ask).not.toHaveBeenCalled();
  expect(search).not.toHaveBeenCalled();
});

it('locates only on request, handles denial and lets the user retry', async () => {
  const locate = jest
    .spyOn(position, 'currentPosition')
    .mockResolvedValueOnce({ kind: 'denied' })
    .mockResolvedValueOnce({ kind: 'ok', position: HERE });
  await renderScreen();
  await fireEvent.press(screen.getByText('Discover'));
  expect(locate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Use my location'));
  expect(await screen.findByText(/Location is off/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Use my location'));
  expect(await screen.findByLabelText('You are here')).toBeTruthy();
  expect(screen.queryByText(/Location is off/)).toBeNull();
  await fireEvent.press(screen.getByLabelText('Show place list'));
  expect(await screen.findByText(/^50 ft ·/)).toBeTruthy();
});

it('drops cached friends and Discover visits on a block, preserving the private map', async () => {
  const { first } = await seedPlaces();
  const friends = keys.venues.bevdMap('friends');
  const combined = keys.venues.bevdAt(first.id, 'all');
  const mine = keys.venues.bevdMap('mine');
  const social = await api.venues.bevdMap({ scope: 'friends' });
  client.setQueryData(friends, social);
  client.setQueryData(combined, await api.venues.bevdAt(first.id, { scope: 'all' }));
  client.setQueryData(mine, await api.venues.bevdMap({ scope: 'mine' }));
  applyBlock(client, social[0]!.people[0]!.id);
  expect(client.getQueryData(friends)).toBeUndefined();
  expect(client.getQueryData(combined)).toBeUndefined();
  expect(client.getQueryData(mine)).toHaveLength(2);
});

it('opens the named drink behind a personalized pin, retaining a saved bookmark and the same estimate',async()=>{
  const venue=await api.venues.get('venue-1');
  const bev=venue.bevs[0]!;
  if ((await api.bevs.get(bev.id)).myRanking) await api.rankings.removeRanking(bev.id);
  await api.wantToTry.add(bev.id);
  const drink={bevId:bev.id,name:bev.name,brand:bev.brand};
  jest.spyOn(api.venues,'highlights').mockImplementation(async ids=>ids.includes(venue.venue.id)?[{
    venueId:venue.venue.id,savedCount:1,saved:[drink],friendCount:1,friendFavorite:drink,prediction:{...drink,score:9.16,confidence:0.7},
  }]:[]);
  await renderScreen();
  await fireEvent.press(screen.getByText('Discover'));
  await fireEvent.changeText(await screen.findByPlaceholderText('Search name or address'),'Yorkville Coffee');
  await fireEvent.press(await screen.findByRole('button',{name:/^Yorkville Coffee Works.*1 saved.*1 friend loved a drink here.*You might rate/}));
  const sheet=within(await screen.findByTestId('sheet'));
  await sheet.findByText('Drinks listed on Bevi');
  expect(await sheet.findByLabelText('Predicted score 9.2')).toBeTruthy();
  expect(await sheet.findByText('Saved · Friend favorite')).toBeTruthy();
  expect((await sheet.findAllByLabelText('Saved to Want to Try')).length).toBeGreaterThan(0);
  expect(sheet.getAllByText(bev.name)).toHaveLength(1);
  await fireEvent.press(sheet.getByText(bev.name));
  await waitFor(()=>expect(mockPush).toHaveBeenCalledWith({pathname:'/bev/[id]',params:{id:bev.id}}));
});

it('an unavailable signal service leaves a working place and directions',async()=>{
  const read=jest.spyOn(api.venues,'highlights').mockRejectedValue(new Error('Unavailable'));
  await renderScreen();
  await fireEvent.press(screen.getByText('Discover'));
  await fireEvent.press(await screen.findByRole('button',{name:/^Yorkville Coffee Works/}));
  await waitFor(()=>expect(read).toHaveBeenCalled());
  await screen.findByLabelText('Directions in Google Maps');
  expect(screen.queryByText('Predicted drink score')).toBeNull();
});

it('a saved reminder opens only the freshly matched menu and names the drink even when pin enrichment fails', async () => {
  mockParams = { nearby: 'saved' };
  const { venue, bevs } = await api.venues.get('venue-1');
  const drink = bevs[0]!;
  if ((await api.bevs.get(drink.id)).myRanking) await api.rankings.removeRanking(drink.id);
  await api.wantToTry.add(drink.id);
  const lookup = jest.spyOn(reminders, 'savedReminder').mockResolvedValue({
    here: HERE,
    matches: [
      {
        venue,
        distanceMeters: 0,
        savedCount: 1,
        saved: [{ bevId: drink.id, name: drink.name, brand: drink.brand }],
      },
    ],
  });
  const search = jest.spyOn(api.venues, 'search');
  const inView = jest.spyOn(api.venues, 'inView');
  const locate = jest.spyOn(position, 'currentPosition');
  jest.spyOn(api.venues, 'highlights').mockRejectedValue(new Error('offline'));
  await renderScreen();
  const cafe = await screen.findByRole('button', { name: /^Yorkville Coffee Works.*1 saved/ });
  expect(cafe.props.accessibilityLabel).toContain(drink.name);
  expect(lookup).toHaveBeenCalledWith((await api.profile.getMe()).id);
  expect(mockSetParams).toHaveBeenCalledWith({ nearby: undefined });
  expect(search).not.toHaveBeenCalled();
  expect(inView).not.toHaveBeenCalled();
  expect(locate).not.toHaveBeenCalled();
  expect(screen.queryByText('Lexington Deli')).toBeNull();
  await fireEvent.press(cafe);
  const sheet = within(await screen.findByTestId('sheet'));
  expect(await sheet.findByLabelText('Directions in Google Maps')).toBeTruthy();
  await fireEvent.press(await sheet.findByText(drink.name));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/bev/[id]', params: { id: drink.id } }));
});

it('drops stale matches after a bookmark reset, and typing leaves the saved-only view', async () => {
  mockParams = { nearby: 'saved' };
  const { venue, bevs } = await api.venues.get('venue-1');
  const drink = bevs[0]!;
  const lookup = jest
    .spyOn(reminders, 'savedReminder')
    .mockResolvedValueOnce({
      here: HERE,
      matches: [
        { venue, distanceMeters: 0, savedCount: 1, saved: [{ bevId: drink.id, name: drink.name, brand: drink.brand }] },
      ],
    })
    .mockResolvedValue({ here: HERE, matches: [] });
  const search = jest.spyOn(api.venues, 'search');
  await renderScreen();
  expect(await screen.findByRole('button', { name: /^Yorkville Coffee Works.*1 saved/ })).toBeTruthy();
  await act(async () => {
    await client.resetQueries({ queryKey: keys.venues.highlightsAll });
  });
  expect(await screen.findByText(/No drinks from your Want to Try list/)).toBeTruthy();
  expect(lookup).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(venue.name)).toBeNull();
  expect(search).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByPlaceholderText('Search name or address'), 'Lexington Deli');
  expect(await screen.findByRole('button', { name: /^Lexington Deli/ })).toBeTruthy();
  expect(lookup).toHaveBeenCalledTimes(2);
});

it('a saved link with expired consent never falls through to generic places or asks for permission', async () => {
  mockParams = { nearby: 'saved' };
  const locate = jest.spyOn(position, 'currentPosition');
  const search = jest.spyOn(api.venues, 'search');
  const generic = jest.spyOn(reminders, 'reminderPosition');
  jest.spyOn(reminders, 'savedReminder').mockResolvedValue(null);
  await renderScreen();
  expect(await screen.findByText(/Couldn’t check nearby saved drinks/)).toBeTruthy();
  expect(locate).not.toHaveBeenCalled();
  expect(generic).not.toHaveBeenCalled();
  expect(search).not.toHaveBeenCalled();
});

it('lets a delayed location check retry the same saved-only request', async () => {
  mockParams = { nearby: 'saved' };
  const lookup = jest
    .spyOn(reminders, 'savedReminder')
    .mockResolvedValueOnce(null)
    .mockResolvedValue({ here: HERE, matches: [] });
  const search = jest.spyOn(api.venues, 'search');
  const locate = jest.spyOn(position, 'currentPosition');
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: 'Check again' }));
  expect(await screen.findByText(/No drinks from your Want to Try list/)).toBeTruthy();
  expect(lookup).toHaveBeenCalledTimes(2);
  expect(search).not.toHaveBeenCalled();
  expect(locate).not.toHaveBeenCalled();
});

it('retries a failed saved lookup without broadening the search', async () => {
  mockParams = { nearby: 'saved' };
  const lookup = jest
    .spyOn(reminders, 'savedReminder')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ here: HERE, matches: [] });
  const search = jest.spyOn(api.venues, 'search');
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: /try again|retry/i }));
  expect(await screen.findByText(/No drinks from your Want to Try list/)).toBeTruthy();
  expect(lookup).toHaveBeenCalledTimes(2);
  expect(search).not.toHaveBeenCalled();
});

it('does not queue an offline saved reminder until a later connection', async () => {
  mockParams = { nearby: 'saved' };
  const lookup = jest.spyOn(reminders, 'savedReminder').mockRejectedValue(new Error('offline'));
  client.setQueryData(keys.me(), await api.profile.getMe());
  onlineManager.setOnline(false);
  try {
    await renderScreen();
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeTruthy();
    expect(lookup).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('You'));
  } finally {
    await act(async () => onlineManager.setOnline(true));
  }
  expect(lookup).toHaveBeenCalledTimes(1);
});
