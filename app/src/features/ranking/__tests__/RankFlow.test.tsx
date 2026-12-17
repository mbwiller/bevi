import { draftEpoch, loadRankingDraft, saveRankingDraft, clearWorkDrafts } from '@/features/drafts/storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { maxAnchoredComparisons, maxComparisons, storedScore } from '@bevi/ranking';
import { ApiError, BUCKET_LABEL, type BevSummary, type Bucket, type SubmitRankingResult } from '@bevi/shared';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { formatScore } from '@/lib/format';
import { controls } from '@/testing/fakeApi';
import { milkTea, seedMilkTea } from '@/testing/fakeApi/milkTea';
import { grabModalDismiss } from '@/testing/modalDismiss';
import { pickImage, preparePhoto } from '@/features/create-bev/photo';
import type { PreparedPhoto } from '@/features/create-bev/photoCommon';

import { RankFlow } from '../RankFlow';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockRouter = { canGoBack: () => true, back: mockBack, replace: mockReplace, push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/features/create-bev/photo', () => ({
  ...jest.requireActual('@/features/create-bev/photo'),
  pickImage: jest.fn(),
  preparePhoto: jest.fn(),
}));
const mockPick = jest.mocked(pickImage);
const mockPrepare = jest.mocked(preparePhoto);
const POST_PHOTO: PreparedPhoto = { uri: 'file://personal-photo.jpg', file: new Uint8Array([255, 216, 255, 217]), mimeType: 'image/jpeg', width: 600, height: 800 };
// Reduce Motion is off unless a test turns it on (then the score shows without the count-up).
let mockReduced = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduced,
}));

// The FakeApi computes its aggregates on the first read after a reset, which can take a moment.
configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(30000);
let client: QueryClient;

beforeEach(async () => {
  await clearWorkDrafts();
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
  mockPick.mockResolvedValue({ uri: 'file://selected.jpg', width: 1800, height: 2400, mimeType: 'image/jpeg' });
  mockPrepare.mockResolvedValue(POST_PHOTO);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  mockBack.mockClear();
  mockReplace.mockClear();
  mockPick.mockReset();
  mockPrepare.mockReset();
});

/** Unranked, non-alcoholic Bevs for the test user. */
async function unranked(n: number): Promise<BevSummary[]> {
  const out: BevSummary[] = [];
  for (const q of ['a', 'e', 'o']) {
    const page = await api.bevs.search({ q, limit: 100 });
    for (const b of page.items) {
      if (out.length >= n) return out;
      if (out.some((o) => o.id === b.id)) continue;
      const full = await api.bevs.get(b.id);
      if (!full.myRanking && !['beer', 'wine', 'spirits_cocktails'].includes(b.categoryId)) out.push(b);
    }
  }
  return out;
}

async function renderRank(bevId: string, detailIfRanked = false, returnToDetail = false) {
  await render(
    <QueryClientProvider client={client}>
      <RankFlow bevId={bevId} detailIfRanked={detailIfRanked} returnToDetail={returnToDetail} />
    </QueryClientProvider>,
  );
}

/** Gut check: pick the bucket, wait for the pour and the list. */
async function chooseBucket(label: string) {
  await screen.findByText('How was it?');
  await fireEvent.press(screen.getByLabelText(label));
}

/** Always prefer the new Bev until placement ends (it goes to the top: insertIndex 0). */
async function answerAllNewBetter(name: string) {
  await screen.findByText('Which was better?', {}, { timeout: 3000 });
  for (;;) {
    const next = await waitFor(() => {
      const el = screen.queryByLabelText(`${name}, candidate`) ?? screen.queryByLabelText('Save');
      if (!el) throw new Error('waiting for the next step');
      return el;
    });
    if (screen.queryByLabelText('Save')) return;
    await fireEvent.press(next);
  }
}

// BEV-9: the scale's best end is on the right. The row is `flexDirection: 'row'`, so render order is left to right.
it('gut check lists the buckets worst to best, with "Loved it" last (rightmost)', async () => {
  const [bev] = await unranked(1);
  await renderRank(bev!.id);
  await screen.findByText('How was it?');
  const bucketLabels: string[] = Object.values(BUCKET_LABEL);
  const row = screen
    .getAllByRole('button')
    .map((b) => b.props.accessibilityLabel as string)
    .filter((label) => bucketLabels.includes(label));
  expect(row).toEqual(['Not for me', 'It was okay', 'Loved it']);
});

it('gut check → comparisons → note → submit with expectedBucketSize → result', async () => {
  const [bev] = await unranked(1);
  const loved = await api.rankings.listBucket('LOVED');
  expect(loved.length).toBeGreaterThan(1);
  const submit = jest.spyOn(api.rankings, 'submitRanking');

  await renderRank(bev!.id);
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev!.name);

  await fireEvent.changeText(screen.getByLabelText('Note'), 'Crisp and bright');
  await fireEvent.press(screen.getByLabelText('Save'));

  await screen.findByText('Done');
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit.mock.calls[0]![0]).toMatchObject({
    bevId: bev!.id,
    bucket: 'LOVED' satisfies Bucket,
    insertIndex: 0,
    expectedBucketSize: loved.length,
    note: 'Crisp and bright',
  });
  expect(submit.mock.calls[0]![0].comparisons.length).toBeGreaterThan(0);
  expect(screen.getByText(new RegExp(`^#1 of ${loved.length + 1} in Loved · \\d+\\.\\d$`))).toBeTruthy();
});

it('returns a newly created Bev to its detail after its first ranking', async () => {
  const [bev] = await unranked(1);
  await renderRank(bev!.id, false, true);
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev!.name);
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/bev/[id]', params: { id: bev!.id } }));
});

it('an empty bucket skips comparisons: "First one in …"', async () => {
  const [bev] = await unranked(1);
  controls.emptyUser();
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await renderRank(bev!.id);
  await chooseBucket('It was okay');
  await screen.findByText('First one in Fine', {}, { timeout: 3000 });
  await fireEvent.press(screen.getByLabelText('Skip caption'));
  await screen.findByText(/^#1 of 1 in Fine · /);
  expect(submit.mock.calls[0]![0]).toEqual({ bevId: bev!.id, bucket: 'FINE', insertIndex: 0, expectedBucketSize: 0, comparisons: [] });
});

it('a conflict refetches the bucket and restarts placement', async () => {
  const [bev, other] = await unranked(2);
  const loved = await api.rankings.listBucket('LOVED');
  const submit = jest.spyOn(api.rankings, 'submitRanking');

  await renderRank(bev!.id);
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev!.name);

  // Meanwhile, another device adds a Bev to Loved.
  await api.rankings.submitRanking({ bevId: other!.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: loved.length, comparisons: [] });
  submit.mockClear();

  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText("Your list changed, let's redo this one");
  await answerAllNewBetter(bev!.name);
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');

  expect(submit).toHaveBeenCalledTimes(2);
  expect(submit.mock.calls[0]![0].expectedBucketSize).toBe(loved.length);
  expect(submit.mock.calls[1]![0].expectedBucketSize).toBe(loved.length + 1);
  expect(screen.getByText(new RegExp(`^#1 of ${loved.length + 2} in Loved`))).toBeTruthy();
});

it('offline on save keeps the placement and retries', async () => {
  const [bev] = await unranked(1);
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await renderRank(bev!.id);
  await chooseBucket('Not for me');
  await waitFor(() => expect(screen.queryByText('How was it?')).toBeNull(), { timeout: 3000 });
  if (!screen.queryByText(/^#\d+ of \d+ in Didn't like$/) && !screen.queryByText(/^First one in/)) await answerAllNewBetter(bev!.name);

  controls.failNext('network', 'rankings.submitRanking');
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText("You're offline");
  await fireEvent.press(screen.getByLabelText('Retry'));
  await screen.findByText('Done');
  expect(submit).toHaveBeenCalledTimes(2);
  expect(submit.mock.calls[1]![0]).toEqual(submit.mock.calls[0]![0]);
});

it('re-ranks a Bev already ranked with rerankBev, excluding it from expectedBucketSize', async () => {
  const loved = await api.rankings.listBucket('LOVED');
  const target = loved[loved.length - 1]!;
  const { name } = await api.bevs.get(target);
  const rerank = jest.spyOn(api.rankings, 'rerankBev');
  await renderRank(target);
  await chooseBucket('Loved it');
  await answerAllNewBetter(name);
  await fireEvent.press(screen.getByLabelText('Skip caption'));
  await screen.findByText('Done');
  expect(rerank.mock.calls[0]![0]).toMatchObject({ bevId: target, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: loved.length - 1 });
  expect(screen.getByText(new RegExp(`^#1 of ${loved.length} in Loved`))).toBeTruthy();
});

it('closing mid-flow asks before discarding', async () => {
  const [bev] = await unranked(1);
  await renderRank(bev!.id);
  await chooseBucket('Loved it');
  await screen.findByText('Which was better?', {}, { timeout: 3000 });
  await fireEvent.press(screen.getByLabelText('Discard ranking'));
  expect(await screen.findByText('Discard this ranking?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Keep ranking'));
  await waitFor(() => expect(screen.queryByText('Discard this ranking?')).toBeNull());
  expect(screen.getByText('Which was better?')).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Discard ranking'));
  const discard = await screen.findByLabelText('Discard');
  const dismiss = grabModalDismiss();
  await fireEvent.press(discard);
  // Closing, not closed: leaving now would pop the screen under a Modal that is still presented.
  expect(mockBack).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByText('Discard this ranking?')).toBeNull());
  expect(mockBack).not.toHaveBeenCalled();
  await act(() => dismiss());
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('shows "Not available" for an age-restricted Bev', async () => {
  controls.signInAs('minor_user');
  jest.spyOn(api.bevs, 'get').mockRejectedValue(new ApiError('age_restricted', 'Not available'));
  await renderRank('any-bev');
  expect(await screen.findByText('Not available')).toBeTruthy();
  expect(screen.queryByLabelText('Retry')).toBeNull();
});

/** Runs to the note step in Loved (always preferring the new Bev). */
async function toNote(bev: BevSummary) {
  await renderRank(bev.id);
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev.name);
}

it('a conflict without detail on a Bev ranked elsewhere switches to rerankBev', async () => {
  const [bev] = await unranked(1);
  const loved = await api.rankings.listBucket('LOVED');
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  const rerank = jest.spyOn(api.rankings, 'rerankBev');
  await toNote(bev!);

  // Another device ranks this Bev in Fine; the server answers a bare conflict (no detail).
  const fine = await api.rankings.listBucket('FINE');
  await api.rankings.submitRanking({ bevId: bev!.id, bucket: 'FINE', insertIndex: 0, expectedBucketSize: fine.length, comparisons: [] });
  submit.mockClear();
  submit.mockRejectedValueOnce(new ApiError('conflict', 'Already ranked'));

  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText("Your list changed, let's redo this one");
  await answerAllNewBetter(bev!.name);
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(submit).toHaveBeenCalledTimes(1);
  expect(rerank).toHaveBeenCalledTimes(1);
  // The Bev is in Fine, so Loved's size is unchanged.
  expect(rerank.mock.calls[0]![0]).toMatchObject({ bevId: bev!.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: loved.length });
});

it('a conflict whose bucket refetch fails shows the error instead of restarting on the stale list', async () => {
  const [bev] = await unranked(1);
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await toNote(bev!);
  submit.mockRejectedValueOnce(new ApiError('conflict', 'Your list changed'));
  // Both list reads fail (listBucketBevs falls back to listBucket since M-21's anchored placement).
  jest.spyOn(api.rankings, 'listBucketBevs').mockRejectedValue(new ApiError('network', 'offline'));
  jest.spyOn(api.rankings, 'listBucket').mockRejectedValue(new ApiError('network', 'offline'));

  await fireEvent.press(screen.getByLabelText('Save'));
  expect(await screen.findByText("You're offline")).toBeTruthy();
  expect(screen.queryByText("Your list changed, let's redo this one")).toBeNull();
  expect(screen.getByText(/^#1 of \d+ in Loved$/)).toBeTruthy();
});

it('a validation error on the note shows on the field and keeps the placement', async () => {
  const [bev] = await unranked(1);
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await toNote(bev!);
  submit.mockRejectedValueOnce(new ApiError('validation', 'Notes are up to 140 characters', { field: 'note' }));
  await fireEvent.press(screen.getByLabelText('Save'));
  expect(await screen.findByText('Notes are up to 140 characters')).toBeTruthy();
  expect(screen.getByText(/^#1 of \d+ in Loved$/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(submit.mock.calls[1]![0]).toEqual(submit.mock.calls[0]![0]);
});

it('any other validation error restarts placement on a fresh list', async () => {
  const [bev] = await unranked(1);
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await toNote(bev!);
  submit.mockRejectedValueOnce(new ApiError('validation', 'insertIndex out of range', { field: 'insertIndex' }));
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText("That didn't go through, let's redo this one");
  expect(warn).toHaveBeenCalled();
  expect(screen.getByText('Which was better?')).toBeTruthy();
});

it('entered from a search tap (entry=search), an already-ranked Bev opens its detail', async () => {
  const [target] = await api.rankings.listBucket('LOVED');
  await renderRank(target!, true);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/bev/[id]', params: { id: target } }));
  expect(screen.queryByText('How was it?')).toBeNull();
});

it('entered from a search tap, an unranked Bev goes straight to the gut check', async () => {
  const [bev] = await unranked(1);
  await renderRank(bev!.id, true);
  expect(await screen.findByText('How was it?')).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
});

it('keeps the result open from Search and retries only the private reason after an offline response', async () => {
  controls.emptyUser();
  await api.profile.updateMe({ onboarded: true });
  const bevId = milkTea.first;
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  const answer = jest.spyOn(api.recs, 'setTasteFeedback');
  await renderRank(bevId, true);
  await chooseBucket('Not for me');
  await fireEvent.press(await screen.findByLabelText('Save'));
  await screen.findByText('What put you off?');
  expect(mockReplace).not.toHaveBeenCalled();
  expect(answer).not.toHaveBeenCalled();
  const ranking = (await api.rankings.listMine()).items.find((r) => r.bevId === bevId)!;
  controls.failNext('network', 'recs.setTasteFeedback');
  await fireEvent.press(screen.getByLabelText('Too bitter'));
  expect(await screen.findByText('Couldn’t save your answer. You can try again or skip it.')).toBeTruthy();
  expect(screen.getByLabelText('Done')).toBeEnabled();
  await fireEvent.press(screen.getByLabelText('Retry answer'));
  await screen.findByText('Answer saved privately.');
  expect(answer).toHaveBeenCalledTimes(2);
  expect(answer).toHaveBeenLastCalledWith({ kind: 'ranking', bevId, rankingId: ranking.id, reason: 'too_bitter', orderAgain: null });
  await fireEvent.press(screen.getByLabelText('Bad preparation'));
  await screen.findByRole('button', { name: 'Bad preparation', selected: true });
  await fireEvent.press(screen.getByLabelText('Clear answer'));
  await screen.findByText('Answer cleared.');
  expect(answer).toHaveBeenLastCalledWith({ kind: 'ranking', bevId, rankingId: ranking.id, reason: null, orderAgain: null });
  expect(submit).toHaveBeenCalledTimes(1);
  expect((await api.tastings!.list(bevId)).items).toHaveLength(1);
  await fireEvent.press(screen.getByLabelText('Done'));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/bev/[id]', params: { id: bevId } });
});

it('lets me explicitly apply, edit and post a suggestion, then decline repeating the preparation', async () => {
  controls.emptyUser();
  await seedMilkTea(api);
  const session = (await api.getSession())!;
  const bevId = milkTea.candidate;
  const answer = jest.spyOn(api.recs, 'setTasteFeedback');
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await renderRank(bevId);
  await chooseBucket('It was okay');
  await screen.findByText('Oat milk · 50% sweet · Light ice');
  expect(screen.getByLabelText('Customize drink')).toBeTruthy();
  expect((await loadRankingDraft(session.userId, bevId))?.order).toBeUndefined();
  await fireEvent.press(screen.getByLabelText('Use these options'));
  expect(screen.queryByLabelText('Use these options')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Edit drink options'));
  await fireEvent.press(await screen.findByLabelText('Sweetness, 0%'));
  await fireEvent.press(screen.getByLabelText('Apply options'));
  expect(await screen.findByText('Oat milk · 0% sweet · Light ice')).toBeTruthy();
  expect(submit).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Skip caption'));
  await screen.findByText('Would you order it this way again?');
  expect(answer).not.toHaveBeenCalled();
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ order: { ...milkTea.order, sweetness: 0 } }));
  const ranking = (await api.rankings.listMine()).items.find((r) => r.bevId === bevId)!;
  await fireEvent.press(screen.getByLabelText('No'));
  await screen.findByText('Answer saved privately.');
  expect(answer).toHaveBeenCalledWith({ kind: 'ranking', bevId, rankingId: ranking.id, orderAgain: false, reason: null });
  expect(screen.getByRole('button', { name: 'No', selected: true })).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Yes'));
  await screen.findByRole('button', { name: 'Yes', selected: true });
  await fireEvent.press(screen.getByLabelText('Clear answer'));
  await screen.findByText('Answer cleared.');
  expect(answer).toHaveBeenLastCalledWith({ kind: 'ranking', bevId, rankingId: ranking.id, orderAgain: null, reason: null });
  expect(submit).toHaveBeenCalledTimes(1);
  expect((await api.tastings!.list(bevId)).items).toHaveLength(1);
});

it('never overwrites a draft with suggested options', async () => {
  controls.emptyUser();
  await seedMilkTea(api);
  const { userId } = (await api.getSession())!;
  const bevId = milkTea.candidate;
  await saveRankingDraft(userId, bevId, { note: 'Today', bucket: 'FINE', order: { ice: 'none' } }, draftEpoch());
  await renderRank(bevId);
  await fireEvent.press(await screen.findByLabelText('Resume draft'));
  await chooseBucket('It was okay');
  expect(await screen.findByText('No ice')).toBeTruthy();
  expect(screen.queryByLabelText('Use these options')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect((await api.tastings!.list(bevId)).items[0]?.order).toEqual({ ice: 'none' });
});

it('ignoring a suggestion saves as served and skips the repeat question', async () => {
  controls.emptyUser();
  await seedMilkTea(api);
  const bevId = milkTea.candidate;
  const answer = jest.spyOn(api.recs, 'setTasteFeedback');
  await renderRank(bevId);
  await chooseBucket('It was okay');
  await screen.findByLabelText('Use these options');
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(screen.queryByText('Would you order it this way again?')).toBeNull();
  expect((await api.tastings!.list(bevId)).items[0]?.order).toBeUndefined();
  expect(answer).not.toHaveBeenCalled();
});

it.each([false, undefined])('keeps ranking available when the taste capability is %s', async (enabled) => {
  controls.emptyUser();
  await seedMilkTea(api);
  controls.setAppConfig({ tasteFeedbackEnabled: enabled });
  await renderRank(milkTea.candidate);
  await chooseBucket('Not for me');
  await screen.findByLabelText('Save');
  expect(screen.queryByLabelText('Use these options')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(screen.queryByText('What put you off?')).toBeNull();
});

describe('the score on the note step (Reduce Motion: no count-up)', () => {
  beforeEach(() => {
    mockReduced = true;
  });
  afterEach(() => {
    mockReduced = false;
  });

  /** The note step shows the score and the place before anything is typed. */
  function expectRevealed(score: number, line: string) {
    expect(screen.getByLabelText(`Score ${formatScore(score)}`)).toBeTruthy();
    expect(screen.getByText(formatScore(score))).toBeTruthy();
    expect(screen.getByText(line)).toBeTruthy();
    expect(screen.getByLabelText('Note').props.value).toBe('');
  }

  /** The score the save came back with. */
  async function savedScore(spy: jest.SpyInstance): Promise<number> {
    const res = (await spy.mock.results[spy.mock.results.length - 1]!.value) as SubmitRankingResult;
    return res.ranking.score;
  }

  it('a new ranking: the local storedScore shows, and is the score saved', async () => {
    const [bev] = await unranked(1);
    const loved = await api.rankings.listBucket('LOVED');
    const submit = jest.spyOn(api.rankings, 'submitRanking');
    await toNote(bev!);

    const local = storedScore(0, loved.length + 1, 'LOVED');
    expectRevealed(local, `#1 of ${loved.length + 1} in Loved`);

    await fireEvent.press(screen.getByLabelText('Skip caption'));
    await screen.findByText('Done');
    expect(submit.mock.calls[0]![0]).toMatchObject({ insertIndex: 0, expectedBucketSize: loved.length });
    expect(await savedScore(submit)).toBe(local);
  });

  it('a re-rank: the score for the new place shows, and is the score saved', async () => {
    const loved = await api.rankings.listBucket('LOVED');
    const target = loved[loved.length - 1]!;
    const { name } = await api.bevs.get(target);
    const rerank = jest.spyOn(api.rankings, 'rerankBev');
    await renderRank(target);
    await chooseBucket('Loved it');
    await answerAllNewBetter(name);

    // The Bev leaves its old place: the bucket is the same size, with it at the top.
    const local = storedScore(0, loved.length, 'LOVED');
    expectRevealed(local, `#1 of ${loved.length} in Loved`);

    await fireEvent.press(screen.getByLabelText('Skip caption'));
    await screen.findByText('Done');
    expect(rerank.mock.calls[0]![0]).toMatchObject({ insertIndex: 0, expectedBucketSize: loved.length - 1 });
    expect(await savedScore(rerank)).toBe(local);
  });

  it('the first Bev in a bucket: "First one in Fine" with its score, the score saved', async () => {
    const [bev] = await unranked(1);
    controls.emptyUser();
    const submit = jest.spyOn(api.rankings, 'submitRanking');
    await renderRank(bev!.id);
    await chooseBucket('It was okay');
    await screen.findByText('First one in Fine', {}, { timeout: 3000 });

    const local = storedScore(0, 1, 'FINE');
    expectRevealed(local, 'First one in Fine');
    expect(screen.queryByText('#1 of 1 in Fine')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Skip caption'));
    await screen.findByText('Done');
    expect(await savedScore(submit)).toBe(local);
  });

  it('after Undo and a different answer, the score is recomputed for the new place', async () => {
    const [bev] = await unranked(1);
    const loved = await api.rankings.listBucket('LOVED');
    const submit = jest.spyOn(api.rankings, 'submitRanking');
    await toNote(bev!);
    expectRevealed(storedScore(0, loved.length + 1, 'LOVED'), `#1 of ${loved.length + 1} in Loved`);

    // Take back the last "new is better" (against the current #1) and say the #1 was better instead.
    await fireEvent.press(screen.getByLabelText('Undo'));
    await screen.findByText('Which was better?');
    await fireEvent.press(screen.getByLabelText(/, currently #1 in Loved$/));
    await screen.findByLabelText('Save');

    const local = storedScore(1, loved.length + 1, 'LOVED');
    expectRevealed(local, `#2 of ${loved.length + 1} in Loved`);

    await fireEvent.press(screen.getByLabelText('Save'));
    await screen.findByText('Done');
    expect(submit.mock.calls[0]![0]).toMatchObject({ insertIndex: 1, expectedBucketSize: loved.length });
    expect(await savedScore(submit)).toBe(local);
  });

  it('after a conflict restart, the score is recomputed on the fresh list', async () => {
    const [bev, other] = await unranked(2);
    const loved = await api.rankings.listBucket('LOVED');
    const submit = jest.spyOn(api.rankings, 'submitRanking');
    await toNote(bev!);
    expectRevealed(storedScore(0, loved.length + 1, 'LOVED'), `#1 of ${loved.length + 1} in Loved`);

    await api.rankings.submitRanking({ bevId: other!.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: loved.length, comparisons: [] });
    submit.mockClear();
    await fireEvent.press(screen.getByLabelText('Save'));
    await screen.findByText("Your list changed, let's redo this one");
    await answerAllNewBetter(bev!.name);

    const local = storedScore(0, loved.length + 2, 'LOVED');
    expectRevealed(local, `#1 of ${loved.length + 2} in Loved`);

    await fireEvent.press(screen.getByLabelText('Save'));
    await screen.findByText('Done');
    expect(await savedScore(submit)).toBe(local);
  });
});

describe('anchored placement (M-21): like-for-like questions first', () => {
  // The tester's Loved list mixes coffee leaves with three sodas; #8 is A&W Root Beer (soda / root_beer).
  // Plain binary search over its 9 Bevs asks #5 first (Death Wish, a cold brew).
  const ROOT_BEER = 'barqs-root-beer'; // soda / root_beer, unranked
  const COLD_BREW = 'chameleon-cold-brew-black'; // coffee / cold_brew, unranked: anchors #1, #2, #5
  const DIET_ROOT_BEER = 'aw-diet-root-beer'; // diet_soda: no shared root, one stored edge to A&W Root Beer

  async function nameOf(id: string) {
    return (await api.bevs.get(id)).name;
  }

  /** The incumbent on screen, by its card label. */
  async function expectAskedAbout(id: string, rank: number) {
    const name = await nameOf(id);
    expect(await screen.findByLabelText(`${name}, currently #${rank} in Loved`, {}, { timeout: 3000 })).toBeTruthy();
  }

  async function startIn(bevId: string) {
    expect((await api.bevs.get(bevId)).myRanking).toBeFalsy();
    await renderRank(bevId);
    await chooseBucket('Loved it');
    await screen.findByText('Which was better?', {}, { timeout: 3000 });
  }

  it('a new Bev whose leaf matches a bucket Bev is asked about that Bev first', async () => {
    const loved = await api.rankings.listBucket('LOVED');
    expect(loved[7]).toBe('aw-root-beer');
    await startIn(ROOT_BEER);
    await expectAskedAbout('aw-root-beer', 8);
  });

  it('the progress dots follow the anchored bound, which can exceed the plain one', async () => {
    const loved = await api.rankings.listBucket('LOVED');
    await startIn(COLD_BREW);
    // Anchors at #1, #2, #5: the first question is #2.
    await expectAskedAbout('stok-cold-brew-not-too-sweet', 2);
    const anchored = maxAnchoredComparisons(loved.length, [0, 1, 4]);
    expect(anchored).toBeGreaterThan(maxComparisons(loved.length));
    expect(screen.getAllByTestId('progress-dot')).toHaveLength(anchored);
    expect(screen.getByLabelText(`Comparison 1 of up to ${anchored}`)).toBeTruthy();
  });

  it('confirms the existing slot in two questions, preserving the full comparison log', async () => {
    const target = 'death-wish-coffee-rtd-black'; // #5 in Loved
    const name = await nameOf(target);
    const rerank = jest.spyOn(api.rankings, 'rerankBev');
    await renderRank(target);
    await chooseBucket('Loved it');
    const below = 'high-brew-mexican-vanilla';
    const above = 'faygo-rock-and-rye';
    await expectAskedAbout(below, 6);
    expect(screen.getByLabelText('Comparison 1 of up to 5')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(`${name}, candidate`));
    await expectAskedAbout(above, 4);
    await fireEvent.press(screen.getByLabelText(`${await nameOf(above)}, currently #4 in Loved`));
    await screen.findByLabelText('Skip caption');
    await fireEvent.press(screen.getByLabelText('Skip caption'));
    await screen.findByText('Done');
    expect(rerank.mock.calls[0]![0]).toMatchObject({
      bevId: target, insertIndex: 4, expectedBucketSize: 8,
      comparisons: [
        { winnerBevId: target, loserBevId: below, tie: false },
        { winnerBevId: above, loserBevId: target, tie: false },
      ],
    });
  });

  it('leaves fail: the plain search, with the same first question as before anchoring', async () => {
    jest.spyOn(api.bevs, 'leaves').mockRejectedValue(new ApiError('network', 'offline'));
    await startIn(ROOT_BEER);
    await expectAskedAbout('death-wish-coffee-rtd-black', 5);
    expect(screen.getAllByTestId('progress-dot')).toHaveLength(maxComparisons(9));
  });

  it('listBucketBevs fails: the list comes from listBucket, the plain search', async () => {
    jest.spyOn(api.rankings, 'listBucketBevs').mockRejectedValue(new ApiError('unknown', 'boom'));
    const listBucket = jest.spyOn(api.rankings, 'listBucket');
    const leaves = jest.spyOn(api.bevs, 'leaves');
    await startIn(ROOT_BEER);
    await expectAskedAbout('death-wish-coffee-rtd-black', 5);
    expect(listBucket).toHaveBeenCalledWith('LOVED');
    expect(leaves).not.toHaveBeenCalled();
  });

  it('similarities fail: the edge tier is lost, but the flow still starts', async () => {
    // With the edge, A&W Root Beer anchors a new Diet Root Beer; without it, nothing does.
    jest.spyOn(api.bevs, 'similarities').mockRejectedValue(new ApiError('network', 'offline'));
    await startIn(DIET_ROOT_BEER);
    await expectAskedAbout('death-wish-coffee-rtd-black', 5);
  });

  it('similarities answer: a stored edge anchors across roots', async () => {
    await startIn(DIET_ROOT_BEER);
    await expectAskedAbout('aw-root-beer', 8);
  });

  it('similarities hang: the first question comes after the timeout, on taxonomy tiers', async () => {
    jest.spyOn(api.bevs, 'similarities').mockReturnValue(new Promise(() => {}));
    await startIn(ROOT_BEER);
    await expectAskedAbout('aw-root-beer', 8);
  });

  it('undo crosses from the gap back into the anchor phase', async () => {
    await startIn(ROOT_BEER);
    await expectAskedAbout('aw-root-beer', 8);
    // A&W was better: the only gap left is below it, so #9 is next.
    await fireEvent.press(screen.getByLabelText(`${await nameOf('aw-root-beer')}, currently #8 in Loved`));
    await expectAskedAbout('mexican-coca-cola', 9);
    await fireEvent.press(screen.getByLabelText('Undo'));
    await expectAskedAbout('aw-root-beer', 8);
    // The new Bev was better this time: the search moves to the gap above, #1 to #7.
    await fireEvent.press(screen.getByLabelText(`${await nameOf(ROOT_BEER)}, candidate`));
    await expectAskedAbout('faygo-rock-and-rye', 4);
  });
});


it('resumes notes after relaunch but reloads placement and requires fresh comparisons before saving', async () => {
  const [bev] = await unranked(1);
  const session = (await api.getSession())!;
  await saveRankingDraft(session.userId, bev!.id, { note: 'Recovered note', bucket: 'LOVED' }, draftEpoch());
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await renderRank(bev!.id);
  await fireEvent.press(await screen.findByLabelText('Resume draft'));
  expect(submit).not.toHaveBeenCalled();
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev!.name);
  expect(screen.getByLabelText('Note').props.value).toBe('Recovered note');
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(submit.mock.calls[0]![0].comparisons.length).toBeGreaterThan(0);
  expect(await loadRankingDraft(session.userId, bev!.id)).toBeNull();
});

async function photoRanking() {
  const [bev] = await unranked(1);
  controls.emptyUser();
  await api.profile.updateMe({ onboarded: true });
  controls.setIconStatus(bev!.id, 'completed');
  await renderRank(bev!.id);
  await chooseBucket('Loved it');
  await screen.findByText('First one in Loved');
  return bev!;
}

it.each([['library', 'Add a photo'], ['camera', 'Take photo']] as const)(
  'adds a personal %s photo to one ranking post while keeping the existing icon', async (source, button) => {
    const bev = await photoRanking();
    const before = await api.bevs.get(bev.id);
    expect(before.iconUrl).toBeTruthy();
    expect(screen.getByLabelText('Note').props.autoFocus).toBe(false);
    expect(screen.getByText('Customize this drink or add details to your post. Everything here is optional.')).toBeTruthy();
    const submit = jest.spyOn(api.rankings, 'submitRanking');
    await fireEvent.changeText(screen.getByLabelText('Note'), 'My drink today');
    await fireEvent.press(screen.getByRole('button', { name: button }));
    await screen.findByLabelText('Your post photo');
    await fireEvent.press(screen.getByLabelText('Save'));
    await screen.findByText('Done');
    expect(mockPick).toHaveBeenCalledWith(source);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]![0].photoAssetIds).toHaveLength(1);
    const posts = (await api.tastings!.list(bev.id)).items;
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ note: 'My drink today', kind: 'ranking' });
    expect(posts[0]!.photoUrls).toHaveLength(1);
    const after = await api.bevs.get(bev.id);
    expect(after.iconUrl).toBe(before.iconUrl);
    expect(after.photoUrl).toBe(before.photoUrl);
  },
);

it('Skip caption saves the selected photo without the typed caption', async () => {
  const bev = await photoRanking();
  await fireEvent.changeText(screen.getByLabelText('Note'), 'Do not post this caption');
  await fireEvent.press(screen.getByLabelText('Add a photo'));
  await screen.findByLabelText('Your post photo');
  await fireEvent.press(screen.getByLabelText('Skip caption'));
  await screen.findByText('Done');
  const [post] = (await api.tastings!.list(bev.id)).items;
  expect(post!.note).toBeNull();
  expect(post!.photoUrls).toHaveLength(1);
});

it.each([['Save', 'Keep my caption'], ['Skip caption', null]] as const)('a failed photo upload retries the %s choice without another post', async (button, expectedCaption) => {
  const bev = await photoRanking();
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  const upload = jest.spyOn(api.media, 'upload')
    .mockRejectedValueOnce(new ApiError('network', 'offline'))
    .mockRejectedValueOnce(new ApiError('network', 'offline'));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'Keep my caption');
  await fireEvent.press(screen.getByLabelText('Add a photo'));
  await screen.findByLabelText('Retry upload');
  await fireEvent.press(screen.getByLabelText(button));
  await screen.findByText("You're offline");
  expect(submit).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Note').props.value).toBe('Keep my caption');
  expect(screen.getByLabelText('Your post photo')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('Done');
  expect(upload).toHaveBeenCalledTimes(3);
  expect(submit).toHaveBeenCalledTimes(1);
  const posts = (await api.tastings!.list(bev.id)).items;
  expect(posts).toHaveLength(1);
  expect(posts[0]!.note).toBe(expectedCaption);
});

it('does not submit a previous account’s ranking when its pending photo upload finishes', async () => {
  await photoRanking();
  let finish!: (value: Awaited<ReturnType<typeof api.media.upload>>) => void;
  jest.spyOn(api.media, 'upload').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await fireEvent.press(screen.getByLabelText('Add a photo'));
  await screen.findByLabelText('Your post photo');
  await fireEvent.press(screen.getByLabelText('Save'));
  await act(async () => {
    controls.signInAs('friend_a');
    const next = await api.profile.getMe();
    await clearWorkDrafts(next.id);
    client.setQueryData(keys.me(), next);
  });
  await act(async () => finish({ assetId: 'old-account-photo', url: 'https://example.com/old-photo.jpg', status: 'ready' }));
  expect(submit).not.toHaveBeenCalled();
  expect(await screen.findByText('How was it?')).toBeTruthy();
  expect(screen.queryByLabelText('Your post photo')).toBeNull();
});

it('ignores a photo picker opened by a previous account before any upload starts', async () => {
  await photoRanking();
  let finish!: (value: Awaited<ReturnType<typeof pickImage>>) => void;
  mockPick.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const upload = jest.spyOn(api.media, 'upload');
  await fireEvent.press(screen.getByLabelText('Add a photo'));
  await act(async () => {
    controls.signInAs('friend_a');
    const next = await api.profile.getMe();
    await clearWorkDrafts(next.id);
    client.setQueryData(keys.me(), next);
  });
  await screen.findByText('How was it?');
  await act(async () => finish({ uri: 'file://previous-account.jpg', width: 600, height: 800, mimeType: 'image/jpeg' }));
  expect(mockPrepare).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Your post photo')).toBeNull();
});

it('removing a selected photo saves a caption-only ranking', async () => {
  const bev = await photoRanking();
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await fireEvent.press(screen.getByLabelText('Add a photo'));
  await screen.findByLabelText('Your post photo');
  await fireEvent.press(screen.getByLabelText('Remove photo'));
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(submit.mock.calls[0]![0].photoAssetIds).toBeUndefined();
  expect((await api.tastings!.list(bev.id)).items[0]!.photoUrls).toEqual([]);
});

it.each([undefined, false])('resumes the caption without uploading saved bytes when photo support is %s', async supported => {
  controls.setAppConfig({ rankingPhotosEnabled: supported });
  const [bev] = await unranked(1);
  const session = (await api.getSession())!;
  await saveRankingDraft(session.userId, bev!.id, { note: 'Caption only', bucket: 'LOVED' }, draftEpoch(), POST_PHOTO);
  const upload = jest.spyOn(api.media, 'upload');
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await renderRank(bev!.id);
  await fireEvent.press(await screen.findByLabelText('Resume draft'));
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev!.name);
  expect(screen.queryByLabelText('Your post photo')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(upload).not.toHaveBeenCalled();
  expect(submit.mock.calls[0]![0].photoAssetIds).toBeUndefined();
  expect((await api.tastings!.list(bev!.id)).items[0]!.note).toBe('Caption only');
});

it('resumes a personal photo by uploading its saved bytes with fresh placement', async () => {
  const [bev] = await unranked(1);
  const session = (await api.getSession())!;
  await saveRankingDraft(session.userId, bev!.id, { note: 'Saved with photo', bucket: 'LOVED' }, draftEpoch(), POST_PHOTO);
  const upload = jest.spyOn(api.media, 'upload');
  await renderRank(bev!.id);
  await fireEvent.press(await screen.findByLabelText('Resume draft'));
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev!.name);
  expect(screen.getByLabelText('Your post photo').props.source[0].uri).toMatch(/^data:image\/jpeg;base64,/);
  expect(upload.mock.calls[0]![0].file).toEqual(POST_PHOTO.file);
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect((await api.tastings!.list(bev!.id)).items[0]!.photoUrls).toHaveLength(1);
  expect(await loadRankingDraft(session.userId, bev!.id)).toBeNull();
});

it.each([undefined, false])('hides photo picking when backend support is %s but still saves a ranking', async supported => {
  controls.setAppConfig({ rankingPhotosEnabled: supported });
  await photoRanking();
  expect(screen.queryByLabelText('Add a photo')).toBeNull();
  expect(screen.queryByLabelText('Take photo')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(mockPick).not.toHaveBeenCalled();
});

it('opening a rerank with an unchanged caption creates no draft or discard prompt', async () => {
  const mine = (await api.rankings.listMine()).items[0]!;
  await api.rankings.updateNote(mine.bevId, 'Existing note');
  await renderRank(mine.bevId);
  await screen.findByText('How was it?');
  await waitFor(() => expect(client.isFetching()).toBe(0));
  const session = await api.getSession();
  expect(await loadRankingDraft(session!.userId, mine.bevId)).toBeNull();
  await fireEvent.press(screen.getByLabelText('Discard ranking'));
  expect(screen.queryByText('Discard this ranking?')).toBeNull();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('saves the drink options with a photo even on Skip caption and keeps earlier orders after re-ranking', async () => {
  const bev = await photoRanking();
  const session = (await api.getSession())!;
  await fireEvent.press(await screen.findByLabelText('Customize drink'));
  await fireEvent.press(await screen.findByLabelText('Milk, Oat milk'));
  await fireEvent.press(screen.getByLabelText('Sweetness, 0%'));
  await fireEvent.press(screen.getByLabelText('Apply options'));
  await waitFor(async () => expect((await loadRankingDraft(session.userId, bev.id))?.order).toEqual({ milk: 'Oat milk', sweetness: 0 }));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'Do not share');
  await fireEvent.press(screen.getByLabelText('Add a photo'));
  await screen.findByLabelText('Your post photo');
  await fireEvent.press(screen.getByLabelText('Skip caption'));
  await screen.findByText('Done');
  await api.rankings.rerankBev({ bevId: bev.id, bucket: 'LOVED', insertIndex: 0, expectedBucketSize: 0, comparisons: [], order: { size: 'Large' } });
  const posts = (await api.tastings!.list(bev.id)).items;
  expect(posts).toHaveLength(2);
  expect(posts[0]?.order).toEqual({ size: 'Large' });
  expect(posts[1]).toMatchObject({ order: { milk: 'Oat milk', sweetness: 0 }, note: null, photoUrls: [expect.any(String)] });
  expect(await loadRankingDraft(session.userId, bev.id)).toBeNull();
});

it.each([true, false])('restores draft options and never silently drops them when support is %s', async supported => {
  controls.setAppConfig({ drinkOrdersEnabled: supported });
  const [bev] = await unranked(1);
  const session = (await api.getSession())!;
  const order = { milk: 'Oat milk', ice: 'light' as const };
  await saveRankingDraft(session.userId, bev!.id, { note: 'Matcha', bucket: 'LOVED', order }, draftEpoch());
  const submit = jest.spyOn(api.rankings, 'submitRanking');
  await renderRank(bev!.id);
  await fireEvent.press(await screen.findByLabelText('Resume draft'));
  await chooseBucket('Loved it');
  await answerAllNewBetter(bev!.name);
  expect(screen.getByText('Oat milk · Light ice')).toBeTruthy();
  if (!supported) {
    expect(screen.queryByLabelText('Customize drink')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Save'));
    expect(submit).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Remove drink options'));
  }
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  expect(submit.mock.calls[0]![0].order).toEqual(supported ? order : undefined);
  expect((await api.tastings!.list(bev!.id)).items[0]!.note).toBe('Matcha');
});

it('saves just the selected order from the result without creating another post', async () => {
  const bev = await photoRanking();
  await fireEvent.press(await screen.findByLabelText('Customize drink'));
  await fireEvent.press(await screen.findByLabelText('Size, Large'));
  await fireEvent.press(screen.getByLabelText('Apply options'));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'First impression');
  await fireEvent.press(screen.getByLabelText('Save'));
  await screen.findByText('Done');
  const save = jest.spyOn(api.usuals!, 'save');
  await fireEvent.press(screen.getByLabelText('Save as usual, Large'));
  await screen.findByText('Saved in My usuals');
  expect(save).toHaveBeenCalledWith({bevId:bev.id, order:{size:'Large'}});
  expect((await api.tastings!.list(bev.id)).items).toHaveLength(1);
});
