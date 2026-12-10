import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type AnalyticsReport, type Session } from '@bevi/shared';
import { DashboardController } from '../src/controller';
import { FOUNDER, MEMBER, PREVIEW_NOW, fixtureApi, reportFixture } from './fixtures';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
const controllers: DashboardController[] = [];
function setup(mode = 'ready') {
  const fake = fixtureApi(mode), download = vi.fn(), clearAuth = vi.fn();
  const controller = new DashboardController(fake.api, { now: () => PREVIEW_NOW, download, clearAuth });
  controllers.push(controller);
  return { ...fake, controller, download, clearAuth };
}
async function ready(controller: DashboardController) {
  await controller.start();
  await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
}
afterEach(() => { for (const c of controllers.splice(0)) c.dispose(); });

describe('authorization and report isolation', () => {
  it('never reads analytics while signed out, and denies ordinary accounts before loading data', async () => {
    for (const mode of ['signedout', 'denied']) {
      const { api, controller } = setup(mode), read = vi.spyOn(api.analytics!, 'report');
      await controller.start();
      await vi.waitFor(() => expect(controller.snapshot.phase).toBe(mode === 'signedout' ? 'signedOut' : 'denied'));
      expect(read).not.toHaveBeenCalled();
      expect(controller.snapshot.report).toBeNull();
    }
  });
  it('does not let a delayed founder authorization apply to a different account', async () => {
    const { api, controller, changeSession } = setup(), authorization = deferred<boolean>();
    vi.spyOn(api.analytics!, 'canRead').mockReturnValueOnce(authorization.promise).mockResolvedValue(false);
    const read = vi.spyOn(api.analytics!, 'report');
    await controller.start();
    changeSession(MEMBER);
    expect(controller.snapshot.report).toBeNull();
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('denied'));
    authorization.resolve(true);
    await Promise.resolve();
    expect(read).not.toHaveBeenCalled();
    expect(controller.snapshot.session).toEqual(MEMBER);
  });
  it('clears the report synchronously on account changes and ignores an old authorized response', async () => {
    const { api, controller, changeSession } = setup();
    await ready(controller);
    const delayed = deferred<AnalyticsReport>();
    vi.spyOn(api.analytics!, 'report').mockReturnValueOnce(delayed.promise);
    const pending = controller.refresh();
    changeSession(MEMBER);
    expect(controller.snapshot.report).toBeNull();
    delayed.resolve(reportFixture());
    await pending;
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('denied'));
    expect(controller.snapshot.report).toBeNull();
  });
  it('drops late responses after sign-out even when the same founder signs back in', async () => {
    const { api, controller, changeSession } = setup();
    await ready(controller);
    const old = deferred<AnalyticsReport>();
    vi.spyOn(api.analytics!, 'report').mockReturnValueOnce(old.promise);
    const pending = controller.refresh();
    const logout = controller.signOut();
    expect(controller.snapshot.report).toBeNull();
    expect(controller.snapshot.session).toBeNull();
    await logout;
    await controller.signIn('founder', 'transient test password');
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
    const current = controller.snapshot.report;
    old.resolve({ ...reportFixture(), generatedAt: '2000-01-01T00:00:00Z' });
    await pending;
    expect(controller.snapshot.report).toBe(current);
    changeSession(FOUNDER); // Same-account token refresh does not create another app visit.
    expect(controller.snapshot.report).toBe(current);
  });
  it('cancels the old date request and never shows its values under new filters', async () => {
    const { api, controller } = setup();
    await ready(controller);
    const old = deferred<AnalyticsReport>(), spy = vi.spyOn(api.analytics!, 'report').mockReturnValueOnce(old.promise);
    const pending = controller.refresh();
    const signal = spy.mock.calls[0]![1]!;
    await controller.applyFilter({ from: '2026-12-01', to: '2026-12-07' });
    expect(signal.aborted).toBe(true);
    old.resolve(reportFixture()); await pending;
    expect(controller.snapshot.report!.filter.from).toBe('2026-12-01');
  });
  it('clears existing values when a fresh read reports a revoked admin role', async () => {
    const { api, controller } = setup();
    await ready(controller);
    vi.spyOn(api.analytics!, 'report').mockRejectedValueOnce(new ApiError('unauthorized', 'private database message'));
    await controller.refresh();
    expect(controller.snapshot.phase).toBe('denied');
    expect(controller.snapshot.report).toBeNull();
    expect(controller.snapshot.error).not.toContain('database');
  });
  it('does not restore a stale launch session after a newer login', async () => {
    const { api, controller } = setup('signedout'), boot = deferred<Session | null>();
    vi.spyOn(api, 'getSession').mockReturnValueOnce(boot.promise);
    const startup = controller.start();
    await controller.signIn('founder', 'transient test password');
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
    boot.resolve(null); await startup;
    expect(controller.snapshot.session).toEqual(FOUNDER);
    expect(controller.snapshot.phase).toBe('ready');
  });
  it('fails closed while offline and clears persisted credentials even if server sign-out fails', async () => {
    const { api, controller, clearAuth, changeSession } = setup();
    await ready(controller);
    vi.spyOn(api, 'signOut').mockRejectedValueOnce(new ApiError('network', 'raw exception'));
    await controller.signOut();
    expect(controller.snapshot.phase).toBe('signedOut');
    expect(controller.snapshot.report).toBeNull();
    expect(clearAuth).toHaveBeenCalled();
    changeSession(FOUNDER); // An automatic late token event must not undo intentional sign-out.
    expect(controller.snapshot.phase).toBe('signedOut');
    expect(controller.snapshot.error).not.toContain('raw exception');
  });
  it('handles missing analytics and network failures without fabricating values', async () => {
    const missing = setup(); missing.api.analytics = undefined;
    await missing.controller.start();
    await vi.waitFor(() => expect(missing.controller.snapshot.phase).toBe('error'));
    const offline = setup('error'); await offline.controller.start();
    await vi.waitFor(() => expect(offline.controller.snapshot.phase).toBe('error'));
    expect(offline.controller.snapshot.report).toBeNull();
    expect(offline.controller.snapshot.error).not.toContain('Synthetic unavailable server');
  });
});
describe('fresh authorized CSV exports', () => {
  it('calls exportCsv for a new read, and downloads only while the same account and filters remain active', async () => {
    const { api, controller, download } = setup(); await ready(controller);
    const spy = vi.spyOn(api.analytics!, 'exportCsv');
    await controller.exportCsv();
    expect(spy).toHaveBeenCalledWith(controller.snapshot.filter);
    expect(download).toHaveBeenCalledTimes(1);
    expect(download.mock.calls[0]![1]).toMatch(/^bevi-analytics-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/);
  });
  it.each(['signout', 'switch', 'filter', 'dispose'])('prevents a delayed privileged export after %s', async action => {
    const { api, controller, changeSession, download } = setup(); await ready(controller);
    const exportResult = deferred<string>();
    vi.spyOn(api.analytics!, 'exportCsv').mockReturnValueOnce(exportResult.promise);
    const pending = controller.exportCsv();
    if (action === 'signout') await controller.signOut();
    if (action === 'switch') changeSession(MEMBER);
    if (action === 'filter') await controller.applyFilter({ from: '2026-12-01', to: '2026-12-07' });
    if (action === 'dispose') controller.dispose();
    exportResult.resolve('privileged old report'); await pending;
    expect(download).not.toHaveBeenCalled();
  });
  it('removes the old report when export reauthorization is denied', async () => {
    const { api, controller, download } = setup(); await ready(controller);
    vi.spyOn(api.analytics!, 'exportCsv').mockRejectedValueOnce(new ApiError('unauthorized', 'role revoked'));
    await controller.exportCsv();
    expect(download).not.toHaveBeenCalled();
    expect(controller.snapshot.phase).toBe('denied');
    expect(controller.snapshot.report).toBeNull();
  });
});
