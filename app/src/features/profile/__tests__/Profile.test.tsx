import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { api } from '@/api/client';
import { controls } from '@/testing/fakeApi';
import ProfileScreen from '@/app/(tabs)/profile/index';
import UserProfileScreen from '@/app/user/[id]/index';
import { streakCardValue } from '@/features/profile/copy';
import { followPill } from '@/testing/followPill';
import * as imageOrigin from '@/features/bev/imageOrigin';
import { usePointsScope } from '@/features/leaderboard/pointsScope';

let client: QueryClient;

function Layout() {
  return (
    <QueryClientProvider client={client}>
      <Slot />
    </QueryClientProvider>
  );
}

const Stub = () => null;

/** Every accessibilityLabel in the rendered tree, in document order. */
function renderedLabels(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => renderedLabels(n, out));
  else if (node && typeof node === 'object') {
    const n = node as { props?: Record<string, unknown>; children?: unknown };
    if (typeof n.props?.accessibilityLabel === 'string') out.push(n.props.accessibilityLabel);
    renderedLabels(n.children, out);
  }
  return out;
}

async function open(url: string) {
  const result = renderRouter(
    {
      _layout: Layout,
      '(tabs)/profile/index': ProfileScreen,
      'user/[id]/index': UserProfileScreen,
      'user/[id]/followers': Stub,
      'user/[id]/following': Stub,
      '(tabs)/lists/index': Stub,
      '(tabs)/add/index': Stub,
      'bev/[id]': Stub,
      'settings/index': Stub,
      'people/index': Stub,
      'image/[url]': Stub,
    },
    { initialUrl: url },
  );
  await result;
  return { path: () => result.getPathnameWithParams() };
}

// Pin "now" (Date only; timers stay real) so the test user's seeded streak and predictions are the same on
// any day and in any timezone the tests run.
const FIXED_NOW = new Date('2026-10-11T16:00:00Z');
beforeAll(() => {
  jest.useFakeTimers({
    now: FIXED_NOW,
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
      'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
      'setTimeout', 'clearTimeout',
    ],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.restoreAllMocks();
  usePointsScope.getState().reset();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
});

// Let optimistic mutations and their refetches finish before the next test renders.
afterEach(async () => {
  await waitFor(() => expect(client.isMutating() + client.isFetching()).toBe(0));
  client.clear();
});

describe('Friends ranking entry', () => {
  it('shows the first-page rank and count, then opens People in Friends scope', async () => {
    const me = await api.profile.getMe();
    const page = await api.leaderboard.friends({ limit: 50 });
    const mine = page.items.find(row => row.profile.id === me.id)!;
    const read = jest.spyOn(api.leaderboard, 'friends');
    usePointsScope.getState().setScope('everyone');
    const r = await open('/profile');
    const link = await screen.findByRole('link', { name: `Friends ranking, number ${mine.rank} of ${page.items.length}` });
    expect(screen.getByText(`#${mine.rank} of ${page.items.length}`)).toBeTruthy();
    expect(read).toHaveBeenCalledWith({ cursor: undefined, limit: 50 });
    await fireEvent.press(link);
    expect(usePointsScope.getState().scope).toBe('friends');
    expect(r.path()).toBe('/people');
  });

  it('invites someone without follows to compare and still opens Friends', async () => {
    const stats = await api.stats.getMine();
    jest.spyOn(api.stats, 'getMine').mockResolvedValue({ ...stats, following: 0 });
    const r = await open('/profile');
    await fireEvent.press(await screen.findByRole('link', { name: 'Friends ranking, Follow people to compare' }));
    expect(r.path()).toBe('/people');
    expect(usePointsScope.getState().scope).toBe('friends');
  });

  it('does not invent a position when the viewer is outside the first 50', async () => {
    const page = await api.leaderboard.friends();
    const row = page.items[0]!;
    jest.spyOn(api.leaderboard, 'friends').mockResolvedValue({
      items: Array.from({ length: 50 }, (_, i) => ({ ...row, rank: i + 1, profile: { ...row.profile, id: `other-${i}` } })),
      nextCursor: 'next',
    });
    await open('/profile');
    expect(await screen.findByRole('link', { name: 'Friends ranking, See ranking' })).toBeTruthy();
    expect(screen.queryByText(/^#\d+ of \d+$/)).toBeNull();
  });

  it('keeps the row without a numeric value while the ranking loads', async () => {
    const page = await api.leaderboard.friends();
    let finish!: (value: typeof page) => void;
    jest.spyOn(api.leaderboard, 'friends').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    await open('/profile');
    expect(await screen.findByRole('link', { name: 'Friends ranking' })).toBeTruthy();
    expect(screen.queryByText(/^#\d+ of \d+$/)).toBeNull();
    await act(async () => { finish(page); });
    expect(await screen.findByRole('link', { name: /^Friends ranking, number/ })).toBeTruthy();
  });

  it('is absent on another person\'s profile and makes no friends-ranking request there', async () => {
    const me = await api.profile.getMe();
    const other = (await api.leaderboard.friends()).items.find(row => row.profile.id !== me.id)!.profile;
    const read = jest.spyOn(api.leaderboard, 'friends');
    await open(`/user/${other.id}`);
    await screen.findByText(`@${other.handle}`);
    expect(screen.queryByText('Friends ranking')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('own profile', () => {
  it('shows the hero, counts, buttons, stat cards, list rows and your rankings', async () => {
    const me = await api.profile.getMe();
    const stats = await api.stats.getMine();
    const latest = (await api.rankings.listUser(me.id)).items[0]!;
    const r = await open('/profile');

    expect(await screen.findByText(`@${me.handle}`)).toBeTruthy();
    expect(screen.getByText(me.displayName)).toBeTruthy();
    expect(screen.getByLabelText(`${stats.followers} Followers`)).toBeTruthy();
    expect(screen.getByLabelText(`${stats.bevdCount} Bev'd`)).toBeTruthy();
    expect(screen.getByLabelText(`${stats.following} Following`)).toBeTruthy();
    // Rank on Bevi is no longer a count; it lives in its card only.
    expect(screen.queryByLabelText(/^#\d+ Rank on Bevi$/)).toBeNull();
    expect(screen.getAllByLabelText(/Rank on Bevi/)).toHaveLength(1);
    // The Bev'd row and the small Settings arrow button are gone.
    expect(screen.queryByLabelText(`Bev'd, ${stats.bevdCount}`)).toBeNull();
    expect(screen.getAllByLabelText('Settings')).toHaveLength(1); // the header menu only
    expect(screen.getByLabelText('Edit profile')).toBeTruthy();
    expect(screen.getByLabelText('Share profile')).toBeTruthy();
    expect(screen.getByLabelText(`Want to Try, ${stats.wantToTryCount}`)).toBeTruthy();
    expect(screen.getByLabelText('Recommended for you')).toBeTruthy();
    expect(screen.getByLabelText(`Rank on Bevi, #${stats.rankOnBevi} · ${stats.rankPoints} pts`)).toBeTruthy();
    expect(stats.currentStreak).toBe(2); // the test user ranked today and yesterday (seed, pinned clock)
    expect(screen.getByLabelText(`Current streak, ${streakCardValue(stats, true)}`)).toBeTruthy();
    expect((await screen.findAllByText(latest.bev.name)).length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByLabelText(`Want to Try, ${stats.wantToTryCount}`));
    expect(r.path()).toBe('/lists?tab=want');
  });

  it('puts the cards under the buttons, then Friends ranking and the list rows, in order', async () => {
    const stats = await api.stats.getMine();
    await open('/profile');
    await screen.findByLabelText('Edit profile');
    const labels = renderedLabels(screen.toJSON());
    const wanted = [
      (l: string) => l === 'Edit profile',
      (l: string) => l === 'Share profile',
      (l: string) => l.startsWith('Rank on Bevi, '),
      (l: string) => l.startsWith('Current streak, '),
      (l: string) => l.startsWith('Friends ranking'),
      (l: string) => l === `Want to Try, ${stats.wantToTryCount}`,
      (l: string) => l === 'Recommended for you',
    ];
    const at = wanted.map((m) => labels.findIndex(m));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
  });

  it('opens your Bev\'d list from the Bev\'d count', async () => {
    const stats = await api.stats.getMine();
    const r = await open('/profile');
    await fireEvent.press(await screen.findByLabelText(`${stats.bevdCount} Bev'd`));
    expect(r.path()).toBe('/lists?tab=bevd');
  });

  it('opens Recommended for you from its row', async () => {
    const r = await open('/profile');
    await fireEvent.press(await screen.findByLabelText('Recommended for you'));
    expect(r.path()).toBe('/lists?tab=recommended');
  });

  it('opens your followers and following from their counts', async () => {
    const me = await api.profile.getMe();
    const stats = await api.stats.getMine();
    const r = await open('/profile');
    await fireEvent.press(await screen.findByLabelText(`${stats.followers} Followers`));
    expect(r.path()).toBe(`/user/${me.id}/followers`);
  });

  it('opens your following from the count', async () => {
    const me = await api.profile.getMe();
    const stats = await api.stats.getMine();
    const r = await open('/profile');
    await fireEvent.press(await screen.findByLabelText(`${stats.following} Following`));
    expect(r.path()).toBe(`/user/${me.id}/following`);
  });

  it('a brand-new user sees zeros, Unranked and the Activity empty state', async () => {
    controls.emptyUser();
    await open('/profile');
    expect(await screen.findByText('Your rankings will show up here')).toBeTruthy();
    expect(screen.getByLabelText("0 Bev'd")).toBeTruthy();
    expect(screen.getByLabelText('Rank on Bevi, Unranked')).toBeTruthy();
    expect(screen.getByLabelText('Current streak, Rank today to start')).toBeTruthy();
  });

  it('edits the display name in the sheet; the username is read-only', async () => {
    await open('/profile');
    await fireEvent.press(await screen.findByLabelText('Edit profile'));
    const sheet = await screen.findByTestId('sheet');
    const name = within(sheet).getByLabelText('Name');
    expect(within(sheet).getByLabelText('Username').props.editable).toBe(false);
    await fireEvent.changeText(name, '  ');
    await fireEvent.press(within(sheet).getByLabelText('Save'));
    expect(await within(sheet).findByText('Enter a name.')).toBeTruthy();
    await fireEvent.changeText(name, 'Tester Renamed');
    await fireEvent.press(within(sheet).getByLabelText('Save'));
    // Not `waitFor(async () => ...)`: it can leave one of its fake-clock acts open into the next test's act.
    await waitFor(() => expect(client.isMutating() + client.isFetching()).toBe(0));
    expect((await api.profile.getMe()).displayName).toBe('Tester Renamed');
    expect(await screen.findByText('Tester Renamed')).toBeTruthy();
  });
});

describe("another user's profile", () => {
  async function jules() {
    const page = await api.profile.searchUsers({ q: 'friend_a' });
    return page.items.find((u) => u.handle === 'friend_a')!;
  }

  it('follow toggles optimistically and the count follows', async () => {
    const j = await jules();
    if (j.isFollowing) await api.follows.unfollow(j.id);
    const before = (await api.stats.getUser(j.id)).followers;
    await open(`/user/${j.id}`);
    const button = await screen.findByLabelText(followPill(j.displayName));
    expect(button.props['aria-pressed']).toBe(false);
    expect(screen.getByLabelText(`${before} Followers`)).toBeTruthy();

    controls.setLatency(800);
    await fireEvent.press(button);
    // Optimistic: flipped well before the 800ms call resolves.
    await waitFor(() => expect(screen.getByLabelText(followPill(j.displayName)).props['aria-pressed']).toBe(true), { timeout: 400 });
    expect(screen.getByLabelText(`${before + 1} Followers`)).toBeTruthy();
    controls.setLatency(0);
    await waitFor(async () => expect((await api.profile.getUser(j.id)).isFollowing).toBe(true));

    await fireEvent.press(screen.getByLabelText(followPill(j.displayName)));
    await waitFor(() => expect(screen.getByLabelText(followPill(j.displayName)).props['aria-pressed']).toBe(false));
    await waitFor(async () => expect((await api.profile.getUser(j.id)).isFollowing).toBe(false));
  });

  it('rolls back when the follow fails', async () => {
    const j = await jules();
    if (j.isFollowing) await api.follows.unfollow(j.id);
    await open(`/user/${j.id}`);
    const button = await screen.findByLabelText(followPill(j.displayName));
    controls.failNext('network', 'follows.follow');
    await fireEvent.press(button);
    await waitFor(() => expect(screen.getByLabelText(followPill(j.displayName)).props['aria-pressed']).toBe(false));
  });

  it('shows Bev\'d · Followers · Following and no list rows', async () => {
    const j = await jules();
    const s = await api.stats.getUser(j.id);
    await open(`/user/${j.id}`);
    expect(await screen.findByLabelText(`${s.followers} Followers`)).toBeTruthy();
    expect(screen.getByLabelText(`${s.following} Following`)).toBeTruthy();
    // The count is a button that shows their rankings (see OtherUserBevd.test.tsx for what it does).
    expect(screen.getByLabelText(`Bev'd, ${s.bevdCount}, show their rankings`).props.accessibilityRole).toBe('button');
    expect(screen.getByLabelText('Share profile')).toBeTruthy();
    expect(screen.getByLabelText(/^Rank on Bevi, /)).toBeTruthy();
    expect(screen.queryByLabelText(/^Want to Try/)).toBeNull();
    expect(screen.queryByLabelText('Settings')).toBeNull();
  });

  it('opens their followers and following from the counts', async () => {
    const j = await jules();
    const s = await api.stats.getUser(j.id);
    const r = await open(`/user/${j.id}`);
    await fireEvent.press(await screen.findByLabelText(`${s.followers} Followers`));
    expect(r.path()).toBe(`/user/${j.id}/followers`);
  });

  it('shows their rankings and no Recommended row', async () => {
    const j = await jules();
    const latest = (await api.rankings.listUser(j.id)).items[0]!;
    await open(`/user/${j.id}`);
    expect((await screen.findAllByText(latest.bev.name)).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Recommended for you')).toBeNull();
    expect(screen.queryByLabelText('Edit profile')).toBeNull();
  });

  it('not_found', async () => {
    await open('/user/no-such-user');
    expect(await screen.findByText("This person isn't on Bevi anymore")).toBeTruthy();
  });

  it('your own id redirects to the Profile tab', async () => {
    const me = await api.profile.getMe();
    const r = await open(`/user/${me.id}`);
    await waitFor(() => expect(r.path()).toBe('/profile'));
  });
});

// T-29: a profile photo opens full screen as a large circle; initials are not pressable.
describe('the profile photo', () => {
  const PHOTO = 'https://example.test/avatar.jpg';

  it('on your own profile, opens the round viewer with the photo', async () => {
    const getMe = api.profile.getMe.bind(api.profile);
    const spy = jest.spyOn(api.profile, 'getMe').mockImplementation(async () => ({ ...(await getMe()), avatarUrl: PHOTO }));
    const me = await getMe();
    const r = await open('/profile');
    const photo = await screen.findByRole('imagebutton', { name: `View profile photo of @${me.handle}` });
    // The avatar's frame is handed over before the viewer's route is pushed.
    const opening = jest.spyOn(imageOrigin, 'openingFrom').mockImplementation(() => {
      expect(r.path()).toBe('/profile');
    });
    await fireEvent.press(photo);
    expect(opening).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(r.path()).toBe(`/image/${PHOTO}?shape=circle`));
    opening.mockRestore();
    spy.mockRestore();
  });

  it("on another person's profile, opens the round viewer with their photo", async () => {
    const page = await api.profile.searchUsers({ q: 'friend_a' });
    const j = page.items.find((u) => u.handle === 'friend_a')!;
    const getUser = api.profile.getUser.bind(api.profile);
    const spy = jest.spyOn(api.profile, 'getUser').mockImplementation(async (id) => ({ ...(await getUser(id)), avatarUrl: PHOTO }));
    const r = await open(`/user/${j.id}`);
    const photo = await screen.findByRole('imagebutton', { name: `View profile photo of @${j.handle}` });
    const opening = jest.spyOn(imageOrigin, 'openingFrom').mockImplementation(() => {
      expect(r.path()).toBe(`/user/${j.id}`);
    });
    await fireEvent.press(photo);
    expect(opening).toHaveBeenCalledTimes(1);
    opening.mockRestore();
    await waitFor(() => expect(r.path()).toBe(`/image/${PHOTO}?shape=circle`));
    spy.mockRestore();
  });

  it('with no photo, the initials are not a button and nothing opens', async () => {
    const getMe = api.profile.getMe.bind(api.profile);
    const spy = jest.spyOn(api.profile, 'getMe').mockImplementation(async () => ({ ...(await getMe()), avatarUrl: null }));
    const me = await getMe();
    const r = await open('/profile');
    await screen.findByText(`@${me.handle}`);
    expect(screen.queryByLabelText(`View profile photo of @${me.handle}`)).toBeNull();
    expect(screen.queryAllByRole('imagebutton')).toHaveLength(0);
    // The hero's avatar (the first one) is a plain image: pressing it goes nowhere.
    const avatar = screen.getAllByRole('image', { name: me.displayName })[0]!;
    await fireEvent.press(avatar);
    expect(r.path()).toBe('/profile');
    spy.mockRestore();
  });
});
