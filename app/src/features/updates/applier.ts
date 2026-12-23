/** What the applier needs from expo-updates (injected, so it is testable without a native module). */
export interface UpdatesApi {
  checkForUpdateAsync: () => Promise<{ isAvailable: boolean }>;
  fetchUpdateAsync: () => Promise<{ isNew: boolean }>;
  reloadAsync: () => Promise<void>;
}

/** A launch's check may restart the app only this soon after launch; later, the update waits for the next return. */
export const LAUNCH_RELOAD_WINDOW_MS = 8_000;

/**
 * Applies an over-the-air update in one go instead of over several launches.
 *
 * expo-updates on its own downloads a new update in the background at launch and runs it only on
 * the *next* cold launch, and iOS rarely cold-launches an app (it resumes it from the background),
 * so people had to force-quit and reopen several times before a release reached them, one update
 * at a time. This checks at launch and every time the app comes back from the background, and
 * restarts the JavaScript into a downloaded update straight away:
 *
 * - `launch()`: check, download, and restart if the download finished within
 *   `LAUNCH_RELOAD_WINDOW_MS` of launch (still the splash or the first screen). A slower one is
 *   kept and applied by the next `resumed()`, never yanked from under someone mid-use.
 * - `resumed()`: the app was in the background and is active again. A download from before is
 *   applied at once; otherwise it checks, downloads and restarts.
 *
 * One check at a time, and every failure (offline, the server) is silent: the app runs on as it is.
 */
export function createUpdateApplier(api: UpdatesApi, now: () => number = Date.now) {
  let busy = false;
  let pending = false;

  const download = async (): Promise<boolean> => {
    const check = await api.checkForUpdateAsync();
    if (!check.isAvailable) return false;
    const fetched = await api.fetchUpdateAsync();
    return fetched.isNew;
  };

  const run = async (reloadIf: () => boolean) => {
    if (busy) return;
    busy = true;
    try {
      if (!pending) pending = await download();
      if (pending && reloadIf()) await api.reloadAsync();
    } catch {
      // Offline or the update server failed: try again on the next return.
    } finally {
      busy = false;
    }
  };

  return {
    launch: () => {
      const started = now();
      return run(() => now() - started <= LAUNCH_RELOAD_WINDOW_MS);
    },
    resumed: () => run(() => true),
  };
}
