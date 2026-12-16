import { api } from '@/api/client';
import { controls, ME } from '@/testing/fakeApi';
import { focusRegion, moved } from '../mapCamera';
import { discoverPlaces, filterPlaces, groupPins, inRegion, matchingPost } from '../mapPlaces';
import { placeLinks } from '../placeLinks';
import { openPlace } from '../openPlace';

const branch = { name: 'Cup & Co. #2', address: '5 Main St', borough: null, lat: 42.1, lng: -71.3, website: null };
const area = focusRegion(branch);
beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
});

it('encodes exact coordinates for routing and distinguishes branches when searching', () => {
  const links = placeLinks(branch);
  expect(links.directions).toBe('https://www.google.com/maps/dir/?api=1&destination=42.1%2C-71.3');
  expect(links.listing).toContain('Cup%20%26%20Co.%20%232%2C%205%20Main%20St');
  expect(placeLinks({ ...branch, address: null }).listing).toContain('query=42.1%2C-71.3');
  expect(placeLinks({ ...branch, lat: 91 }).directions).toBeNull();
  expect(placeLinks({ ...branch, address: null, lng: NaN }).listing).toBeNull();
});
it.each([
  'javascript:alert(1)',
  'ftp://example.com',
  'https://foo bar',
  'https://name@example.com',
  'https://[',
  'example.org',
])('hides invalid site %s', (website) => {
  expect(placeLinks({ ...branch, website }).website).toBeNull();
});

it('groups crowded pins, preserves the selected pin, and keeps different branches separate in search', async () => {
  const [a, b] = (await api.venues.search({ near: branch, query: '' })).slice(0, 2);
  const first = { ...a!, venue: { ...a!.venue, ...branch, name: 'Café A' } };
  const second = { ...b!, venue: { ...b!.venue, ...branch, name: 'Café B' } };
  const pins = [first, second];
  expect(groupPins(pins, area, 385, null)[0]?.ids).toHaveLength(2);
  expect(groupPins(pins, area, 385, first.venue.id)).toHaveLength(2);
  expect(filterPlaces(pins, 'cafe B')).toEqual([second]);
  expect(discoverPlaces(pins, [first], area)).toHaveLength(2);
  expect(discoverPlaces(pins, [], focusRegion({ lat: 0, lng: 0 }))).toEqual([]);
  expect(moved(area, { ...area, latitude: area.latitude + 0.00001 })).toBe(false);
  expect(inRegion({ lat: 0, lng: -179.999 }, focusRegion({ lat: 0, lng: 179.999 }))).toBe(true);
});

it('only opens the original authorized branch and scope from a post', async () => {
  const [ranked] = (await api.rankings.listMine()).items;
  const tasting = await api.tastings!.log({ bevId: ranked!.bev.id, venueId: 'venue-2', requestId: 'post-link' });
  const post = await api.feed.getPost(tasting.id);
  const push = jest.fn();
  openPlace({ push }, post.venue, 'mine', post.id)!();
  expect(push).toHaveBeenCalledWith({ pathname: '/map', params: { venue: 'venue-2', scope: 'mine', post: post.id } });
  expect(matchingPost(post, 'venue-2', 'mine', post.actor.id)?.venue.id).toBe('venue-2');
  expect(matchingPost(post, 'venue-2', 'friends', post.actor.id)).toBeNull();
  expect(matchingPost(post, 'venue-3', 'mine', post.actor.id)).toBeNull();
  expect(matchingPost(null, 'venue-2', 'mine', post.actor.id)).toBeNull();
});
