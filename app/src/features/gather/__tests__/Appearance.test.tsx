import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TabBar } from '@/components/TabBar';
import { AppearanceProvider, colors, GATHER_PALETTES, resolveTheme, useTheme } from '@/theme';
import { APPEARANCE_KEY } from '@/theme/Appearance';
import gather from '@/theme/gather.json';
import { ThemePicker } from '../ThemePicker';

const metrics = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 34 } };

function Sample() {
  const { gather } = useTheme();
  return <Text>{`Current ${gather?.id ?? 'classic'}`}</Text>;
}

async function mount(change = jest.fn()) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppearanceProvider>
        <Sample />
        <TabBar onChange={change} />
        <ThemePicker open onClose={jest.fn()} />
      </AppearanceProvider>
    </SafeAreaProvider>,
  );
}

afterEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
});

function luminance(hex: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return sum + weight * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
}

function contrast(a: string, b: string) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

it('matches the generated design tokens and follows system light and dark with Automatic', () => {
  expect(gather).toEqual(JSON.parse(readFileSync(join(__dirname, '../../../../../design/system/project/gather.json'), 'utf8')));
  expect(resolveTheme('automatic', 'dark').gather?.id).toBe('midnight');
  expect(resolveTheme('automatic', 'light').gather?.id).toBe('chai');
  expect(resolveTheme('classic', 'dark').colors).toBe(colors.dark);
  expect(GATHER_PALETTES).toHaveLength(6);
});

it.each(GATHER_PALETTES)('$name keeps labels, actions and scores readable', (p) => {
  const { colors: c } = resolveTheme(p.id, 'dark');
  for (const background of [c.surface, c.input]) {
    for (const text of [c.text, c.textSecondary, c.primary, c.scoreLow, c.scoreMid, c.scoreHigh]) {
      expect(contrast(background, text)).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(contrast(c.primary, c.onPrimary)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(p.colors.pop, p.colors.ink)).toBeGreaterThanOrEqual(4.5);
});

it('maps Gather navigation to existing destinations and can return to Classic', async () => {
  const change = jest.fn();
  await mount(change);
  for (const name of ['Feed', 'Shelves', 'Rank', 'Map', 'You']) {
    await fireEvent.press(screen.getByRole('button', { name, includeHiddenElements: true }));
  }
  expect(change.mock.calls.flat()).toEqual(['feed', 'lists', 'add', 'map', 'profile']);
  for (const { name, id } of GATHER_PALETTES) {
    await fireEvent.press(screen.getByRole('radio', { name }));
    expect(screen.getByText(`Current ${id}`, { includeHiddenElements: true })).toBeTruthy();
  }
  await fireEvent.press(screen.getByRole('radio', { name: 'Classic Bevi' }));
  expect(screen.getByRole('button', { name: 'Add Bev', includeHiddenElements: true })).toBeTruthy();
  await waitFor(async () => expect(await AsyncStorage.getItem(APPEARANCE_KEY)).toBe('classic'));
});

it('restores a saved palette and safely ignores invalid stored values', async () => {
  await AsyncStorage.setItem(APPEARANCE_KEY, 'ube');
  await mount();
  expect(await screen.findByText('Current ube', { includeHiddenElements: true })).toBeTruthy();
  await screen.unmount();
  await AsyncStorage.setItem(APPEARANCE_KEY, 'obsolete');
  await mount();
  expect(screen.getByRole('radio', { name: 'Automatic', checked: true })).toBeTruthy();
});

it('does not overwrite a fresh tap when storage is slow, and allows a failed save to be retried', async () => {
  let finish!: (s: string) => void;
  jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('Offline storage'));
  await mount();
  await fireEvent.press(screen.getByRole('radio', { name: 'Matcha' }));
  await act(async () => finish('midnight'));
  expect(await screen.findByText(/retry saving/)).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Matcha', checked: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Matcha' }));
  expect(screen.queryByText(/retry saving/)).toBeNull();
  expect(await AsyncStorage.getItem(APPEARANCE_KEY)).toBe('matcha');
});
