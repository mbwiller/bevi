import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useSessionQuery } from '@/api/hooks';
import { SettingsRow, SettingsSection, SettingsSwitchRow } from '@/features/settings/SettingsRow';
import { openSystemSettings, type PushPermission } from '../push/push';
import { disableNearby, enableNearby, nearbyState, type NearbyState } from './reminders';

export interface NearbySettingProps {
  paused: boolean;
  permission: PushPermission | null;
}

const EXPLANATION =
  'One reminder at most, 10 am to 7 pm, if you haven’t logged a drink. With Always and Precise Location, Bevi uses a rounded location to find cafés and shops even when closed.';

export function NearbySetting({ paused, permission }: NearbySettingProps) {
  const userId = useSessionQuery().data?.userId;
  const [state, setState] = useState<NearbyState | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<NearbyState | null>(null);
  const read = useCallback(async () => {
    if (userId) setState(await nearbyState(userId));
  }, [userId]);
  useEffect(() => {
    if (busy) return;
    void read();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        setProblem(null);
        void read();
      }
    });
    return () => subscription.remove();
  }, [read, busy, permission, paused]);

  const change = async (on: boolean) => {
    if (!userId || busy) return;
    setBusy(true);
    const next = on ? await enableNearby(userId) : await disableNearby();
    setProblem(next === 'permission' || next === 'unavailable' ? next : null);
    setBusy(false);
  };
  const saved = state === 'on' || state === 'permission';
  const needsLocation = permission === 'granted' && (problem === 'permission' || state === 'permission');
  const caption =
    problem === 'unavailable' || state === 'unavailable'
      ? 'Couldn’t update reminders. Check your connection and location, then try again.'
      : needsLocation
        ? 'Choose Always and turn on Precise Location in Settings. Then return here to check the switch.'
        : paused && saved
          ? 'Paused until you turn off Pause all.'
          : EXPLANATION;
  return (
    <SettingsSection title="On this iPhone">
      <SettingsSwitchRow
        label="Nearby drink spots"
        caption={caption}
        checked={saved}
        disabled={busy || !userId || state === null || (!saved && (paused || permission !== 'granted'))}
        onChange={(on) => void change(on)}
      />
      {needsLocation ? <SettingsRow label="Open location settings" onPress={openSystemSettings} /> : null}
    </SettingsSection>
  );
}
