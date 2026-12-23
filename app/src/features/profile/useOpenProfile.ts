import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useMe } from '@/api/hooks';

/**
 * Opens a person's profile from anywhere their name or avatar shows: the viewer's own id goes to
 * the Profile tab, anyone else's to `/user/[id]`. Every username in the app is a link through this.
 */
export function useOpenProfile(): (id: string) => void {
  const router = useRouter();
  const meId = useMe().data?.id;
  return useCallback(
    (id: string) => (id === meId ? router.push('/profile') : router.push({ pathname: '/user/[id]', params: { id } })),
    [router, meId],
  );
}
