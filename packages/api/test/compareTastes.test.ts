import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createStatsApi } from '../src/stats';
import { encodeCursor } from '../src/paging';

const bev = { id: 'a', name: 'A', brand: null, flavor: null, category_id: 'coffee', photo_path: null, price_tier: 1,
  price_estimated: false, bev_stats: null, bev_icons: null };
const item = { bev, mine: { bucket: 3, score: '8.2' }, theirs: { bucket: 1, score: '2.1' }, kind: 'disagreement' };
function client(data: unknown = { overlap: 3, items: [item, item] }, error: unknown = null, user: string | null = 'me') {
  const calls: unknown[] = [];
  const c = { auth: { getUser: async () => ({ data: { user: user ? { id: user } : null }, error: null }) },
    rpc: async (name: string, args: unknown) => { calls.push([name,args]); return { data,error }; },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } as unknown as SupabaseClient;
  return { c,calls };
}
describe('taste comparison (#360)', () => {
  it('maps actual buckets/scores and keeps total support outside the page', async () => {
    const { c,calls } = client();
    const page = await createStatsApi(c).compareTastes!('them',{ limit: 1, cursor: encodeCursor({ offset: 5 }) });
    expect(calls).toEqual([['compare_tastes',{ p_user_id: 'them',p_offset: 5,p_limit: 2 }]]);
    expect(page).toMatchObject({ overlap: 3,items: [{ mine: { bucket: 'LOVED',score: 8.2 },theirs: { bucket: 'DISLIKED',score: 2.1 },kind: 'disagreement' }] });
    expect(page.nextCursor).toBe(encodeCursor({ offset: 6 }));
  });
  it('ends an empty comparison without inventing a match score', async () => {
    expect(await createStatsApi(client({ overlap: 0,items: [] }).c).compareTastes!('them')).toEqual({ overlap: 0,items: [],nextCursor: null });
  });
  it('requires authentication and maps unavailable profiles', async () => {
    await expect(createStatsApi(client(null,null,null).c).compareTastes!('them')).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(createStatsApi(client(null,{ code: 'P0002',message: 'BEVI_NOT_FOUND' }).c).compareTastes!('them')).rejects.toMatchObject({ code: 'not_found' });
  });
});
