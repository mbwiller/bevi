import { useColorScheme } from 'react-native';

import { GATHER_PALETTES, useAppearance } from './Appearance';
import gatherTokens from './gather.json';
import { colors, elevation, type ColorScheme, type Colors } from './tokens';

export * from './tokens';
export { AppearanceProvider, GATHER_PALETTES, gatherMetrics, useAppearance } from './Appearance';
export { scoreColor, type ScoreColorName } from './score';

export interface Theme {
  scheme: ColorScheme;
  colors: Colors;
  elevation: (typeof elevation)[ColorScheme];
  gather: (typeof GATHER_PALETTES)[number] | null;
}

const palettes = new Map<string, Theme>();
for (const palette of GATHER_PALETTES) {
  const c = palette.colors;
  const scheme = palette.id === 'midnight' ? 'dark' : 'light';
  palettes.set(palette.id, {
    scheme,
    gather: palette,
    colors: {
      ...colors[scheme],
      ...(scheme === 'light' ? gatherTokens.light : {}),
      surface: c.paper,
      input: c.wash,
      avatarFill: c.wash,
      text: c.foreground ?? c.ink,
      textSecondary: c.secondary,
      primary: c.pour,
      primaryTint: c.wash,
      onPrimary: c['on-pour'] ?? colors.light.onPrimary,
      border: c.rim,
      borderStrong: c.secondary,
      fizz: c.ring,
    },
    elevation: { ...elevation[scheme], focusRing: `0 0 0 2px ${c.paper}, 0 0 0 4px ${c.pour}` },
  });
}

/** Classic also covers isolated components outside the app provider. */
export function resolveTheme(choice: string, system: ColorScheme): Theme {
  const id = choice === 'automatic' ? (system === 'dark' ? 'midnight' : 'chai') : choice;
  return palettes.get(id) ?? { scheme: system, colors: colors[system], elevation: elevation[system], gather: null };
}

export function useTheme(): Theme {
  const system = useColorScheme();
  const appearance = useAppearance();
  return resolveTheme(appearance?.choice ?? 'classic', system === 'dark' ? 'dark' : 'light');
}
