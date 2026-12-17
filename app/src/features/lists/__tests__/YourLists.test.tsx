import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { StyleSheet } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { BEV_ROW_FOOT_OVERLAY_BOTTOM } from '@/components/BevRow';
import { categoryById } from '@/lib/categories';
import { controls } from '@/testing/fakeApi';
import { milkTea, seedMilkTea } from '@/testing/fakeApi/milkTea';
import { grabModalDismiss } from '@/testing/modalDismiss';
import ListsScreen from '@/app/(tabs)/lists/index';

import { basedOnLine } from '../RecommendedTab';

let client: QueryClient;

function Layout() {
  return (
    <QueryClientProvider client={client}>
      <Slot />
    </QueryClientProvider>
  );
}

const Stub = () => null;

async function start(url = '/lists') {
  const result = renderRouter(
    { _layout: Layout, 'lists/index': ListsScreen, 'bev/[id]': Stub, 'rank/[bevId]': Stub, add: Stub },
    { initialUrl: url },
  );
  await result;
  // Not returned directly: an async function would unwrap the thenable and drop these readers.
  return { searchParams: () => result.getSearchParams(), path: () => result.getPathnameWithParams() };
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
});

afterEach(() => client.clear());

it('offers an optional reason after a single hide, refreshes predictions and keeps Undo available', async () => {
  const first = (await api.recs.getRecommendations()).items[0]!.bev;
  const answer = jest.spyOn(api.recs, 'setTasteFeedback');
  const hide = jest.spyOn(api.recs, 'dismiss');
  try {
    await start('/lists?tab=recommended');
    await fireEvent.press(await screen.findByLabelText('Not interested in ' + first.name));
    await screen.findByLabelText(first.name + ' hidden.');
    expect(screen.getByText('Hidden')).toBeTruthy();
    expect(screen.queryByText('What put you off?')).toBeNull();
    expect(answer).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByLabelText('Why?'));
    await screen.findByText('What put you off?');
    const dismiss = grabModalDismiss();
    const detail = keys.bevs.detail('another-drink');
    const map = keys.venues.highlights('viewer', ['store']);
    const search = keys.bevs.search('tea');
    client.setQueryData(detail, { prediction: {} });
    client.setQueryData(map, []);
    client.setQueryData(search, []);
    for (const option of ['Too sweet', 'Too bitter', 'Too expensive', 'Bad preparation', 'Just this drink']) {
      expect(screen.getByLabelText(option)).toBeTruthy();
    }
    await fireEvent.press(screen.getByLabelText('Too expensive'));
    await screen.findByText('Answer saved privately.');
    expect(answer).toHaveBeenCalledWith({ kind: 'hidden', bevId: first.id, reason: 'too_expensive' });
    expect(client.getQueryState(detail)?.isInvalidated).toBe(true);
    expect(client.getQueryData(map)).toBeUndefined();
    expect(client.getQueryState(search)?.isInvalidated).toBe(false);
    await fireEvent.press(screen.getByLabelText('Done'));
    await waitFor(() => expect(screen.queryByTestId('sheet')).toBeNull());
    await act(() => dismiss());
    expect(screen.getByLabelText('Edit reason')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Undo'));
    await screen.findByRole('button', { name: first.name });
    expect(screen.queryByLabelText('Edit reason')).toBeNull();
    expect(hide).toHaveBeenCalledTimes(1);
    await expect(api.recs.setTasteFeedback!({ kind: 'hidden', bevId: first.id, reason: 'too_bitter' }))
      .rejects.toMatchObject({ code: 'conflict' });
  } finally {
    answer.mockRestore();
    hide.mockRestore();
  }
});

it('keeps the one-tap hide and Undo when private questions are unavailable', async () => {
  controls.setAppConfig({ tasteFeedbackEnabled: undefined });
  const first = (await api.recs.getRecommendations()).items[0]!.bev;
  await start('/lists?tab=recommended');
  await fireEvent.press(await screen.findByLabelText('Not interested in ' + first.name));
  await screen.findByLabelText(first.name + ' hidden.');
  expect(screen.queryByLabelText('Why?')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Undo'));
  expect(await screen.findByRole('button', { name: first.name })).toBeTruthy();
});

it('shows both short sweetness reasons beside the actions in For you', async () => {
  const base = await api.recs.getRecommendations();
  const read = jest.spyOn(api.recs, 'getRecommendations').mockResolvedValue({
    ...base,
    items: [
      { ...base.items[0]!, isExploration: false, sweetnessMatch: 'less' },
      { ...base.items[1]!, isExploration: false, sweetnessMatch: 'more' },
    ],
  });
  try {
    await start('/lists?tab=recommended');
    expect(await screen.findByText('Less sweet pick')).toBeTruthy();
    expect(screen.getByText('Sweeter pick')).toBeTruthy();
    expect(screen.getAllByLabelText(/^Rank /)).toHaveLength(2);
  } finally { read.mockRestore(); }
});

it('shows the optional order in the category list and keeps Rank and Save usable', async () => {
  controls.emptyUser();
  await seedMilkTea(api);
  const r = await start('/lists?tab=recommended');
  await fireEvent.press(await screen.findByLabelText('All, choose a category'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Boba' }));
  expect((await screen.findAllByText('Try Oat milk · 50% sweet · Light ice')).length).toBeGreaterThan(0);
  const bev = (await api.recs.getRecommendations({ categoryId: 'boba' })).items.find((x) => x.suggestedOrder)!.bev;
  expect(screen.getByLabelText('Rank ' + bev.name)).toBeEnabled();
  expect(screen.getAllByLabelText('Save to Want to Try')[0]).toBeEnabled();
  expect(screen.getByLabelText('Not interested in ' + bev.name)).toBeTruthy();
  expect(screen.queryByLabelText('Use these options')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: bev.name }));
  expect(r.path()).toBe('/bev/' + bev.id);
  expect((await api.bevs.get(milkTea.candidate)).myRanking).toBeNull();
});

it('hides a recommendation only after success, then offers Undo and reset', async () => {
  const first=(await api.recs.getRecommendations()).items[0]!.bev;
  const dismiss=jest.spyOn(api.recs,'dismiss'); const restore=jest.spyOn(api.recs,'restore');
  const before=(await api.rankings.listMine()).items;
  try {
    await start('/lists?tab=recommended'); await screen.findByRole('button',{ name:first.name });
    await fireEvent.press(screen.getByRole('button',{ name:`Not interested in ${first.name}` }));
    expect(await screen.findByLabelText(`${first.name} hidden.`)).toBeTruthy();
    await waitFor(()=>expect(screen.queryByRole('button',{ name:first.name })).toBeNull());
    expect(dismiss).toHaveBeenCalledWith(first.id); expect(screen.getByRole('button',{ name:'Reset hidden suggestions' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button',{ name:'Undo' }));
    expect(await screen.findByRole('button',{ name:first.name })).toBeTruthy(); expect(restore).toHaveBeenCalledWith(first.id);
    expect((await api.rankings.listMine()).items).toEqual(before);
  } finally { dismiss.mockRestore(); restore.mockRestore(); }
});

it('reports an unsupported dismissal without hiding the suggestion or offering Undo', async () => {
  const first = (await api.recs.getRecommendations()).items[0]!.bev;
  controls.failNext('unsupported', 'recs.dismiss');
  await start('/lists?tab=recommended');
  await fireEvent.press(await screen.findByRole('button', { name: `Not interested in ${first.name}` }));
  expect(await screen.findByText('Not available yet')).toBeTruthy();
  expect(screen.getByRole('button', { name: first.name })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
});

it('keeps the recommendation visible on failed feedback and permits retry', async () => {
  const first=(await api.recs.getRecommendations()).items[0]!.bev;
  controls.failNext('network','recs.dismiss');
  await start('/lists?tab=recommended'); await screen.findByRole('button',{ name:first.name });
  await fireEvent.press(screen.getByRole('button',{ name:`Not interested in ${first.name}` }));
  expect(await screen.findByRole('button',{ name:'Retry' })).toBeTruthy();
  expect(screen.getByRole('button',{ name:first.name })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button',{ name:'Retry' }));
  expect(await screen.findByLabelText(`${first.name} hidden.`)).toBeTruthy();
});

it("searches Bev'd through the API, then clears search", async () => {
  const base = await api.rankings.listMine();
  const first = base.items[0]!;
  const later = base.items[base.items.length - 1]!;
  const read = jest.spyOn(api.rankings, 'listMine').mockImplementation(async params => ({
    items: params?.query === 'needle' ? [later] : params?.query ? [] : [first], nextCursor: null,
  }));
  try {
    await start();
    await screen.findByLabelText(`More for ${first.bev.name}`);
    await fireEvent.changeText(screen.getByLabelText('Search name, brand or flavor'), 'needle');
    expect(await screen.findByLabelText(`More for ${later.bev.name}`)).toBeTruthy();
    expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ query: 'needle', signal: expect.anything() }));
    await fireEvent.changeText(screen.getByLabelText('Search name, brand or flavor'), 'no match');
    expect(await screen.findByText('No Bevs match your search')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Clear search' })[0]!);
    expect(await screen.findByLabelText(`More for ${first.bev.name}`)).toBeTruthy();
    expect(screen.getByLabelText('Search name, brand or flavor').props.value).toBe('');
  } finally { read.mockRestore(); }
});

it('searches saved drinks beyond the loaded rows and keeps category when clearing', async () => {
  const coffee = (await api.bevs.search({ q: 'coffee', categoryId: 'coffee' })).items[0]!;
  const other = (await api.wantToTry.list()).items[0]!;
  const read = jest.spyOn(api.wantToTry, 'list').mockImplementation(async params => ({
    items: params?.query === 'needle' ? [{ bev: coffee, savedAt: '2026-12-07T00:00:00Z', via: null }]
      : params?.query ? [] : params?.categoryId === 'coffee' ? [] : [other], nextCursor: null,
  }));
  try {
    await start('/lists?tab=want');
    await screen.findByRole('button', { name: other.bev.name });
    await fireEvent.press(screen.getByLabelText('All, choose a category'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Coffee' }));
    await fireEvent.changeText(screen.getByLabelText('Search name, brand or flavor'), 'needle');
    expect(await screen.findByRole('button', { name: coffee.name })).toBeTruthy();
    expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ query: 'needle', categoryId: 'coffee' }));
    await fireEvent.changeText(screen.getByLabelText('Search name, brand or flavor'), 'missing');
    expect(await screen.findByText('No Bevs match your search')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Clear search' })[0]!);
    expect(await screen.findByText('No Bevs match these filters')).toBeTruthy();
    expect(screen.getByLabelText('Coffee, choose a category')).toBeTruthy();
  } finally { read.mockRestore(); }
});

it('requests category recommendations after scope changes instead of filtering the global top 20', async () => {
  const base = await api.recs.getRecommendations();
  const globalBev = base.items.find(r => r.bev.categoryId !== 'coffee')!.bev;
  const coffeeBev = (await api.bevs.search({ q: 'coffee', categoryId: 'coffee', limit: 25 })).items[0]!;
  const coffee = { ...base.items[0]!, bev: coffeeBev };
  const read = jest.spyOn(api.recs, 'getRecommendations').mockImplementation(async params => ({
    ...base, items: params?.categoryId === 'coffee' ? [coffee] : params?.categoryId === 'water' ? [] : [{ ...base.items[0]!, bev: globalBev }],
  }));
  try {
    await start('/lists?tab=recommended');
    await screen.findByRole('button', { name: globalBev.name });
    await fireEvent.press(screen.getByLabelText('All, choose a category'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Coffee' }));
    expect(await screen.findByRole('button', { name: coffeeBev.name })).toBeTruthy();
    expect(read).toHaveBeenLastCalledWith({ limit: 20, categoryId: 'coffee' });
    expect(screen.queryByRole('button', { name: globalBev.name })).toBeNull();

    await fireEvent.press(screen.getByLabelText('Coffee, choose a category'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Water' }));
    expect(await screen.findByText('No Bevs match these filters')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('button', { name: globalBev.name })).toBeTruthy();
    expect(screen.getByLabelText('All, choose a category')).toBeTruthy();
  } finally { read.mockRestore(); }
});

it("Bev'd lists the user's rankings numbered across buckets", async () => {
  const first = (await api.rankings.listMine()).items[0]!;
  await start();
  expect(await screen.findByLabelText(`1. ${first.bev.name}`)).toBeTruthy();
  expect(screen.getByLabelText(`More for ${first.bev.name}`)).toBeTruthy();
});

it("centres the Bev'd overflow button on the row's 32pt foot line, keeping its 44pt target", async () => {
  const first = (await api.rankings.listMine()).items[0]!;
  await start();
  const more = await screen.findByLabelText(`More for ${first.bev.name}`);
  const style = StyleSheet.flatten(more.props.style);
  expect(style.position).toBe('absolute');
  expect(style.bottom).toBe(BEV_ROW_FOOT_OVERLAY_BOTTOM);
  expect(style.minHeight).toBe(44);
  // Foot line centre, from the bottom of the row: 4pt padding + 1pt divider + half of 32. The button's
  // centre (its bottom + half of 44) must be the same point.
  expect(style.bottom + 44 / 2).toBe(4 + 1 + 32 / 2);
});

it('switches tabs through ?tab=', async () => {
  const saved = (await api.wantToTry.list()).items[0]!;
  const recs = await api.recs.getRecommendations();
  const r = await start();
  await screen.findByLabelText(/^1\. /);

  await fireEvent.press(screen.getByLabelText('Want to Try'));
  expect(r.searchParams()).toEqual({ tab: 'want' });
  expect(await screen.findByRole('button', { name: saved.bev.name })).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('For you'));
  expect(r.searchParams()).toEqual({ tab: 'recommended' });
  expect(await screen.findByText(new RegExp(`^Based on ${recs.basedOnCount} Bevs you've ranked`))).toBeTruthy();
  // findAllByLabelText, not findBy: a row's label is the Bev's name, and catalog names are not
  // unique (two GT's Kombucha flavours, two Ramune), so the top recommendation may share its name
  // with another row on screen. The assertion is "the first recommendation rendered", not "exactly
  // one row carries that name".
  expect(await screen.findAllByLabelText(recs.items[0]!.bev.name)).not.toHaveLength(0);
});

it('Recommended has no sort toggle, since recommendations have one order', async () => {
  const recs = await api.recs.getRecommendations();
  await start('/lists?tab=recommended');
  expect(await screen.findAllByLabelText(recs.items[0]!.bev.name)).not.toHaveLength(0);
  expect(screen.queryByRole('button', { name: 'Sort by Predicted' })).toBeNull();
  expect(screen.queryByText('Predicted')).toBeNull();
});

it.each(['bevd', 'want', 'recommended'] as const)('%s renders a completed generated icon', async (tab) => {
  const bev = tab === 'bevd' ? (await api.rankings.listMine()).items[0]!.bev
    : tab === 'want' ? (await api.wantToTry.list()).items[0]!.bev
    : (await api.recs.getRecommendations()).items[0]!.bev;
  controls.setIconStatus(bev.id, 'completed');
  await start(`/lists?tab=${tab}`);
  expect(await screen.findAllByRole('image', { name: bev.name, includeHiddenElements: true })).not.toHaveLength(0);
});

it('shows each tab’s empty state, and Recommended locked below 3 rankings', async () => {
  controls.emptyUser();
  await start('/lists?tab=bevd');
  expect(await screen.findByText('Add your first Bev')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Want to Try'));
  expect(await screen.findByText('Nothing saved yet')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('For you'));
  expect(await screen.findByText('Rank 3 Bevs to see recommendations')).toBeTruthy();
});

it('removes from Want to Try optimistically, and rolls back on error', async () => {
  const target = (await api.wantToTry.list()).items[0]!;
  await start('/lists?tab=want');
  await screen.findByRole('button', { name: target.bev.name });
  controls.setLatency(400);
  controls.failNext('network', 'wantToTry.remove');
  await fireEvent.press(screen.getAllByLabelText('Saved to Want to Try')[0]!);
  // Gone before the server answers…
  await waitFor(() => expect(screen.queryByRole('button', { name: target.bev.name })).toBeNull(), { timeout: 300 });
  // …and back when it fails.
  expect(await screen.findByRole('button', { name: target.bev.name }, { timeout: 3000 })).toBeTruthy();
});

it('opens the row actions sheet with Bev it again, Edit note and Remove', async () => {
  const first = (await api.rankings.listMine()).items[0]!;
  await start();
  await fireEvent.press(await screen.findByLabelText(`More for ${first.bev.name}`));
  expect(await screen.findByLabelText('Bev it again')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Remove from Bev'd"));
  expect(await screen.findByText(`Remove ${first.bev.name}?`)).toBeTruthy();
});

it('Bev it again opens the ranking flow in re-rank mode, once the sheet has finished closing', async () => {
  const first = (await api.rankings.listMine()).items[0]!;
  const r = await start();
  await fireEvent.press(await screen.findByLabelText(`More for ${first.bev.name}`));
  await screen.findByLabelText('Bev it again');
  const dismiss = grabModalDismiss();
  await fireEvent.press(screen.getByLabelText('Bev it again'));
  // Closing, not closed: pushing a screen now would push it under a Modal that is still presented.
  expect(r.path()).toBe('/lists');
  await waitFor(() => expect(screen.queryByTestId('sheet')).toBeNull());
  expect(r.path()).toBe('/lists');
  await act(() => dismiss());
  expect(r.path()).toBe(`/rank/${first.bevId}?mode=rerank`);
});

it('cycles the sort Score, Recent, Name and keeps the filters on screen', async () => {
  const recent = (await api.rankings.listMine({ sort: 'recent' })).items[0]!;
  const byName = (await api.rankings.listMine({ sort: 'name' })).items[0]!;
  await start();
  await screen.findByLabelText(/^1\. /);
  const firstRowLabel = () => screen.getAllByLabelText(/^\d+\. /)[0]!.props.accessibilityLabel as string;

  await fireEvent.press(screen.getByLabelText('Sort by Score'));
  expect(await screen.findByLabelText('Sort by Recent')).toBeTruthy();
  await waitFor(() => expect(firstRowLabel().endsWith(`. ${recent.bev.name}`)).toBe(true));
  expect(screen.getByLabelText('Reaction')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Sort by Recent'));
  expect(await screen.findByLabelText('Sort by Name')).toBeTruthy();
  await waitFor(() => expect(firstRowLabel().endsWith(`. ${byName.bev.name}`)).toBe(true));
  expect(screen.getByLabelText('Reaction')).toBeTruthy();
});

// BEV-11: the gut-check filter was labelled "Bucket", an internal word that says nothing about what it filters.
describe('the Reaction filter', () => {
  it('is named Reaction on its pill and its sheet, and the pill takes the chosen reaction', async () => {
    await start();
    await fireEvent.press(await screen.findByRole('button', { name: 'Reaction' }));
    expect(await screen.findByRole('header', { name: 'Reaction' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All reactions' })).toBeTruthy();
    expect(screen.queryByText(/bucket/i)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Loved' }));
    expect(await screen.findByRole('button', { name: 'Loved' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reaction' })).toBeNull();
  });

  it('says "reaction", not "bucket", when the filters match nothing', async () => {
    controls.emptyUser();
    await start();
    await fireEvent.press(await screen.findByRole('button', { name: 'Reaction' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Loved' }));
    expect(await screen.findByText('No Bevs match these filters')).toBeTruthy();
    expect(screen.getByText('Try another reaction or category.')).toBeTruthy();
    expect(screen.queryByText(/bucket/i)).toBeNull();
  });

  it('is the Reaction section of the Filters sheet', async () => {
    await start();
    await fireEvent.press(await screen.findByRole('button', { name: 'Filters' }));
    expect(await screen.findByRole('header', { name: 'Reaction' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All reactions' })).toBeTruthy();
    expect(screen.queryByText(/bucket/i)).toBeNull();
  });
});

it('formats the Recommended summary line', () => {
  const now = new Date('2026-10-11T12:00:00Z');
  expect(basedOnLine(12, '2026-10-11T10:00:00Z', now)).toBe("Based on 12 Bevs you've ranked · Updated 2 hours ago");
  expect(basedOnLine(1, '2026-10-11T12:00:00Z', now)).toBe("Based on 1 Bev you've ranked · Updated just now");
});

describe("Bev'd category progress (M-08)", () => {
  const sum = (rows: { ranked: number; total: number }[]) =>
    rows.reduce((t, r) => ({ ranked: t.ranked + r.ranked, total: t.total + r.total }), { ranked: 0, total: 0 });

  it('shows every visible category summed as All Bevs, and the scoped category once one is picked', async () => {
    const progress = await api.stats.getCategoryProgress();
    const all = sum(progress);
    expect(all.ranked).toBeGreaterThan(0);
    await start();
    const strip = await screen.findByRole('button', { name: new RegExp(`^All Bevs, ${all.ranked} of ${all.total} tried`) });

    await fireEvent.press(strip);
    expect(await screen.findByRole('header', { name: 'Your collection' })).toBeTruthy();
    const target = progress.find((r) => r.ranked > 0)!;
    const label = categoryById(target.categoryId).label;
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${label}, .*Show only ${label}$`) }));

    expect(
      await screen.findByRole('button', { name: new RegExp(`^${label}, ${target.ranked} of ${target.total} tried`) }),
    ).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Your collection' })).toBeNull();
  });

  it('counts down when a ranking is removed', async () => {
    const all = sum(await api.stats.getCategoryProgress());
    const first = (await api.rankings.listMine()).items[0]!;
    await start();
    await screen.findByRole('button', { name: new RegExp(`^All Bevs, ${all.ranked} of `) });

    await fireEvent.press(await screen.findByLabelText(`More for ${first.bev.name}`));
    await fireEvent.press(await screen.findByLabelText("Remove from Bev'd"));
    await fireEvent.press(await screen.findByLabelText(`Remove ${first.bev.name}`));

    expect(
      await screen.findByRole('button', { name: new RegExp(`^All Bevs, ${all.ranked - 1} of ${all.total} tried`) }),
    ).toBeTruthy();
  });

  it('still shows the strip with nothing ranked', async () => {
    controls.emptyUser();
    const all = sum(await api.stats.getCategoryProgress());
    await start('/lists?tab=bevd');
    expect(await screen.findByText(`All Bevs · 0 of ${all.total} tried · 0%`)).toBeTruthy();
  });
});
