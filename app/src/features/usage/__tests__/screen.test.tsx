import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import UsageSharingScreen from '@/app/settings/usage-sharing';
import { setUsageSharingEnabled, usageSharingEnabled } from '../tracker';
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), canGoBack: () => true }) }));
jest.mock('../tracker', () => ({ usageSharingEnabled: jest.fn().mockResolvedValue(false), setUsageSharingEnabled: jest.fn().mockResolvedValue(undefined) }));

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
