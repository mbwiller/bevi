import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import UsageSharingScreen from '@/app/settings/usage-sharing';
import { setUsageSharingEnabled, usageSharingEnabled } from '../tracker';
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), canGoBack: () => true }) }));
jest.mock('../tracker', () => ({ usageSharingEnabled: jest.fn().mockResolvedValue(false), setUsageSharingEnabled: jest.fn().mockResolvedValue(undefined) }));

beforeEach(() => { jest.clearAllMocks(); });

it('starts off and requires an explicit switch change to enable usage sharing', async () => {
  await render(<UsageSharingScreen />);
  await waitFor(() => expect(screen.getByLabelText('Share app usage').props.accessibilityState.disabled).toBe(false));
  expect(screen.getByLabelText('Share app usage').props.accessibilityState.checked).toBe(false);
  expect(screen.getByText(/Off unless you turn it on/)).toBeTruthy();
  expect(usageSharingEnabled).toHaveBeenCalled();
  expect(setUsageSharingEnabled).not.toHaveBeenCalled();
  await fireEvent(screen.getByLabelText('Share app usage'), 'valueChange', true);
  await waitFor(() => expect(setUsageSharingEnabled).toHaveBeenCalledWith(true));
});

it('shows failed opt-ins as off and permits a retry', async () => {
  jest.mocked(setUsageSharingEnabled).mockRejectedValueOnce(new Error('storage unavailable'));
  await render(<UsageSharingScreen />);
  const toggle = () => screen.getByLabelText('Share app usage');
  await waitFor(() => expect(toggle().props.accessibilityState.disabled).toBe(false));
  await fireEvent(toggle(), 'valueChange', true);
  expect(await screen.findByText(/Could not turn on sharing/)).toBeTruthy();
  expect(toggle().props.accessibilityState.checked).toBe(false);
  await fireEvent(toggle(), 'valueChange', true);
  await waitFor(() => expect(toggle().props.accessibilityState.checked).toBe(true));
  expect(screen.queryByText(/Could not turn on sharing/)).toBeNull();
});

it('allows retrying a failed opt-out without re-enabling collection', async () => {
  jest.mocked(usageSharingEnabled).mockResolvedValueOnce(true);
  jest.mocked(setUsageSharingEnabled).mockRejectedValueOnce(new Error('storage unavailable'));
  await render(<UsageSharingScreen />);
  const toggle = () => screen.getByLabelText('Share app usage');
  await waitFor(() => expect(toggle().props.accessibilityState.checked).toBe(true));
  await fireEvent(toggle(), 'valueChange', false);
  expect(await screen.findByText(/Sharing is off for now/)).toBeTruthy();
  expect(toggle().props.accessibilityState.checked).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Retry turning off' }));
  expect(jest.mocked(setUsageSharingEnabled).mock.calls).toEqual([[false], [false]]);
  await waitFor(() => expect(screen.queryByText(/Sharing is off for now/)).toBeNull());
});
