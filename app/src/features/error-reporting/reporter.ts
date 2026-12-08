import Constants from 'expo-constants';
import * as Application from 'expo-application';
import { AppState, Platform } from 'react-native';
import type { AppErrorReport } from '@bevi/shared';
import { ApiError } from '@bevi/shared';
import { api } from '@/api/client';
import { setCrashSink } from '@/lib/crashReporting';
import { createErrorQueue } from './queue';
import { installUnhandledReporting } from './unhandled';

function context(): Pick<AppErrorReport,'appVersion'|'build'|'runtimeVersion'|'platform'> {
  const runtime = Constants.expoConfig?.runtimeVersion;
  return { appVersion: Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? 'unknown',
    build: Application.nativeBuildVersion ?? 'web', runtimeVersion: typeof runtime === 'string' ? runtime : 'unknown',
    platform: Platform.OS === 'web' ? 'web' : 'ios' };
}
async function send(report: AppErrorReport) {
  if (!api.diagnostics) throw new ApiError('not_found','Error reporting is unavailable');
  return api.diagnostics.record(report);
}
let queue: ReturnType<typeof createErrorQueue> | null = null;
export async function errorReportingEnabled() {
  if (!queue) queue = createErrorQueue(send, context());
  return queue.loadEnabled();
}
export async function setErrorReportingEnabled(enabled: boolean) {
  if (!queue) queue = createErrorQueue(send, context());
  await queue.setEnabled(enabled);
}
export function startErrorReporting(): () => void {
  const current = queue ?? (queue = createErrorQueue(send, context()));
  let active = true, heard = 0;
  setCrashSink(current.capture);
  const stopUnhandled = installUnhandledReporting();
  const stopAuth = api.onAuthChange(session => { heard++; void current.setOwner(session?.userId ?? null); });
  void current.loadEnabled().then(async () => {
    const before = heard;
    const session = await api.getSession();
    if (active && before === heard) await current.setOwner(session?.userId ?? null);
  }).catch(() => undefined);
  const lifecycle = AppState.addEventListener('change', state => { if (state === 'active') void current.flush(); });
  return () => {
    active = false; stopUnhandled(); stopAuth(); lifecycle.remove(); setCrashSink(null); current.dispose();
    if (queue === current) queue = null;
  };
}
/** A fixed, scrubbed test payload with a confirmed database receipt. Never throws in the app runtime. */
export async function sendTestErrorReport(): Promise<string> {
  if (!await errorReportingEnabled()) throw new ApiError('validation','Turn on error reporting first');
  return send({ ...context(), id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-test`,
    capturedAt: new Date().toISOString(), name:'Error', message:'Bevi automatic reporting test', source:'test' });
}
