import { captureError } from '@/lib/crashReporting';
export function installUnhandledReporting(): () => void {
  const onError = (event: ErrorEvent) => captureError(event.error ?? new Error(event.message), { source: 'unhandled' });
  const onRejection = (event: PromiseRejectionEvent) => captureError(event.reason, { source: 'rejection' });
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection); };
}
