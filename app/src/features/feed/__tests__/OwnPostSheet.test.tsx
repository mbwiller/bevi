// The More menu on your own post (TICKET-32): Delete post, a confirm, and what a failed delete says.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { FeedItem } from '@bevi/shared';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { milkTea, seedMilkTea } from '@/testing/fakeApi/milkTea';
import { useFeed, usePost, useUserFeed } from '@/api/hooks';
import { ME, controls } from '@/testing/fakeApi';

import { ADD_CAPTION, DELETE_BODY, DELETE_POST, DELETE_TITLE, EDIT_CAPTION, OwnPostSheet } from '../OwnPostSheet';

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(30000);
let client: QueryClient;

beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

async function ownPost(): Promise<FeedItem> {
  const me = await api.profile.getMe();
  return (await api.feed.listUser(me.id, { limit: 20 })).items[0]!;
}

async function renderSheet(post: FeedItem) {
  const onClose = jest.fn();
  const onDeleted = jest.fn();
  await render(
    <QueryClientProvider client={client}>
      <OwnPostSheet post={post} onClose={onClose} onDeleted={onDeleted} />
    </QueryClientProvider>,
  );
  return { onClose, onDeleted };
}

it('asks before deleting only this post and keeps the current ranking', async () => {
  const post = await ownPost();
  const spy = jest.spyOn(api.tastings!, 'remove');
  const { onClose } = await renderSheet(post);

  await fireEvent.press(screen.getByRole('button', { name: DELETE_POST }));
  expect(screen.getByText('Delete this post?')).toBeTruthy();
  expect(screen.getByText('This post, its likes and comments will be deleted. Your ranking stays in your ranked list.')).toBeTruthy();
  expect(spy).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: `Delete ${post.bev.name}` }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(spy).toHaveBeenCalledWith(post.id);
  expect((await api.bevs.get(post.bev.id)).myRanking).not.toBeNull();
});

it('refreshes suggestions that relied on a deleted order and keeps the ranking', async () => {
  controls.emptyUser();
  await seedMilkTea(api);
  const [event] = (await api.tastings!.list(milkTea.first)).items;
  const post = await api.feed.getPost(event!.id);
  const { onClose } = await renderSheet(post);
  const recs = keys.recommendations(20, 'boba');
  const detail = keys.bevs.detail(milkTea.candidate);
  const map = keys.venues.highlights(post.actor.id, ['store']);
  const original = await api.bevs.get(milkTea.candidate);
  expect(original.prediction?.suggestedOrder?.count).toBe(2);
  client.setQueryData(recs, await api.recs.getRecommendations({ categoryId: 'boba' }));
  client.setQueryData(detail, original);
  client.setQueryData(map, []);
  await fireEvent.press(screen.getByRole('button', { name: DELETE_POST }));
  await fireEvent.press(screen.getByRole('button', { name: `Delete ${post.bev.name}` }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(client.getQueryState(recs)?.isInvalidated).toBe(true);
  expect(client.getQueryState(detail)?.isInvalidated).toBe(true);
  expect(client.getQueryData(map)).toBeUndefined();
  expect((await api.bevs.get(milkTea.candidate)).prediction?.suggestedOrder).toBeUndefined();
  expect((await api.bevs.get(milkTea.first)).myRanking).not.toBeNull();
});

it('a failed delete says so and keeps the sheet open on the confirm', async () => {
  const post = await ownPost();
  controls.failNext('network', 'tastings.remove');
  const { onClose } = await renderSheet(post);

  await fireEvent.press(screen.getByRole('button', { name: DELETE_POST }));
  await fireEvent.press(screen.getByRole('button', { name: `Delete ${post.bev.name}` }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText('Delete this post?')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  expect((await api.rankings.listMine()).items.some((r) => r.bevId === post.bev.id)).toBe(true);
});

describe('captions', () => {
  it.each([
    [null, 'A crisp finish'],
    ['Before', 'After'],
    ['Before', '   '],
  ])('saves %p as %p without changing the score or social activity', async (before, after) => {
    const original = await ownPost();
    await api.tastings!.updateNote(original.id, before ?? '');
    await api.feed.like(original.id);
    await api.comments.add(original.id, 'Keep this comment');
    const post = await api.feed.getPost(original.id);
    const { onClose, onDeleted } = await renderSheet(post);

    await fireEvent.press(screen.getByRole('button', { name: before ? EDIT_CAPTION : ADD_CAPTION }));
    expect(screen.getByLabelText('Caption').props.value).toBe(before ?? '');
    await fireEvent.changeText(screen.getByLabelText('Caption'), after);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));

    const saved = await api.feed.getPost(post.id);
    expect(saved.note).toBe(after.trim() || null);
    expect(saved).toMatchObject({
      id: post.id, score: post.score, bucket: post.bucket,
      likeCount: post.likeCount, likedByMe: post.likedByMe,
      commentCount: post.commentCount, comments: post.comments,
    });
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('caps pasted text at 140, shows the counter, and Cancel discards the draft', async () => {
    const post = await ownPost();
    const update = jest.spyOn(api.tastings!, 'updateNote');
    const { onClose } = await renderSheet(post);
    await fireEvent.press(screen.getByRole('button', { name: post.note ? EDIT_CAPTION : ADD_CAPTION }));
    const input = screen.getByLabelText('Caption');
    expect(input.props.maxLength).toBe(140);
    await fireEvent.changeText(input, 'a'.repeat(150));
    expect(screen.getByLabelText('Caption').props.value).toBe('a'.repeat(140));
    expect(screen.getByText('140/140')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(update).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: post.note ? EDIT_CAPTION : ADD_CAPTION }));
    expect(screen.getByLabelText('Caption').props.value).toBe(post.note ?? '');
  });

  it('keeps the old caption and the draft on failure, and can retry', async () => {
    const post = await ownPost();
    const { onClose } = await renderSheet(post);
    await fireEvent.press(screen.getByRole('button', { name: post.note ? EDIT_CAPTION : ADD_CAPTION }));
    await fireEvent.changeText(screen.getByLabelText('Caption'), 'New caption');
    controls.failNext('network', 'tastings.updateNote');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Check your connection and try again.')).toBeTruthy();
    expect((await api.feed.getPost(post.id)).note).toBe(post.note);
    expect(screen.getByLabelText('Caption').props.value).toBe('New caption');
    expect(onClose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect((await api.feed.getPost(post.id)).note).toBe('New caption');
  });

  it('refreshes all three mounted feed queries after saving', async () => {
    const me = await api.profile.getMe();
    const post = (await api.feed.getFeed({ limit: 20 })).items.find((p) => p.actor.id === me.id)!;
    expect(post).toBeDefined();
    const queries = await renderHook(() => ({ feed: useFeed(), profile: useUserFeed(me.id), post: usePost(post.id) }), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    const notes = () => [
      queries.result.current.feed.data?.pages.flatMap((p) => p.items).find((p) => p.id === post.id)?.note,
      queries.result.current.profile.data?.pages.flatMap((p) => p.items).find((p) => p.id === post.id)?.note,
      queries.result.current.post.data?.note,
    ];
    await waitFor(() => expect(notes()).toEqual([post.note, post.note, post.note]));
    await renderSheet(post);
    await fireEvent.press(screen.getByRole('button', { name: post.note ? EDIT_CAPTION : ADD_CAPTION }));
    await fireEvent.changeText(screen.getByLabelText('Caption'), 'Updated everywhere');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notes()).toEqual(Array(3).fill('Updated everywhere')));
  });
});

it('offers a separate Remove ranking action with its full consequences', async () => {
  const post = await ownPost();
  const ranking = jest.spyOn(api.rankings, 'removeRanking');
  const justPost = jest.spyOn(api.tastings!, 'remove');
  const { onClose } = await renderSheet(post);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove ranking' }));
  expect(screen.getByText(DELETE_TITLE)).toBeTruthy();
  expect(screen.getByText(DELETE_BODY)).toBeTruthy();
  expect(screen.getByText('Remove')).toBeTruthy();
  expect(screen.queryByText('Delete')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: `Remove ${post.bev.name}` }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(ranking).toHaveBeenCalledWith(post.bev.id);
  expect(justPost).not.toHaveBeenCalled();
  expect((await api.bevs.get(post.bev.id)).myRanking).toBeNull();
});
