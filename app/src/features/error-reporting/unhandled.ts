import { captureError } from '@/lib/crashReporting';
/** Preserve React Native's existing global handler; never swallow a fatal JS error. */
export function installUnhandledReporting(): () => void {
  type Handler = (error: Error, fatal?: boolean) => void;
  const utils = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): Handler; setGlobalHandler(handler: Handler): void } }).ErrorUtils;
  if (!utils) return () => {};
  const previous = utils.getGlobalHandler();
  const handler: Handler = (error, fatal) => { captureError(error, { source: 'unhandled' }); previous(error, fatal); };
  utils.setGlobalHandler(handler);
  return () => { if (utils.getGlobalHandler() === handler) utils.setGlobalHandler(previous); };
}
