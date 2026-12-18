import { SettingsScreen } from '@/features/settings/SettingsRow';
import { UsageSharingControl } from '@/features/usage/UsageSharingControl';

export default function UsageSharingScreen() {
  return (
    <SettingsScreen title="Usage sharing">
      <UsageSharingControl />
    </SettingsScreen>
  );
}
