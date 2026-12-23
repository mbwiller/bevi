import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { createUpdateApplier } from './applier';

/**
 * Mounted once in the root layout: an over-the-air update reaches people the first time they open
 * or return to the app after it is published, not after several force-quits (applier.ts). Does
 * nothing in development or in a build without expo-updates enabled.
 */
export function useApplyUpdates(): void {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    const applier = createUpdateApplier(Updates);
    void applier.launch();
    let wasBackground = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') wasBackground = true;
      else if (state === 'active' && wasBackground) {
        wasBackground = false;
        void applier.resumed();
      }
    });
    return () => sub.remove();
  }, []);
}
