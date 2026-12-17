// Runs only in the isolated CI job that installs origin/main's migrations.
import { describe, expect, it } from 'vitest';
import { createBeviApi } from '../src/index';
import { randomTestUsername } from './testUsername';

const enabled = process.env.BEVI_MAIN_ONLY_BACKEND === '1';
const url = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

describe.skipIf(!enabled)('current client with main-only database', () => {
  it('search, scanned Add a Bev, no-photo rankings, feed and profile remain usable', async () => {
    expect(url).toMatch(/^http:\/\/(127\.0\.0\.1|localhost):/);
    expect(publishableKey).toBeTruthy();
    const store = new Map<string, string>();
    const api = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => { store.set(key, value); },
      removeItem: key => { store.delete(key); },
    } });
    const username = randomTestUsername();
    const { userId } = await api.signUp({ username, password: 'synthetic-local-test-password' });
    try {
      await api.profile.updateMe({ onboarded: true });
      expect((await api.meta.getAppConfig()).rankingPhotosEnabled).toBe(false);
      expect((await api.meta.getAppConfig()).postPhotoEditingEnabled).toBe(false);
      expect((await api.meta.getAppConfig()).drinkOrdersEnabled).toBe(false);
      expect((await api.meta.getAppConfig()).venueHighlightsEnabled).toBe(false);
      expect((await api.meta.getAppConfig()).tasteFeedbackEnabled).toBe(false);
      expect(await api.venues.nearbySaved!({ lat: 40.75, lng: -73.98 })).toEqual([]);
      expect(await api.venues.nearbySaved!({ lat: 40.75, lng: -73.98 }, { forMonitoring: true })).toEqual([]);
      expect(await api.venues.highlights!([userId])).toEqual([]);
      expect(await api.usuals!.list()).toEqual([]);
      const search = await api.bevs.search({ q: 'tea', limit: 10 });
      expect(search.items.length).toBeGreaterThan(0);
      expect(search.nextCursor).toBeNull();
      expect(await api.bevs.getViewerStates!([search.items[0]!.id])).toEqual([]);
      const created = await api.bevs.create({ name: `Compatibility ${username}`, categoryId: 'tea', priceTier: 1, priceEstimated: false, barcode: '87654321' });
      expect(created.id).toBeTruthy();
      await expect(api.usuals!.save({ bevId: created.id, order: {} })).rejects.toMatchObject({ code: 'unsupported' });
      await expect(api.rankings.submitRanking({
        bevId: created.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: 0, comparisons: [], order: { sweetness: 0 },
      })).rejects.toMatchObject({ code: 'unsupported' });
      await expect(api.tastings!.log({
        bevId: created.id, requestId: 'old-backend-order', order: { ice: 'light' },
      })).rejects.toMatchObject({ code: 'unsupported' });
      await api.rankings.submitRanking({ bevId: created.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: 0, comparisons: [], photoAssetIds: [] });
      await api.rankings.rerankBev({ bevId: created.id, bucket: 'FINE', insertIndex: 0, expectedBucketSize: 0, comparisons: [] });
      const feed = await api.feed.getFeed();
      expect(feed.items).toHaveLength(1);
      expect((await api.feed.getPost(feed.items[0]!.id)).bev.id).toBe(created.id);
      expect((await api.profile.getMe()).id).toBe(userId);
      expect((await api.profile.getUser(userId)).id).toBe(userId);
      expect((await api.feed.listUser(userId)).items).toHaveLength(1);
      expect((await api.rankings.listMine({ query: username })).items).toHaveLength(1);
      expect(await api.analytics!.canRead()).toBe(false);
      expect(await api.lists!.listMine()).toEqual([]);
      await expect(api.recs.recordImpressions!('unused', [])).rejects.toMatchObject({ code: 'unsupported' });
      await expect(api.recs.dismiss!(created.id)).rejects.toMatchObject({ code: 'unsupported' });
      await expect(api.recs.setTasteFeedback!({ kind: 'hidden', bevId: created.id, reason: 'just_this' }))
        .rejects.toMatchObject({ code: 'unsupported' });
      await expect(api.stats.compareTastes!(userId)).rejects.toMatchObject({ code: 'unsupported' });
      console.info('MAIN-ONLY CHECK PASS: search; scanned Add a Bev; ranking and reranking without photos; feed; post; profile; personal search');
    } finally {
      await api.deleteAccount();
    }
  }, 60000);
});
