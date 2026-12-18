import { render, screen } from '@testing-library/react-native';
import { api } from '@/api/client';
import { controls, ME } from '@/testing/fakeApi';
import { ExplorePostItem } from '@/features/feed/ExplorePostItem';
import { FeedPostItem } from '@/features/feed/FeedPostItem';
beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
});
it('keeps orders in both feed layouts after a caption edit and holds retry identity across key order', async () => {
  const bevId = (await api.rankings.listMine()).items[0]!.bev.id;
  const order = { size: 'Large', extras: 'Half caf' };
  const input = { bevId, requestId: 'stable-order-id', order, note: 'First caption' };
  const record = await api.tastings!.log(input);
  order.size = 'Small';
  await expect(api.tastings!.log(input)).rejects.toMatchObject({ code: 'conflict' });
  await expect(api.tastings!.log({ ...input, order: { extras: 'Half caf', size: 'Large' } })).resolves.toMatchObject({
    id: record.id,
  });
  await api.tastings!.updateNote(record.id, 'Changed caption');
  const item = await api.feed.getPost(record.id);
  const view = await render(
    <FeedPostItem item={item} you onSave={jest.fn()} onLike={jest.fn()} onComment={jest.fn()} onOpenBev={jest.fn()} />,
  );
  expect(screen.getByText('Large · Half caf')).toBeTruthy();
  expect(screen.getByText('Changed caption')).toBeTruthy();
  await view.rerender(
    <ExplorePostItem
      item={item}
      following={false}
      onFollow={jest.fn()}
      onOpenBev={jest.fn()}
      onOpenActor={jest.fn()}
      onMore={jest.fn()}
    />,
  );
  expect(screen.getByText('Large · Half caf')).toBeTruthy();
});
it('rejects invalid orders before touching a ranking or creating a post', async () => {
  const first = (await api.rankings.listMine()).items[0]!;
  const before = await api.tastings!.list(first.bev.id);
  await expect(
    api.tastings!.log({ bevId: first.bev.id, requestId: 'invalid-order', order: { sweetness: 101 } }),
  ).rejects.toMatchObject({ code: 'validation' });
  await expect(
    api.rankings.rerankBev({
      bevId: first.bev.id,
      bucket: 'LOVED',
      insertIndex: 0,
      comparisons: [],
      expectedBucketSize: 0,
      order: { extras: 'a\nb' },
    }),
  ).rejects.toMatchObject({ code: 'validation' });
  expect(await api.tastings!.list(first.bev.id)).toEqual(before);
});
