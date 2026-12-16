import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useCanReportBug } from '@/api/hooks';
import { Button } from '@/components/Button';
import { SettingsScreen, SettingsSwitchRow } from '@/features/settings/SettingsRow';
import { errorReportingEnabled, sendTestErrorReport, setErrorReportingEnabled } from '@/features/error-reporting/reporter';
import { spacing, type, useTheme } from '@/theme';
export default function ErrorReportingScreen() {
  const { colors } = useTheme();
  const { data: canTest } = useCanReportBug();
  const [enabled, setEnabled] = useState(false), [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { void errorReportingEnabled().then(value => { setEnabled(value); setLoaded(true); }); }, []);
  const toggle = async (next: boolean) => {
    try { await setErrorReportingEnabled(next); setEnabled(next); setNotice(null); }
    catch { setNotice('Could not save this setting. Try again.'); }
  };
  const test = async () => {
    setBusy(true); setNotice(null);
    try { const receipt = await sendTestErrorReport(); setNotice(`Test report received: ${receipt}`); }
    catch { setNotice('The test report was not confirmed. Check your connection and try again.'); }
    finally { setBusy(false); }
  };
  return <SettingsScreen title="Error reporting">
    <SettingsSwitchRow label="Send unexpected errors" checked={enabled} disabled={!loaded} onChange={next => void toggle(next)} />
    <View style={styles.body}>
      <Text style={[type.body, { color: colors.textSecondary }]}>Off unless you turn it on. Helps us fix JavaScript errors. Reports include the error and app version, build and runtime. Form inputs and browsing history are not separately collected. Recognized credentials are scrubbed, but messages and stack traces may contain emails, handles or other personal data.</Text>
      <Text style={[type.body, { color: colors.textSecondary }]}>Bevi administrators can read reports for up to 30 days. Deleting your account removes them. Queued reports clear when you sign out or turn this off.</Text>
      <Text style={[type.body, { color: colors.textSecondary }]}>Native crashes continue through Apple’s reports.</Text>
      {canTest ? <Button disabled={!enabled || busy} onPress={() => void test()}>{busy ? 'Sending…' : 'Send test report'}</Button> : null}
      {notice ? <Text accessibilityRole="alert" style={[type.body, { color: colors.text }]}>{notice}</Text> : null}
    </View>
  </SettingsScreen>;
}
const styles = StyleSheet.create({ body: { padding: spacing.gutter, gap: spacing.lg } });
