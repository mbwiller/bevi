// A-03: comments on posts, round-tripped through createBeviApi against a live
// local stack (see auth.live.test.ts for why this is skipped without
// SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY).
import { describe, expect, it } from 'vitest';
import { createBeviApi } from '../src/index.ts';
import type { AuthStorageAdapter } from '../src/client.ts';
import { randomTestUsername } from './testUsername.ts';

const url = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

function memoryStorage(): AuthStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: (key) => void store.delete(key),
  };
}

describe.skipIf(!url || !publishableKey)('comments, against a live local stack', () => {
  it('add, list (paged), inline on the feed, remove own', async () => {
    const api = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: memoryStorage() });
    await api.signUp({ username: randomTestUsername(), password: 'correct-horse-battery-staple' });
    await api.profile.setBirthDate('1990-01-01');
    // Onboarded first: a ranking made before onboarding ends is not a post (20261128000100).
    await api.profile.updateMe({ onboarded: true });

    // A seeded catalog Bev (20261012000300), so the test leaves nothing behind.
    const [bev] = await api.bevs.getStarterCandidates();
    expect(bev).toBeDefined();
    await api.rankings.submitRanking({ bevId: bev!.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: 0, comparisons: [] });

    const post = (await api.feed.getFeed()).items.find((i) => i.bev.id === bev!.id);
    expect(post).toBeDefined();
    expect(post!.commentCount).toBe(0);
    expect(post!.comments).toEqual([]);

    await expect(api.comments.add(post!.id, ' \n ')).rejects.toMatchObject({ code: 'validation' });
    await expect(api.comments.add(post!.id, 'x'.repeat(281))).rejects.toMatchObject({ code: 'validation' });

    const first = await api.comments.add(post!.id, '  first  ');
    expect(first.body).toBe('first');
    const session = await api.getSession();
    expect(first.author.id).toBe(session!.userId);
    await api.comments.add(post!.id, 'second');
    const third = await api.comments.add(post!.id, 'third');

    // Newest first, two per page, each comment exactly once.
    const page1 = await api.comments.list(post!.id, { limit: 2 });
    expect(page1.items.map((c) => c.body)).toEqual(['third', 'second']);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = await api.comments.list(post!.id, { limit: 2, cursor: page1.nextCursor! });
    expect(page2.items.map((c) => c.body)).toEqual(['first']);
    expect(page2.nextCursor).toBeNull();

    // Inline on the feed: oldest first, with the total.
    const withComments = (await api.feed.getFeed()).items.find((i) => i.id === post!.id)!;
    expect(withComments.commentCount).toBe(3);
    expect(withComments.comments.map((c) => c.body)).toEqual(['first', 'second', 'third']);
    expect(withComments.comments[0]!.author.handle).toBe(first.author.handle);

    await api.comments.remove(third.id);
    await api.comments.remove(third.id); // idempotent
    const after = (await api.feed.getFeed()).items.find((i) => i.id === post!.id)!;
    expect(after.commentCount).toBe(2);
    expect((await api.comments.list(post!.id)).items.map((c) => c.id)).not.toContain(third.id);

    await api.deleteAccount();
  });
  it('threads, replies with an @, and likes (3.30.0)', async () => {
    const owner = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: memoryStorage() });
    const friend = createBeviApi({ url: url!, publishableKey: publishableKey!, authStorage: memoryStorage() });
    for (const api of [owner, friend]) {
      await api.signUp({ username: randomTestUsername(), password: 'correct-horse-battery-staple' });
      await api.profile.setBirthDate('1990-01-01');
      await api.profile.updateMe({ onboarded: true });
    }
    const ownerId = (await owner.getSession())!.userId;
    const friendMe = await friend.profile.getMe();
    await friend.follows.follow(ownerId);

    const [bev] = await owner.bevs.getStarterCandidates();
    await owner.rankings.submitRanking({ bevId: bev!.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: 0, comparisons: [] });
    const post = (await owner.feed.getFeed()).items.find((i) => i.bev.id === bev!.id)!;

    const top = await friend.comments.add(post.id, 'so good');
    expect(top).toMatchObject({ parentId: null, replyTo: null, likeCount: 0, likedByMe: false, replyCount: 0 });

    const reply = await owner.comments.reply(top.id, '  agreed  ');
    expect(reply).toMatchObject({ body: 'agreed', parentId: top.id, replyTo: { id: friendMe.id, handle: friendMe.handle } });
    // A reply to a reply joins the same thread.
    const back = await friend.comments.reply(reply.id, 'right?');
    expect(back.parentId).toBe(top.id);
    expect(back.replyTo?.id).toBe(ownerId);
    await expect(owner.comments.reply(top.id, ' ')).rejects.toMatchObject({ code: 'validation' });

    await owner.comments.like(top.id);
    await owner.comments.like(top.id); // idempotent
    await friend.comments.like(top.id);
    const [thread] = (await owner.comments.threads(post.id)).items;
    expect(thread).toMatchObject({ id: top.id, likeCount: 2, likedByMe: true, replyCount: 2 });

    // Replies read oldest first, a page at a time.
    const r1 = await owner.comments.replies(top.id, { limit: 1 });
    expect(r1.items.map((c) => c.id)).toEqual([reply.id]);
    const r2 = await owner.comments.replies(top.id, { limit: 1, cursor: r1.nextCursor! });
    expect(r2.items.map((c) => c.id)).toEqual([back.id]);
    await expect(owner.comments.replies(reply.id)).rejects.toMatchObject({ code: 'not_found' });

    await owner.comments.unlike(top.id);
    await owner.comments.unlike(top.id); // idempotent
    const inline = (await owner.feed.getFeed()).items.find((i) => i.id === post.id)!;
    expect(inline.commentCount).toBe(3);
    expect(inline.comments).toHaveLength(1);
    expect(inline.comments[0]).toMatchObject({ id: top.id, likeCount: 1, likedByMe: false, replyCount: 2 });

    // Deleting the top-level comment takes its thread with it.
    await friend.comments.remove(top.id);
    expect((await owner.feed.getFeed()).items.find((i) => i.id === post.id)!.commentCount).toBe(0);

    await friend.deleteAccount();
    await owner.deleteAccount();
  });
});
