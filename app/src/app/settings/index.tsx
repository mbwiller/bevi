import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { useCanReportBug, useSignOut } from '@/api/hooks';
import { requestReport } from '@/features/bug-report/commands';
import { ThemeSetting } from '@/features/gather/ThemePicker';
import { pushAvailable } from '@/features/notifications/push/availability';
import { Announce } from '@/components/Announce';
import { actionErrorMessage } from '@/lib/errorCopy';
import { SettingsRow, SettingsScreen, SettingsSection } from '@/features/settings/SettingsRow';
import { useSession } from '@/state/session';
import { spacing, type, useTheme } from '@/theme';

/**
 * Settings (§6.18): Account, Privacy, Notifications (on a build that can receive push), Blocked accounts, Sign out,
 * Delete account, plus Report a bug and Filed reports for internal reporters (docs/bug-workflow.md). Signing out clears the session;
 * the root gate then lands on sign in.
 */
export default function SettingsIndexScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const signOut = useSignOut();
  const { data: canReportBug } = useCanReportBug();
  const version = Constants.expoConfig?.version;

  const onSignOut = () =>
    signOut.mutate(undefined, {
      // onAuthChange also reaches the session bootstrap; this makes the store change immediate.
      onSuccess: () => useSession.getState().signOut(),
    });

  return (
    <SettingsScreen title="Settings">
      <SettingsSection title="Your account">
        <SettingsRow label="Account" onPress={() => router.push('/settings/account')} />
        <ThemeSetting />
        <SettingsRow label="Privacy" onPress={() => router.push('/settings/privacy')} />
        <SettingsRow label="Error reporting" onPress={() => router.push('/settings/error-reporting')} />
        <SettingsRow label="Usage sharing" onPress={() => router.push('/settings/usage-sharing')} />
        {/* Only on a build that can receive push (T-31 Release 2). */}
        {pushAvailable() ? <SettingsRow label="Notifications" onPress={() => router.push('/settings/notifications')} /> : null}
        <SettingsRow label="Blocked accounts" onPress={() => router.push('/settings/blocked')} />
      </SettingsSection>
      {/* Internal only, and only a second way in: the report button on every screen is the main
          one. These open the note (with no capture) and the reports sheet. */}
      {canReportBug ? (
        <SettingsSection title="Internal">
          <SettingsRow label="Report a bug" onPress={() => requestReport('note')} />
          <SettingsRow label="Filed reports" onPress={() => requestReport('reports')} />
        </SettingsSection>
      ) : null}
      <SettingsSection>
        <SettingsRow label="Sign out" chevron={false} busy={signOut.isPending} onPress={onSignOut} />
        <SettingsRow label="Delete account" onPress={() => router.push('/settings/delete-account')} />
      </SettingsSection>
      <Announce text={signOut.isError ? `Couldn't sign out. ${actionErrorMessage(signOut.error)}` : null} />
      {signOut.isError ? (
        <Text style={[type.body, styles.note, { color: colors.scoreLow }]} accessibilityLiveRegion="polite" role="alert">
          {`Couldn't sign out. ${actionErrorMessage(signOut.error)}`}
        </Text>
      ) : null}
      {version ? <Text style={[type.caption, styles.note, { color: colors.textSecondary }]}>{`Bevi ${version}`}</Text> : null}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: spacing.gutter, paddingTop: spacing.lg },
});
