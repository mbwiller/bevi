import type { FeedItem } from '@bevi/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { api } from '@/api/client';
import Feed from '@/app/(tabs)/feed/index';
import { formatScore } from '@/lib/format';
import { controls, FRIEND, userIdFor } from '@/testing/fakeApi';
import { grabModalDismiss } from '@/testing/modalDismiss';
import { AppearanceProvider } from '@/theme';
import { recentPeople } from '../FeedPeople';

jest.setTimeout(90_000);
let client: QueryClient;

function Layout() {
  return <AppearanceProvider><QueryClientProvider client={client}><Slot /></QueryClientProvider></AppearanceProvider>;
}
function Stub() { return null; }

async function start() {
  const result = renderRouter({
    _layout: Layout, 'feed/index': Feed, 'add/index': Stub, 'bev/[id]': Stub, 'rank/[bevId]': Stub,
    'user/[id]/index': Stub, 'profile/index': Stub, people: Stub, notifications: Stub,
  }, { initialUrl: '/feed' });
  await result;
  return () => result.getPathnameWithParams();
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

function withPhoto(post: FeedItem, suffix: string): FeedItem {
  return { ...post, id: post.id + suffix, tasting: {
    id: 'tasting' + suffix, bevId: post.bev.id, kind: 'ranking', occurredAt: post.createdAt,
    note: post.note, score: post.score, bucket: post.bucket, photoUrls: [`https://example.invalid/${suffix}.jpg`],
    venue: null, legacySnapshot: false,
  } };
}

it('uses the person timeline, preserves comment and drink targets and opens the real search route', async () => {
  const item = (await api.feed.getFeed({ limit: 20 })).items.find((p) => p.actor.id === userIdFor(FRIEND.handle))!;
  const timeline = jest.spyOn(api.feed, 'listUser');
  const path = await start();
  const friend = `Posts by @${item.actor.handle}`;
  await fireEvent.press(await screen.findByRole('button', { name: friend }));
  await waitFor(() => expect(timeline).toHaveBeenCalledWith(item.actor.id, expect.objectContaining({ limit: 20 })));
  const post = within(await screen.findByTestId(`feed-post-${item.id}`));
  expect(post.getByRole('button', { name: `Open ${item.bev.name}, score ${formatScore(item.score)}` })).toBeTruthy();
  expect(post.getByRole('button', { name: `Reply to @${item.actor.handle} about ${item.bev.name}` })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Everyone' }));
  expect(screen.getByRole('button', { name: 'Everyone', selected: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Search a Bev or a person' }));
  await waitFor(() => expect(path()).toBe('/add?focus=1'));
});

it('keeps two photos of the same Bev separate and replies to the viewed event after iOS dismissal', async () => {
  const first = (await api.feed.getFeed({ limit: 20 })).items[0]!;
  const a = withPhoto(first, 'a');
  const b = withPhoto(first, 'b');
  expect(recentPeople([a, b])).toEqual([first.actor]);
  jest.spyOn(api.feed, 'getFeed').mockResolvedValue({ items: [a, b], nextCursor: null });
  const comments = jest.spyOn(api.comments, 'list').mockResolvedValue({ items: [], nextCursor: null });
  await start();
  const post = within(await screen.findByTestId(`feed-post-${a.id}`));
  await fireEvent.press(post.getByRole('button', { name: `View ${a.bev.name}, photo 1` }));
  expect(await screen.findByText('1 / 2')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Close story' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next photo' }));
  expect(screen.getByText('2 / 2')).toBeTruthy();
  const dismiss = grabModalDismiss();
  await fireEvent.press(screen.getByRole('button', { name: 'Reply to post' }));
  expect(comments).not.toHaveBeenCalled();
  await act(async () => dismiss());
  await waitFor(() => expect(comments).toHaveBeenCalledWith(b.id, expect.anything()));
});
