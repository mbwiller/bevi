import path from 'path';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { api } from '@/api/client';
import { controls } from '@/testing/fakeApi';
import { useSession } from '@/state/session';
import { USAGE_ENABLED_KEY, USAGE_QUEUE_KEY } from '@/features/usage/queue';
import { pickImage, preparePhoto } from '@/features/create-bev/photo';

// The picker and the manipulator are native modules (the photo test below sets what they return).
jest.mock('@/features/create-bev/photo', () => ({
  ...jest.requireActual('@/features/create-bev/photo'),
  pickImage: jest.fn(),
  preparePhoto: jest.fn(),
}));

const APP_DIR = path.resolve(__dirname, '../../../app');

/** A new account mid-onboarding: the test user, emptied (no birthdate, not onboarded). */
async function open(url: string) {
  controls.signInAs('tester');
  controls.emptyUser();
  useSession.setState({ status: 'onboarding', profile: undefined, checked: true, devForced: true });
  const result = renderRouter(APP_DIR, { initialUrl: url });
  await result;
  return () => result.getPathname();
}

const continueButton = () => screen.getByRole('button', { name: 'Continue' });

beforeEach(async () => {
  await AsyncStorage.removeItem(USAGE_ENABLED_KEY);
  await AsyncStorage.removeItem(USAGE_QUEUE_KEY);
  controls.setLatency(0);
  controls.resetToFixtures();
  jest.restoreAllMocks();
});

describe('onboarding: profile', () => {
  it('offers the device setting below Continue without treating expansion as consent', async () => {
    await open('/onboarding/profile');
    const details = await screen.findByRole('button', { name: 'Optional usage sharing, Off' });
    expect(screen.queryByLabelText('Share app usage')).toBeNull();
    await fireEvent.press(details);
    const toggle = screen.getByLabelText('Share app usage');
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(screen.getByText(/all accounts on this device/)).toBeTruthy();
    expect(screen.getByText(/210 days/)).toBeTruthy();
    expect(await AsyncStorage.getItem(USAGE_ENABLED_KEY)).toBeNull();
    await fireEvent(toggle, 'valueChange', true);
    await screen.findByRole('button', { name: 'Optional usage sharing, On' });
    expect(await AsyncStorage.getItem(USAGE_ENABLED_KEY)).toBe('true');
    await fireEvent(screen.getByLabelText('Share app usage'), 'valueChange', false);
    await screen.findByRole('button', { name: 'Optional usage sharing, Off' });
    expect(await AsyncStorage.getItem(USAGE_ENABLED_KEY)).toBe('false');
    expect(await AsyncStorage.getItem(USAGE_QUEUE_KEY)).toBeNull();
  });

  it('displays an existing device preference without resetting it on a new profile', async () => {
    await AsyncStorage.setItem(USAGE_ENABLED_KEY, 'true');
    await open('/onboarding/profile');
    await fireEvent.press(await screen.findByRole('button', { name: 'Optional usage sharing, On' }));
    expect(screen.getByLabelText('Share app usage').props.accessibilityState.checked).toBe(true);
    expect(await AsyncStorage.getItem(USAGE_ENABLED_KEY)).toBe('true');
  });

  it('frames a picked photo in the Move and scale step; Cancel leaves it unchanged', async () => {
    (pickImage as jest.Mock).mockResolvedValue({ uri: 'file:///picked.jpg', width: 3000, height: 4000, mimeType: 'image/jpeg' });
    (preparePhoto as jest.Mock).mockResolvedValue({
      uri: 'file:///working.jpg',
      file: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      mimeType: 'image/jpeg',
      width: 1536,
      height: 2048,
    });
    const upload = jest.spyOn(api.media, 'upload');
    await open('/onboarding/profile');
    await fireEvent.press(await screen.findByLabelText('Add a photo'));
    expect(await screen.findByRole('header', { name: 'Move and scale' })).toBeTruthy();
    expect(preparePhoto).toHaveBeenCalledWith(expect.objectContaining({ uri: 'file:///picked.jpg' }), 2048);
    expect(screen.getByLabelText('Uploading your photo')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('header', { name: 'Move and scale' })).toBeNull();
    await waitFor(() => expect(screen.queryByLabelText('Uploading your photo')).toBeNull());
    expect(upload).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Add a photo')).toBeTruthy();
    expect((await api.profile.getMe()).avatarUrl).toBeNull();
  });

  it('prefills the name, masks the birthdate and keeps Continue off until both are valid', async () => {
    await open('/onboarding/profile');
    const name = await screen.findByLabelText('Display name');
    const me = await api.profile.getMe();
    expect(name.props.value).toBe(me.displayName);
    expect(
      screen.getByText("Set once. Used only to show 21+ categories. Can't be changed later without contacting us."),
    ).toBeTruthy();
    expect(continueButton()).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Birthdate'), '19900230');
    expect(screen.getByLabelText('Birthdate').props.value).toBe('1990-02-30');
    expect(screen.getByText('Enter a real date, like 1995-04-23')).toBeTruthy();
    expect(continueButton()).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Birthdate'), '3000-01-01');
    expect(screen.getByText("That date hasn't happened yet")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Birthdate'), '1990-05-12');
    expect(continueButton()).toBeEnabled();

    await fireEvent.changeText(name, '  ');
    expect(screen.getByText('Enter a name')).toBeTruthy();
    expect(continueButton()).toBeDisabled();
  });

  it('notes that alcoholic categories stay hidden for under 21s', async () => {
    await open('/onboarding/profile');
    await screen.findByLabelText('Display name');
    const year = new Date().getFullYear() - 18;
    await fireEvent.changeText(screen.getByLabelText('Birthdate'), `${year}-01-01`);
    expect(screen.getByText(/under 21, so beer, wine and cocktail categories stay hidden/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Birthdate'), '1990-01-01');
    expect(screen.queryByText(/under 21/)).toBeNull();
  });

  it('saves the name with the device timezone, sets the birthdate once, then opens the go-tos step', async () => {
    const updateMe = jest.spyOn(api.profile, 'updateMe');
    const setBirthDate = jest.spyOn(api.profile, 'setBirthDate');
    const path = await open('/onboarding/profile');
    await fireEvent.changeText(await screen.findByLabelText('Display name'), 'Dee Mo');
    await fireEvent.changeText(screen.getByLabelText('Birthdate'), '19900512');
    await fireEvent.press(continueButton());
    await waitFor(() => expect(path()).toBe('/onboarding/picks'));
    expect(await AsyncStorage.getItem(USAGE_ENABLED_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(USAGE_QUEUE_KEY)).toBeNull();
    expect(await screen.findByRole('header', { name: 'What are your go-tos?' })).toBeTruthy();
    // The birthdate set a moment ago already decides the tiles: 21+, so the alcoholic three are there.
    expect(await screen.findByRole('button', { name: 'Wine' })).toBeTruthy();
    expect(updateMe).toHaveBeenCalledWith({
      displayName: 'Dee Mo',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    expect(setBirthDate).toHaveBeenCalledWith('1990-05-12');
    const me = await api.profile.getMe();
    expect(me).toMatchObject({ displayName: 'Dee Mo', birthdate: '1990-05-12', canSeeAlcohol: true });
  });

  it('shows an offline save under the form', async () => {
    await open('/onboarding/profile');
    await fireEvent.changeText(await screen.findByLabelText('Birthdate'), '19900512');
    controls.failNext('network', 'profile.updateMe');
    await fireEvent.press(continueButton());
    expect(await screen.findByText("You're offline. Check your connection and try again.")).toBeTruthy();
  });

  it('shows ErrorState with Retry when the profile fails to load', async () => {
    controls.setLatency(0);
    controls.signInAs('tester');
    controls.emptyUser();
    // 'unknown' isn't retried by the query client, so the error shows at once.
    controls.failNext('unknown', 'profile.getMe');
    useSession.setState({ status: 'onboarding', profile: undefined, checked: true, devForced: true });
    await renderRouter(APP_DIR, { initialUrl: '/onboarding/profile' });
    await fireEvent.press(await screen.findByText('Retry'));
    expect(await screen.findByLabelText('Display name')).toBeTruthy();
  });
});
