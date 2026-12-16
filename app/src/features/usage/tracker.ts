import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { ApiError } from '@bevi/shared';
import { api } from '@/api/client';
import { setUsageCapture } from './events';
import { createUsageQueue } from './queue';
import { watchUsageVisibility } from './visibility';

let queue: ReturnType<typeof createUsageQueue> | null=null;
function getQueue() {
  if (!queue) {
    const version=Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? 'unknown';
    const build=Application.nativeBuildVersion ?? 'web';
    queue=createUsageQueue({ storage: AsyncStorage,context: {
      appVersion: /^(unknown|\d{1,4}\.\d{1,4}\.\d{1,4}([-+][0-9A-Za-z.]{1,24})?)$/.test(version) ? version : 'unknown',
      build: /^(web|unknown|\d{1,12})$/.test(build) ? build : 'unknown',platform: Platform.OS==='web' ? 'web':'ios',
    },send: async (events,owner) => {
      if (!api.analytics) throw new ApiError('unknown','Usage measurement is unavailable');
      return api.analytics.record(events,owner);
    } });
  }
  return queue;
}
export function usageSharingEnabled() { return getQueue().loadEnabled(); }
export function setUsageSharingEnabled(enabled: boolean) { return getQueue().setEnabled(enabled); }
/** Mount once; same-user auth refresh never emits foreground or resets a session. */
export function startUsageTracking(): () => void {
  let active=true,heard=0;
  let installed: ReturnType<typeof createUsageQueue> | null=null;
  const stops: (() => void)[]=[];
  const cleanup=() => {
    active=false;
    for (const stop of stops) { try { stop(); } catch { /* Best effort cleanup. */ } }
    installed?.dispose();
    if (queue===installed) { queue=null; setUsageCapture(null); }
  };
  try {
    const current=getQueue(); installed=current;
    setUsageCapture(current.begin);
    stops.push(watchUsageVisibility(current.setVisible));
    stops.push(api.onAuthChange(session => { heard++; void current.setOwner(session?.userId ?? null); }));
    const before=heard;
    void api.getSession().then(session => {
      if (active && before===heard) return current.setOwner(session?.userId ?? null);
    }).catch(() => undefined);
    return cleanup;
  } catch { cleanup(); return () => {}; }
}
