import { useRouter } from 'expo-router';

import { api } from '@/api/client';
import { useAppConfig } from '@/api/hooks';
import { Button } from '@/components/Button';

export function LocalPicksButton() {
  const router = useRouter();
  const enabled = useAppConfig().data?.localPicksEnabled === true;
  if (!enabled || !api.discovery?.nearby) return null;
  return (
    <Button icon="map-pin" variant="ghost" block onPress={() => router.push('/local-picks')}>
      Find a drink nearby
    </Button>
  );
}
