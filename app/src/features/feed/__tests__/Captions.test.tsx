import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { api } from '@/api/client';
import FeedScreen from '@/app/(tabs)/feed/index';
import ProfileScreen from '@/app/(tabs)/profile/index';
import PostRoute from '@/app/post/[id]';
import UserProfileScreen from '@/app/user/[id]/index';
import { ME, controls } from '@/testing/fakeApi';

import { ADD_CAPTION, EDIT_CAPTION } from '../OwnPostSheet';

jest.setTimeout(90_000);
let client: QueryClient;

function Layout() {
  return <QueryClientProvider client={client}><Slot /></QueryClientProvider>;
}

async function open(url: string) {
  await renderRouter({
    _layout: Layout,
    'feed/index': FeedScreen,
    'profile/index': ProfileScreen,
    'user/[id]/index': UserProfileScreen,
    'post/[id]': PostRoute,
  }, { initialUrl: url });
}

beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  jest.spyOn(api.feed, 'getBevOfPeriod').mockResolvedValue({ day: null, week: null });
});

afterEach(async () => {
  await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
  client.clear();
  jest.restoreAllMocks();
});

it.each(['feed', 'profile', 'post'] as const)('edits your own caption from %s without a reload', async (surface) => {
  const me = await api.profile.getMe();
  const post = (await api.feed.getFeed({ limit: 20 })).items.find((p) => p.actor.id === me.id)!;
  expect(post).toBeDefined();
  await open(surface === 'post' ? `/post/${post.id}` : `/${surface}`);
  const card = await screen.findByTestId(`feed-post-${post.id}`);
  await fireEvent.press(within(card).getByRole('button', { name: 'More actions, your post' }));
  await fireEvent.press(await screen.findByRole('button', { name: post.note ? EDIT_CAPTION : ADD_CAPTION }));
  await fireEvent.changeText(screen.getByLabelText('Caption'), 'A new caption');
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByTestId('sheet')).toBeNull());
  expect(await within(screen.getByTestId(`feed-post-${post.id}`)).findByText('A new caption')).toBeTruthy();
  expect((await api.feed.getPost(post.id)).note).toBe('A new caption');
});

it.each(['feed', 'profile', 'post'] as const)("does not offer caption editing on someone else's post in %s", async (surface) => {
  const me = await api.profile.getMe();
  const post = (await api.feed.getFeed({ limit: 20 })).items.find((p) => p.actor.id !== me.id)!;
  await open(surface === 'post' ? `/post/${post.id}` : surface === 'profile' ? `/user/${post.actor.id}` : '/feed');
  const card = await screen.findByTestId(`feed-post-${post.id}`);
  await fireEvent.press(within(card).getByRole('button', { name: `More actions, post by @${post.actor.handle}` }));
  expect(await screen.findByRole('button', { name: 'Report post' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: ADD_CAPTION })).toBeNull();
  expect(screen.queryByRole('button', { name: EDIT_CAPTION })).toBeNull();
});

it.each(['feed', 'profile', 'post'] as const)('shows personal photos alongside the catalog icon on %s', async (surface) => {
  const [ranked] = (await api.rankings.listMine()).items;
  controls.setIconStatus(ranked!.bev.id, 'completed');
  const first = await api.media.upload({ kind: 'bev-photo', file: new Uint8Array([1]), mimeType: 'image/jpeg' });
  const second = await api.media.upload({ kind: 'bev-photo', file: new Uint8Array([2]), mimeType: 'image/jpeg' });
  const post = await api.tastings!.log({ bevId: ranked!.bev.id, requestId: 'post-personal-photos', photoAssetIds: [first.assetId, second.assetId] });
  await open(surface === 'post' ? `/post/${post.id}` : `/${surface}`);
  const card = within(await screen.findByTestId(`feed-post-${post.id}`));
  expect(card.getByLabelText(`${ranked!.bev.name} icon`)).toBeTruthy();
  expect(card.getByTestId('post-photo-image-1', { includeHiddenElements: true }).props.source).toEqual([{ uri: first.url }]);
  expect(card.getByTestId('post-photo-image-2', { includeHiddenElements: true }).props.source).toEqual([{ uri: second.url }]);
});
