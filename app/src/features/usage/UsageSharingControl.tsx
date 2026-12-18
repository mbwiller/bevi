import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SettingsSwitchRow } from '@/features/settings/SettingsRow';
import { size, spacing, type, useTheme } from '@/theme';

import { setUsageSharingEnabled, usageSharingEnabled } from './tracker';

/** One device preference. Opening the explanation never opts someone in. */
export function UsageSharingControl({ onboarding = false }: { onboarding?: boolean }) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(!onboarding);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<boolean | null>(null);
  const saving = useRef(false);

  useEffect(() => {
    let active = true;
    void usageSharingEnabled().then(value => {
      if (active) setEnabled(value);
    });
    return () => { active = false; };
  }, []);

  async function toggle(next: boolean) {
    if (saving.current || enabled === null) return;
    saving.current = true;
    setBusy(true);
    setFailed(null);
    try {
      await setUsageSharingEnabled(next);
      setEnabled(next);
    } catch {
      setEnabled(false);
      setFailed(next);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const status = busy ? 'Saving…' : enabled === null ? 'Loading…' : enabled ? 'On' : 'Off';
  const text = [type.body, { color: colors.textSecondary }];
  return (
    <View>
      {onboarding ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Optional usage sharing, ${status}`}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(value => !value)}
          style={styles.disclosure}
        >
          <Text style={[type.body, styles.label, { color: colors.textSecondary }]}>Optional usage sharing</Text>
          <Text style={text}>{status}</Text>
          <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={20} color={colors.textSecondary} />
        </Pressable>
      ) : null}
      {expanded ? (
        <>
          <View style={[styles.body, !onboarding && styles.inset]}>
            <Text style={text}>
              Off unless you turn it on. Help Bevi’s founders see where people get stuck by sharing signed-in activity,
              including setup steps, feature use, action outcomes, search result counts and your app version and build.
            </Text>
            <Text style={text}>
              Search text, barcodes, captions, credentials, precise location and photos are excluded. Usage is kept for up
              to 210 days and removed when you delete your account.
            </Text>
            <Text style={text}>
              This applies to all accounts on this device. Turn it off in Settings → Usage sharing to clear queued usage.
              Account and ranking milestones still come from the records needed to run Bevi.
            </Text>
          </View>
          <SettingsSwitchRow
            label="Share app usage"
            checked={enabled === true}
            disabled={enabled === null || busy}
            onChange={next => void toggle(next)}
          />
        </>
      ) : null}
      {failed !== null ? (
        <View style={[styles.body, !onboarding && styles.inset]}>
          <Text accessibilityRole="alert" style={[type.body, { color: colors.text }]}>
            {failed
              ? 'Could not turn on sharing. It is still off.'
              : 'Sharing is off for now. We couldn’t save your choice. Try again before restarting Bevi.'}
          </Text>
          {!failed ? <Button onPress={() => void toggle(false)}>Retry turning off</Button> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  disclosure: { minHeight: size.target, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1 },
  body: { paddingVertical: spacing.md, gap: spacing.md },
  inset: { paddingHorizontal: spacing.gutter },
});
