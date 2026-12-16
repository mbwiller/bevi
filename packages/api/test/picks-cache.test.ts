import { beforeEach, expect, it, vi } from 'vitest';
import { createBeviApi } from '../src/index.ts';

const { rpc, client } = vi.hoisted(() => {
  const rpc = vi.fn();
  return { rpc, client: {
    rpc,
    auth: {
      getUser: async () => ({ data: { user: { id: 'viewer' } }, error: null }),
      onAuthStateChange: vi.fn(),
    },
  } };
});
vi.mock('../src/client', () => ({ createSupabaseClientFor: () => client }));

beforeEach(() => {
  rpc.mockReset();
  rpc.mockImplementation(async (name: string) => {
    if (name === 'set_category_picks') return { data: [], error: null };
    if (name === 'get_prediction_snapshot') return { data: {
      generatedAt: '2026-12-07T00:00:00Z',
      viewer: { id: 'viewer', timezone: 'UTC', canSeeAlcohol: false, rankingCount: 0, picks: [] },
      global: { n: 0, mean: null, stddev: null, byCategoryMean: {} },
      users: [], categoryStats: [], bevs: [], rankings: [],
    }, error: null };
    if (name === 'get_hidden_recommendations') return { data: [], error: null };
    throw new Error(`Unexpected RPC ${name}`);
  });
});

it.each([false, true])('only a successful pick mutation invalidates the live snapshot cache (failure=%s)', async failure => {
  const api = createBeviApi({ url: 'https://example.test', publishableKey: 'test', authStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });
  await api.recs.getRecommendations();
  await api.recs.getRecommendations();
  expect(rpc.mock.calls.filter(([name]) => name === 'get_prediction_snapshot')).toHaveLength(1);
  if (failure) rpc.mockResolvedValueOnce({ data: null, error: { message: 'BEVI_VALIDATION', code: '22023', details: 'categoryIds' } });
  await api.profile.setCategoryPicks(['coffee']).catch(error => {
    if (!failure) throw error;
    expect(error.code).toBe('validation');
  });
  await api.recs.getRecommendations();
  expect(rpc.mock.calls.filter(([name]) => name === 'get_prediction_snapshot')).toHaveLength(failure ? 1 : 2);
});
