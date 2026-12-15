import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { FeedItem } from '@bevi/shared';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { useFeed, usePost, useUserFeed } from '@/api/hooks';
import { useTastings } from '@/api/hooks/tastings';
import { CAMERA_DENIED } from '@/features/create-bev/copy';
import { CameraPermissionError, pickImage, preparePhoto, type PreparedPhoto } from '@/features/create-bev/photo';
import { controls, FRIEND, ME } from '@/testing/fakeApi';

import { ADD_PHOTOS, EDIT_PHOTOS, OwnPostSheet } from '../OwnPostSheet';
import { STALE_PHOTOS } from '../PostPhotoEditor';

jest.mock('@/features/create-bev/photo', () => ({
  ...jest.requireActual('@/features/create-bev/photo'),
  pickImage: jest.fn(),
  preparePhoto: jest.fn(),
}));
const mockPick = jest.mocked(pickImage);
const mockPrepare = jest.mocked(preparePhoto);
const PHOTO: PreparedPhoto = { uri: 'file://my-post.jpg', file: new Uint8Array([255, 216, 255, 217]), mimeType: 'image/jpeg', width: 600, height: 800 };
const upload = () => api.media.upload({ kind: 'bev-photo', file: PHOTO.file, mimeType: PHOTO.mimeType });
configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(30000);
let client: QueryClient;

beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  mockPick.mockResolvedValue({ uri: PHOTO.uri, width: PHOTO.width, height: PHOTO.height, mimeType: PHOTO.mimeType });
  mockPrepare.mockResolvedValue(PHOTO);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  mockPick.mockReset();
  mockPrepare.mockReset();
});

async function ownPost() {
  const me = await api.profile.getMe();
  const post = (await api.feed.listUser(me.id, { limit: 20 })).items[0]!;
  controls.setIconStatus(post.bev.id, 'completed');
  return api.feed.getPost(post.id);
}

async function renderSheet(post: FeedItem, openEditor = true) {
  const onClose = jest.fn();
  const tree = (current: FeedItem | null) => (
    <QueryClientProvider client={client}><OwnPostSheet post={current} onClose={onClose} /></QueryClientProvider>
  );
  const view = await render(tree(post));
  if (openEditor) {
    await fireEvent.press(await screen.findByRole('button', { name: post.tasting!.photoUrls.length ? EDIT_PHOTOS : ADD_PHOTOS }));
    // Authentication resolves before the first picker may open.
    await waitFor(() => expect(screen.getByRole('button', { name: post.tasting!.photoUrls.length === 3 ? 'Remove photo 1' : 'Choose photo' })).toBeEnabled());
  }
  return { onClose, dismiss: () => view.rerender(tree(null)) };
}

it.each([['library', 'Choose photo'], ['camera', 'Take photo']] as const)(
  'adds a %s photo to an icon-backed post without changing its ranking, caption or engagement', async (source, button) => {
    const original = await ownPost();
    await api.feed.like(original.id);
    await api.comments.add(original.id, 'Keep this comment');
    const post = await api.feed.getPost(original.id);
    const catalog = await api.bevs.get(post.bev.id);
    const before = await api.tastings!.list(post.bev.id);
    const update = jest.spyOn(api.tastings!, 'updatePhotos');
    const { onClose } = await renderSheet(post);
    await fireEvent.press(screen.getByRole('button', { name: button }));
    await screen.findByLabelText('New post photo 1');
    await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(mockPick).toHaveBeenCalledWith(source);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]![1]).toMatchObject({ expectedPhotoAssetIds: post.tasting!.photoAssetIds, photoAssetIds: [expect.any(String)] });
    const saved = await api.feed.getPost(post.id);
    expect(saved.tasting!.photoUrls).toHaveLength(1);
    expect({ ...saved, tasting: post.tasting }).toEqual(post);
    expect({ ...saved.tasting, photoUrls: post.tasting!.photoUrls, photoAssetIds: post.tasting!.photoAssetIds }).toEqual(post.tasting);
    expect(await api.bevs.get(post.bev.id)).toEqual(catalog);
    expect((await api.tastings!.list(post.bev.id)).items).toHaveLength(before.items.length);
  },
);

it('retains existing photos, enforces the three-photo limit and replaces just the removed photo', async () => {
  const original = await ownPost();
  const existing = await Promise.all([upload(), upload(), upload()]);
  const ids = existing.map(photo => photo.assetId);
  await api.tastings!.updatePhotos!(original.id, { photoAssetIds: ids, expectedPhotoAssetIds: [] });
  const post = await api.feed.getPost(original.id);
  const { onClose } = await renderSheet(post);
  expect(screen.getByText('3/3 photos')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Choose photo' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Take photo' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove photo 2' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByLabelText('New post photo 1');
  expect(screen.queryByRole('button', { name: 'Choose photo' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  const saved = await api.feed.getPost(post.id);
  expect(saved.tasting!.photoAssetIds).toEqual([ids[0], ids[2], expect.any(String)]);
  expect(saved.tasting!.photoAssetIds).not.toContain(ids[1]);
  expect(saved.tasting!.photoUrls.slice(0, 2)).toEqual([existing[0]!.url, existing[2]!.url]);
});

it('keeps the selected photo on save failure and retries without another upload or post', async () => {
  const post = await ownPost();
  const send = jest.spyOn(api.media, 'upload');
  const { onClose } = await renderSheet(post);
  const before = (await api.tastings!.list(post.bev.id)).items.length;
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByLabelText('New post photo 1');
  controls.failNext('network', 'tastings.updatePhotos');
  await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
  await screen.findByText('Check your connection and try again.');
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByLabelText('New post photo 1')).toBeTruthy();
  expect((await api.feed.getPost(post.id)).tasting!.photoUrls).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(send).toHaveBeenCalledTimes(1);
  expect((await api.tastings!.list(post.bev.id)).items).toHaveLength(before);
});

it('shows camera denial even before any photo exists, and cancelling leaves the post alone', async () => {
  const post = await ownPost();
  const update = jest.spyOn(api.tastings!, 'updatePhotos');
  const { onClose } = await renderSheet(post);
  mockPick.mockRejectedValueOnce(new CameraPermissionError(false));
  await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
  await screen.findByText(CAMERA_DENIED);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByLabelText('New post photo 1');
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('button', { name: ADD_PHOTOS })).toBeTruthy();
  expect(update).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(await api.feed.getPost(post.id)).toEqual(post);
  await fireEvent.press(screen.getByRole('button', { name: ADD_PHOTOS }));
  expect(screen.queryByLabelText('New post photo 1')).toBeNull();
});

it('preserves newer photos after a stale edit and refreshes the post before reopening', async () => {
  const post = await ownPost();
  const query = await renderHook(() => usePost(post.id), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await waitFor(() => expect(query.result.current.data?.id).toBe(post.id));
  const { onClose } = await renderSheet(post);
  const newer = await upload();
  await api.tastings!.updatePhotos!(post.id, { photoAssetIds: [newer.assetId], expectedPhotoAssetIds: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByLabelText('New post photo 1');
  await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
  await screen.findByText(STALE_PHOTOS);
  expect(screen.getByRole('button', { name: 'Save photos' })).toBeDisabled();
  expect(onClose).not.toHaveBeenCalled();
  await waitFor(() => expect(query.result.current.data?.tasting?.photoUrls).toEqual([newer.url]));
  await fireEvent.press(screen.getByText('Close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('does not attach a pending upload after the sheet is dismissed', async () => {
  const post = await ownPost();
  let finish!: (value: Awaited<ReturnType<typeof api.media.upload>>) => void;
  jest.spyOn(api.media, 'upload').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const update = jest.spyOn(api.tastings!, 'updatePhotos');
  const { dismiss, onClose } = await renderSheet(post);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByLabelText('New post photo 1');
  await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
  await dismiss();
  await act(async () => finish({ assetId: 'dismissed', url: 'https://example.com/dismissed.jpg', status: 'ready' }));
  expect(update).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

it('ignores a picker result when the account changes before it returns', async () => {
  const post = await ownPost();
  let finish!: (value: Awaited<ReturnType<typeof pickImage>>) => void;
  mockPick.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const send = jest.spyOn(api.media, 'upload');
  const update = jest.spyOn(api.tastings!, 'updatePhotos');
  await renderSheet(post);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await act(async () => { controls.signInAs(FRIEND.handle); });
  await screen.findByText('Your account changed. Close this post to continue.');
  await act(async () => finish({ uri: PHOTO.uri, width: PHOTO.width, height: PHOTO.height, mimeType: PHOTO.mimeType }));
  expect(mockPrepare).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  expect(update).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save photos' })).toBeDisabled();
});

it('refreshes the mounted feed, profile, detail and tasting history after a photo edit', async () => {
  const post = await ownPost();
  const queries = await renderHook(() => ({ feed: useFeed(), profile: useUserFeed(post.actor.id), post: usePost(post.id), history: useTastings(post.bev.id) }), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  const photos = () => [
    queries.result.current.feed.data?.pages.flatMap(page => page.items).find(item => item.id === post.id)?.tasting?.photoUrls,
    queries.result.current.profile.data?.pages.flatMap(page => page.items).find(item => item.id === post.id)?.tasting?.photoUrls,
    queries.result.current.post.data?.tasting?.photoUrls,
    queries.result.current.history.data?.pages.flatMap(page => page.items).find(item => item.id === post.id)?.photoUrls,
  ];
  await waitFor(() => expect(photos()).toEqual([[], [], [], []]));
  await renderSheet(post);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByLabelText('New post photo 1');
  await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
  await waitFor(() => {
    expect(photos()[0]).toHaveLength(1);
    expect(photos()).toEqual(Array(4).fill(photos()[0]));
  });
});

it('keeps caption and delete actions available when the backend has no editable photo snapshot', async () => {
  const post = await ownPost();
  const older = { ...post, tasting: { ...post.tasting!, photoAssetIds: undefined } };
  await renderSheet(older, false);
  expect(screen.queryByRole('button', { name: ADD_PHOTOS })).toBeNull();
  expect(screen.getByRole('button', { name: /caption/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Delete post' })).toBeTruthy();
});


it.each([undefined, false])('hides photo editing until app config confirms backend support (%s)', async enabled => {
  controls.setAppConfig({ postPhotoEditingEnabled: enabled });
  await renderSheet(await ownPost(), false);
  await waitFor(() => expect(client.getQueryState(keys.appConfig())?.status).toBe('success'));
  expect(screen.queryByRole('button', { name: ADD_PHOTOS })).toBeNull();
  expect(screen.queryByRole('button', { name: EDIT_PHOTOS })).toBeNull();
  expect(screen.getByRole('button', { name: 'Delete post' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remove ranking' })).toBeTruthy();
  expect(mockPick).not.toHaveBeenCalled();
});

it('explains an unsupported edit without pretending to save or discarding the selected photo', async () => {
  const post = await ownPost();
  const { onClose } = await renderSheet(post);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByLabelText('New post photo 1');
  controls.failNext('unsupported', 'tastings.updatePhotos');
  await fireEvent.press(screen.getByRole('button', { name: 'Save photos' }));
  await screen.findByText('Photo editing is not available yet. Your post has not changed. Try again later.');
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByLabelText('New post photo 1')).toBeTruthy();
  expect((await api.feed.getPost(post.id)).tasting!.photoAssetIds).toEqual(post.tasting!.photoAssetIds);
});
