import { ApiError } from '@bevi/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { controls, FRIEND, ME } from '@/testing/fakeApi';
import { milkTea, seedMilkTea } from '@/testing/fakeApi/milkTea';

import { TasteFeedbackPrompt } from '../TasteFeedbackPrompt';

let client: QueryClient;
beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  controls.emptyUser();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

async function start() {
  const { first } = await seedMilkTea(api);
  await render(
    <QueryClientProvider client={client}>
      <TasteFeedbackPrompt kind="repeat" ownerId={first.userId} bevId={first.bevId} rankingId={first.id} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.getQueryState(keys.appConfig())?.fetchStatus).toBe('idle'));
}

it('asks nothing on a legacy client even if the server flag is present', async () => {
  const method = api.recs.setTasteFeedback;
  try {
    api.recs.setTasteFeedback = undefined;
    await start();
    expect(screen.queryByText('Would you order it this way again?')).toBeNull();
  } finally {
    api.recs.setTasteFeedback = method;
  }
});

it('keeps unsupported feedback separate from a successfully saved post', async () => {
  const answer = jest.spyOn(api.recs, 'setTasteFeedback').mockRejectedValue(new ApiError('unsupported', 'Unavailable'));
  await start();
  await fireEvent.press(await screen.findByLabelText('Yes'));
  await screen.findByText('Feedback is unavailable right now.');
  expect(screen.queryByLabelText('Retry answer')).toBeNull();
  expect(screen.getByLabelText('No')).toBeDisabled();
  expect(screen.queryByText('Answer saved privately.')).toBeNull();
  expect(answer).toHaveBeenCalledTimes(1);
  expect((await api.tastings!.list(milkTea.first)).items).toHaveLength(1);
});

it('never sends a delayed answer on the next account', async () => {
  const answer = jest.spyOn(api.recs, 'setTasteFeedback');
  await start();
  const yes = await screen.findByLabelText('Yes');
  controls.signInAs(FRIEND.handle);
  await fireEvent.press(yes);
  expect(await screen.findByText('This activity changed. Your answer wasn’t saved.')).toBeTruthy();
  expect(answer).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Yes')).toBeDisabled();
  expect(screen.queryByLabelText('Retry answer')).toBeNull();
});

it('keeps a rate-limited answer optional and retries it only when asked', async () => {
  const answer = jest.spyOn(api.recs, 'setTasteFeedback');
  await start();
  controls.failNext('rate_limited', 'recs.setTasteFeedback');
  await fireEvent.press(await screen.findByLabelText('No'));
  await screen.findByText('Too many answers. Try again in a few minutes or skip it.');
  expect(answer).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByLabelText('Retry answer'));
  await screen.findByText('Answer saved privately.');
  expect(answer).toHaveBeenCalledTimes(2);
  expect(answer.mock.calls[0]).toEqual(answer.mock.calls[1]);
});

it('sends one answer for two quick taps, then keeps the confirmed choice if a change fails', async () => {
  const answer = jest.spyOn(api.recs, 'setTasteFeedback');
  await start();
  const no = await screen.findByLabelText('No');
  const yes = screen.getByLabelText('Yes');
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  answer.mockImplementationOnce(() => pending);
  await fireEvent.press(no);
  await waitFor(() => expect(yes).toBeDisabled());
  await fireEvent.press(yes);
  await act(async () => { release(); });
  await screen.findByText('Answer saved privately.');
  expect(answer).toHaveBeenCalledTimes(1);
  controls.failNext('network', 'recs.setTasteFeedback');
  await fireEvent.press(screen.getByLabelText('Yes'));
  await screen.findByLabelText('Retry answer');
  expect(screen.getByRole('button', { name: 'No', selected: true })).toBeTruthy();
  expect(answer).toHaveBeenCalledTimes(2);
});
