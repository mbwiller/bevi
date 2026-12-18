import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text } from 'react-native';

import { useAppConfig, useSessionQuery } from '@/api/hooks';
import { SettingsRow, SettingsSection, SettingsSwitchRow } from '@/features/settings/SettingsRow';
import { spacing, type, useTheme } from '@/theme';
import { openSystemSettings, type PushPermission } from '../push/push';
import type { NearbyMode } from './preferences';
import { disableNearby, enableNearby, nearbyState, type NearbyState } from './reminders';

export interface NearbySettingProps {
  paused: boolean;
  permission: PushPermission | null;
}

const OPTIONS = [
  { mode: 'generic', label: 'Nearby drink spots', caption: 'Find cafés and shops near you.' },
  {
    mode: 'saved',
    label: 'Nearby Want to Try',
    caption: 'When a nearby menu lists a drink you saved. Availability can change.',
  },
] as const;
type Status = { userId: string; generic: NearbyState; saved: NearbyState };

export function NearbySetting({ paused, permission }: NearbySettingProps) {
  const { colors } = useTheme();
  const userId = useSessionQuery().data?.userId;
  const supported = useAppConfig().data?.venueHighlightsEnabled === true;
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<NearbyState | null>(null);
  const version = useRef(0);
  const read = useCallback(async () => {
    const request = ++version.current;
    if (!userId) return;
    const [generic, saved] = await Promise.all([nearbyState(userId), nearbyState(userId, 'saved')]);
    if (request === version.current) setStatus({ userId, generic, saved });
  }, [userId]);
  useEffect(() => {
    if (busy) return;
    void read();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setProblem(null);
        void read();
      }
    });
    return () => {
      version.current++;
      subscription.remove();
    };
  }, [read, busy, permission, paused]);

  const change = async (mode: NearbyMode, on: boolean) => {
    if (!userId || busy) return;
    setBusy(true);
    const next = on ? await enableNearby(userId, mode) : await disableNearby(mode, userId);
    setProblem(next === 'permission' || next === 'unavailable' ? next : null);
    await read();
    setBusy(false);
  };
  const state = status?.userId === userId ? status : null;
  const issues = [problem, state?.generic, state?.saved];
  const needsLocation = permission === 'granted' && issues.includes('permission');
  return (
    <>
      <SettingsSection title="On this iPhone">
        {OPTIONS.map(({ mode, label, caption }) => {
          const checked = state?.[mode] === 'on' || state?.[mode] === 'permission';
          const unavailable = mode === 'saved' && !supported;
          return (
            <SettingsSwitchRow
              key={mode}
              label={label}
              caption={
                unavailable
                  ? 'Saved menu reminders are unavailable right now.'
                  : paused && checked
                    ? 'Paused until you turn off Pause all.'
                    : caption
              }
              checked={checked}
              disabled={busy || !userId || !state || (!checked && (unavailable || paused || permission !== 'granted'))}
              onChange={(on) => void change(mode, on)}
            />
          );
        })}
        {needsLocation ? <SettingsRow label="Open location settings" onPress={openSystemSettings} /> : null}
      </SettingsSection>
      <Text style={[type.caption, styles.note, { color: colors.textSecondary }]}>
        At most one nearby reminder a day, 10 am to 7 pm, if you haven’t logged a drink. With Always and Precise Location,
        Bevi checks a rounded location even when the app is closed.
      </Text>
      {needsLocation || issues.includes('unavailable') ? (
        <Text accessibilityRole="alert" style={[type.body, styles.note, { color: colors.text }]}>
          {needsLocation
            ? 'Choose Always and turn on Precise Location in Settings. Then return here to check the switches.'
            : 'Couldn’t update reminders. Check your connection and location, then try again.'}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: spacing.gutter, paddingTop: spacing.md },
});
