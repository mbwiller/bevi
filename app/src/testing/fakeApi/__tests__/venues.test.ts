// The FakeApi's venues against its own fixtures (fixtures.ts, A-08). The
// conformance suite cannot assert any of this: it must pass against prod,
// which has no venues until the import runs. These are the cases pgTAP pins
// on the SQL side (supabase/tests/27_venues_read.test.sql), so the two
// implementations answer them the same way.
import { NYC_BOUNDS, type VenueFilters } from '@bevi/shared';

import { FakeApi } from '../FakeApi';
import { ME, MINOR } from '../people';

/** A Sunday, 12:00 in New York. */
const FIXED_NOW = new Date('2026-10-11T16:00:00Z');
const make = () => new FakeApi({ storage: null, latency: 0, now: () => FIXED_NOW });

const CITY = { south: NYC_BOUNDS.south, north: NYC_BOUNDS.north, west: NYC_BOUNDS.west, east: NYC_BOUNDS.east };

async function pinIds(api: FakeApi, filters?: VenueFilters): Promise<string[]> {
  return (await api.venues.inView({ bounds: CITY, zoom: 15, filters })).map((p) => p.venue.id);
}

async function asAdult(): Promise<FakeApi> {
  const api = make();
  await api.signIn({ username: ME.handle, password: ME.password });
  return api;
}

function asMinor(): FakeApi {
  const api = make();
  api.signInAs(MINOR.handle);
  return api;
}

describe('venues (FakeApi fixtures)', () => {
  it('a venue whose only Bev is alcoholic is a pin for an adult and nothing at all for a minor', async () => {
    const adult = await asAdult();
    expect(await pinIds(adult)).toContain('venue-6');
    expect((await adult.venues.get('venue-6')).bevs.length).toBe(1);
    expect(await adult.venues.neighborhoods()).toContain('Carnegie Hill');

    const minor = asMinor();
    expect(await pinIds(minor)).not.toContain('venue-6');
    await expect(minor.venues.get('venue-6')).rejects.toMatchObject({ code: 'not_found' });
    expect(await minor.venues.neighborhoods()).not.toContain('Carnegie Hill');
  });

  it('a hidden venue has no pin and is not_found, though it has an assortment', async () => {
    const api = await asAdult();
    expect(await pinIds(api)).not.toContain('venue-5');
    await expect(api.venues.get('venue-5')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('a venue with no assortment has no pin (D-13) and is not_found', async () => {
    const api = await asAdult();
    expect(await pinIds(api)).not.toContain('venue-4');
    await expect(api.venues.get('venue-4')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('an empty filter array is no filter, not "match nothing"', async () => {
    const api = await asAdult();
    const all = await pinIds(api);
    expect(all.length).toBeGreaterThan(0);
    expect(await pinIds(api, { kinds: [], neighborhoods: [], categoryIds: [], priceTiers: [] })).toEqual(all);
  });

  it('hoursKnown is true exactly when openNow is not null', async () => {
    const api = await asAdult();
    for (const pin of await api.venues.inView({ bounds: CITY, zoom: 15 })) {
      expect(pin.venue.hoursKnown).toBe(pin.openNow !== null);
    }
  });
});

describe('nearby saved menu matches', () => {
  const here = { lat: 40.77622, lng: -73.94954 };

  it('uses the exact saved menu, distance and viewer, dropping removed or ranked drinks', async () => {
    const api = await asAdult();
    api.emptyUser();
    await api.profile.updateMe({ onboarded: true });
    const coffee = (await api.venues.get('venue-1')).bevs[0]!;
    const list = () => api.venues.nearbySaved!(here);
    expect(await list()).toEqual([]);
    await api.wantToTry.add(coffee.id);
    expect(await list()).toEqual([
      expect.objectContaining({
        venue: expect.objectContaining({ id: 'venue-1' }),
        savedCount: 1,
        saved: [expect.objectContaining({ bevId: coffee.id, name: coffee.name })],
      }),
    ]);
    expect(await api.venues.nearbySaved!({ lat: 41, lng: -74 })).toEqual([]);
    await api.wantToTry.remove(coffee.id);
    expect(await list()).toEqual([]);
    await api.wantToTry.add(coffee.id);
    await api.rankings.submitRanking({
      bevId: coffee.id,
      bucket: 'LOVED',
      expectedBucketSize: 0,
      insertIndex: 0,
      comparisons: [],
    });
    expect(await list()).toEqual([]);
    await expect(api.venues.nearbySaved!({ lat: NaN, lng: -74 })).rejects.toMatchObject({ code: 'validation' });
  });
  it('omits known closed cafés, keeps unknown shop hours and excludes bars and hidden venues', async () => {
    const api = new FakeApi({ storage: null, latency: 0, now: () => new Date('2026-10-12T06:00:00Z') });
    api.signInAs(ME.handle);
    for (const id of ['venue-1', 'venue-2', 'venue-6']) {
      const drink = (await api.venues.get(id)).bevs[0]!;
      if ((await api.bevs.get(drink.id)).myRanking) await api.rankings.removeRanking(drink.id);
      await api.wantToTry.add(drink.id);
    }
    const list = () => api.venues.nearbySaved!(here);
    expect((await list()).map((row) => row.venue.id)).toEqual(['venue-2']);
    const watched = await api.venues.nearbySaved!(here, { forMonitoring: true });
    expect(watched.map((row) => row.venue.id).sort()).toEqual(['venue-1', 'venue-2', 'venue-3']);
    api.setAppConfig({ venueHighlightsEnabled: false });
    expect(await list()).toEqual([]);
  });
  it('never carries one account’s saved drink to the next account', async () => {
    const api = await asAdult();
    const drink = (await api.venues.get('venue-1')).bevs[0]!;
    if ((await api.bevs.get(drink.id)).myRanking) await api.rankings.removeRanking(drink.id);
    await api.wantToTry.add(drink.id);
    expect((await api.venues.nearbySaved!(here)).flatMap((r) => r.saved).some((b) => b.bevId === drink.id)).toBe(true);
    api.signInAs(MINOR.handle);
    await api.wantToTry.remove(drink.id);
    expect((await api.venues.nearbySaved!(here)).flatMap((r) => r.saved).some((b) => b.bevId === drink.id)).toBe(false);
    expect((await api.venues.nearbySaved!(here)).some((r) => r.venue.id === 'venue-6')).toBe(false);
  });
});
