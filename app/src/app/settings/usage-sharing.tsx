import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SettingsScreen, SettingsSwitchRow } from '@/features/settings/SettingsRow';
import { setUsageSharingEnabled, usageSharingEnabled } from '@/features/usage/tracker';
import { spacing, type, useTheme } from '@/theme';

export default function UsageSharingScreen() {
  const { colors }=useTheme();
  const [enabled,setEnabled]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState<string | null>(null);
  useEffect(() => { let active=true; void usageSharingEnabled().then(value => { if (active) { setEnabled(value); setReady(true); } }); return () => { active=false; }; },[]);
  async function toggle(next: boolean) {
    setBusy(true); setNotice(null);
    try { await setUsageSharingEnabled(next); setEnabled(next); }
    catch { setEnabled(await usageSharingEnabled()); setNotice('Could not save this setting on your device. Try again.'); }
    finally { setBusy(false); }
  }
  return <SettingsScreen title="Usage sharing">
    <SettingsSwitchRow label="Share app usage" checked={enabled} disabled={!ready || busy} onChange={next => void toggle(next)} />
    <View style={styles.body}>
      <Text style={[type.body,{ color: colors.textSecondary }]}>Off unless you turn it on. Helps Bevi’s founders understand which features work and where people get stuck. Shares signed-in activity, action outcomes, search result counts and your app version and build.</Text>
      <Text style={[type.body,{ color: colors.textSecondary }]}>Search text, barcodes, captions, credentials, precise location and photos are excluded. Usage is kept for up to 210 days and removed when you delete your account.</Text>
      <Text style={[type.body,{ color: colors.textSecondary }]}>This setting applies to this device. Turning it off clears queued usage. Account and ranking milestones still come from the records needed to run Bevi.</Text>
      {notice ? <Text accessibilityRole="alert" style={[type.body,{ color: colors.text }]}>{notice}</Text> : null}
    </View>
  </SettingsScreen>;
}
const styles=StyleSheet.create({ body: { padding: spacing.gutter,gap: spacing.lg } });
