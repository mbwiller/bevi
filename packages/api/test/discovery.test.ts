import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogSuggestion } from '@bevi/shared';
import { createDiscoveryApi } from '../src/discovery';

const id = (i: number) => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
const venueId = id(1);
const bevId = id(2);
const near = { lat: 40.750463, lng: -73.980593 };
const report = { kind: 'barcode', bevId, barcode: '0049000000450' } as const;
const row = {
  source: 'menu',
  verified_at: '2026-01-01T00:00:00Z',
  distance_m: 213,
  open_now: true,
  saved: true,
  venue: {
    id: venueId,
    name: 'Test cafe',
    kind: 'craft',
    place_type: 'cafe',
    lat: 40.75,
    lng: -73.981,
    hours_known: true,
  },
  bev: { id: bevId, name: 'Tea', category_id: 'tea', bev_stats: { rating_count: 13, bayes_score: 7 } },
  friend_loves: 1,
  caffeine: 0,
};

function setup(data: unknown = [], error: unknown = null) {
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'viewer' } } });
  const abortSignal = vi.fn().mockResolvedValue({ data, error });
  const rpc = vi.fn().mockReturnValue({ data, error, abortSignal });
  const api = createDiscoveryApi({ rpc, auth: { getUser } } as unknown as SupabaseClient);
  return { api, rpc, abortSignal, getUser };
}

describe('discovery', () => {
  it('rounds before sending, bounds candidate IDs and uses one cancelable batch', async () => {
    const { api, rpc, abortSignal } = setup([row]);
    const signal = new AbortController().signal;
    const ids = Array.from({ length: 54 }, (_, i) => id(i + 2));
    expect(await api.nearby(near, ['bad', bevId, ...ids], signal)).toMatchObject([
      {
        venue: { id: venueId, placeType: 'cafe' },
        bev: { id: bevId, categoryId: 'tea', ratingCount: 13 },
        source: 'menu',
        verifiedAt: row.verified_at,
        distanceMeters: 213,
        friendLoves: 1,
        caffeine: 0,
        saved: true,
        openNow: true,
      },
    ]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('nearby_drink_picks', {
      p_lat: 40.75,
      p_lng: -73.981,
      p_candidate_ids: ids.slice(0, 50),
    });
    expect(abortSignal).toHaveBeenCalledWith(signal);
  });
  it('does not imply verification, social proof, hours or caffeine content when uncertain', async () => {
    const { api } = setup([
      { ...row, verified_at: 'invalid', friend_loves: -1, open_now: null, caffeine: 9 },
      { ...row, source: 'visit' },
      { ...row, open_now: false },
      { ...row, distance_m: -1 },
      { ...row, venue: { ...row.venue, lng: null } },
      { ...row, distance_m: 2001 },
      null,
    ]);
    expect(await api.nearby(near, [])).toMatchObject([
      { verifiedAt: null, friendLoves: 0, openNow: null, caffeine: null },
    ]);
  });
  it('the menu lookup uses only the selected venue id and filters bad evidence', async () => {
    const { api, rpc } = setup([{ bev_id: bevId, source: 'chain', verified_at: '2999-01-01' }, { source: 'bad' }]);
    expect(await api.menu(venueId)).toEqual([{ bevId, source: 'chain', verifiedAt: null }]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('get_menu_evidence', { p_venue_id: venueId });
  });
  it('invalid positions never leave the client', async () => {
    const { api, rpc } = setup();
    for (const lat of [NaN, Infinity, -92]) {
      await expect(api.nearby({ ...near, lat }, [])).rejects.toMatchObject({ code: 'validation' });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it('missing backend degrades both reads and never acknowledges unsupported writes', async () => {
    const { api } = setup(null, { code: 'PGRST202' });
    expect(await api.nearby(near, [])).toEqual([]);
    expect(await api.menu(venueId)).toEqual([]);
    await expect(api.suggest(report)).rejects.toMatchObject({ code: 'unsupported' });
  });
  it('keeps real errors separate from schema rollout', async () => {
    const { api } = setup(null, { code: 'P0001', message: 'BEVI_RATE_LIMITED' });
    await expect(api.menu(venueId)).rejects.toMatchObject({ code: 'rate_limited' });
    await expect(api.suggest(report)).rejects.toMatchObject({ code: 'rate_limited' });
    await expect(
      setup(null, { code: 'P0001', message: 'BEVI_UNSUPPORTED' }).api.suggest(report),
    ).rejects.toMatchObject({ code: 'unsupported' });
  });
  it('sends only structured suggestions and canonicalizes UPCs', async () => {
    const { api, rpc } = setup();
    await api.suggest(report);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('suggest_catalog_update', {
      p_kind: 'barcode',
      p_bev_id: bevId,
      p_venue_id: null,
      p_barcode: '049000000450',
    });
    await api.suggest({ kind: 'wrong_link', venueId });
    expect(rpc).toHaveBeenLastCalledWith('suggest_catalog_update', {
      p_kind: 'wrong_link',
      p_bev_id: null,
      p_venue_id: venueId,
      p_barcode: null,
    });
    await expect(api.suggest({ ...report, lat: 42 } as CatalogSuggestion)).rejects.toMatchObject({
      code: 'validation',
    });
    await expect(api.suggest({ ...report, barcode: '12345678' })).rejects.toMatchObject({ code: 'validation' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it('checks the account for reads and submissions', async () => {
    const { api, rpc, getUser } = setup();
    getUser.mockResolvedValue({ data: { user: null } });
    await expect(api.menu(venueId)).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(api.nearby(near, [])).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(api.suggest(report)).rejects.toMatchObject({ code: 'unauthorized' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
