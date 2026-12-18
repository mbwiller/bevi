import { useLocalSearchParams } from 'expo-router';
import { TastingScreen } from '@/features/tastings/TastingScreen';

export default function TastingRoute() {
  const { bevId, mode, usual, revision } = useLocalSearchParams<{
    bevId: string;
    mode?: string;
    usual?: string;
    revision?: string;
  }>();
  const logging = mode === 'log';
  return (
    <TastingScreen
      bevId={bevId}
      startLogging={logging}
      usualId={logging ? usual : undefined}
      revision={logging ? revision : undefined}
    />
  );
}
