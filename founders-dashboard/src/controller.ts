import { isApiError, type AnalyticsFilter, type AnalyticsReport, type BeviApi, type Session } from '@bevi/shared';
import { filterProblem, preset } from './model';

export type DashboardApi = Pick<BeviApi, 'getSession' | 'onAuthChange' | 'signIn' | 'signOut' | 'analytics'>;
export type Phase = 'checking' | 'signedOut' | 'signingIn' | 'signingOut' | 'authorizing' | 'denied' | 'loading' | 'ready' | 'error';
export interface DashboardState {
  phase: Phase;
  session: Session | null;
  filter: AnalyticsFilter;
  report: AnalyticsReport | null;
  error: string | null;
  exporting: boolean;
  exportError: string | null;
}
interface Options {
  now?: () => Date;
  clearAuth: () => void;
  forgetTransientAuth?: () => void;
  download: (csv: string, filename: string) => void;
}

/** No report cache or browser persistence. Every read/export is authorized by the backend. */
export class DashboardController {
  private state: DashboardState;
  private listeners = new Set<(state: DashboardState) => void>();
  private generation = 0;
  private request = 0;
  private authEvents = 0;
  private authAction = 0;
  private knownSession = false;
  private acceptAuth = true;
  private active = false;
  private unsubscribe: (() => void) | null = null;
  private abort: AbortController | null = null;
  private now: () => Date;

  constructor(private api: DashboardApi, private options: Options) {
    this.now = options.now ?? (() => new Date());
    this.state = { phase: 'checking', session: null, filter: { ...preset(30, this.now()), cohort: 'all', includeInternal: false }, report: null, error: null, exporting: false, exportError: null };
  }
  get snapshot(): DashboardState { return this.state; }
  subscribe(listener: (state: DashboardState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => { this.listeners.delete(listener); };
  }
  private publish(patch: Partial<DashboardState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
  private invalidate() {
    this.generation++;
    this.request++;
    this.abort?.abort();
    this.abort = null;
  }
  private current(generation: number, request?: number): boolean {
    return this.active && this.generation === generation && (request === undefined || this.request === request);
  }
  async start(): Promise<void> {
    if (this.active) return;
    this.active = true;
    this.acceptAuth = true;
    try {
      this.unsubscribe = this.api.onAuthChange(session => {
        this.authEvents++;
        if (this.acceptAuth) this.receiveSession(session);
        else this.options.clearAuth();
      });
    } catch {
      this.publish({ phase: 'error', report: null, error: 'Could not start your session. Reload the page and try again.' });
      return;
    }
    await this.checkSession();
  }
  private async checkSession() {
    const events = this.authEvents, action = this.authAction;
    this.publish({ phase: 'checking', report: null, error: null });
    try {
      const session = await this.api.getSession();
      if (this.active && events === this.authEvents && action === this.authAction) this.receiveSession(session, true);
    } catch {
      if (this.active && events === this.authEvents && action === this.authAction) this.publish({ phase: 'error', report: null, error: 'Could not check your session. Check your connection and try again.' });
    }
  }
  private receiveSession(session: Session | null, force = false) {
    if (!force && this.knownSession && this.state.session?.userId === session?.userId) return;
    this.knownSession = true;
    this.invalidate();
    this.publish({ session, report: null, phase: session ? 'authorizing' : 'signedOut', error: null, exporting: false, exportError: null });
    if (session) {
      // Do not call back into the auth client inside its synchronous auth listener.
      const generation = this.generation;
      void Promise.resolve().then(() => this.authorize(generation));
    }
  }
  private async authorize(generation: number) {
    if (!this.current(generation)) return;
    if (!this.api.analytics) {
      this.publish({ phase: 'error', error: 'Reporting is not available yet. Try again after setup is complete.' });
      return;
    }
    try {
      const allowed = await this.api.analytics.canRead();
      if (!this.current(generation)) return;
      if (!allowed) { this.publish({ phase: 'denied', report: null }); return; }
      await this.refresh();
    } catch (error) { if (this.current(generation)) this.readFailed(error); }
  }
  private readFailed(error: unknown) {
    const denied = isApiError(error) && error.code === 'unauthorized';
    this.invalidate();
    this.publish({ phase: denied ? 'denied' : 'error', report: null, exporting: false, exportError: null,
      error: denied ? 'Founder access could not be verified. Sign in with an admin account.' : 'Could not load the report. Check your connection and try again.' });
  }
  async signIn(username: string, password: string): Promise<void> {
    if (!this.active || this.state.phase === 'signingOut' || this.state.phase === 'signingIn') return;
    const action = ++this.authAction, events = this.authEvents;
    this.acceptAuth = true;
    this.invalidate();
    this.publish({ phase: 'signingIn', session: null, report: null, error: null, exporting: false, exportError: null });
    try {
      const session = await this.api.signIn({ username: username.trim().toLowerCase(), password });
      if (this.active && action === this.authAction && events === this.authEvents) this.receiveSession(session, true);
      else if (!this.acceptAuth) this.options.clearAuth();
    } catch (error) {
      if (!this.active || action !== this.authAction || events !== this.authEvents) return;
      this.publish({ phase: 'signedOut', error: isApiError(error) && error.code === 'network'
        ? 'Could not reach Bevi. Check your connection and try again.'
        : 'Could not sign in. Check your username and password.' });
    }
  }
  async signOut(): Promise<void> {
    if (!this.active || this.state.phase === 'signingOut') return;
    const action = ++this.authAction;
    this.acceptAuth = false;
    this.knownSession = false;
    this.invalidate();
    // Privileged content and in-flight downloads disappear before signOut's first await.
    this.publish({ phase: 'signingOut', session: null, report: null, error: null, exporting: false, exportError: null });
    let error: string | null = null;
    try { await this.api.signOut(); }
    catch { error = 'Signed out on this tab. Server sign-out could not be confirmed.'; }
    finally {
      this.options.clearAuth();
      if (this.active && action === this.authAction) this.publish({ phase: 'signedOut', error });
    }
  }
  async applyFilter(filter: AnalyticsFilter): Promise<void> {
    const error = filterProblem(filter, this.now());
    if (error) throw new Error(error);
    // Publish the new filter together with loading/cleared data in refresh(), never
    // a new filter attached to values from the previous report.
    this.state = { ...this.state, filter: { ...filter } };
    await this.refresh();
  }
  async refresh(): Promise<void> {
    if (!this.active || !this.state.session || !this.acceptAuth || !this.api.analytics) return;
    this.abort?.abort();
    const abort = new AbortController();
    this.abort = abort;
    const generation = this.generation, request = ++this.request, filter = { ...this.state.filter };
    this.publish({ phase: 'loading', report: null, error: null, exporting: false, exportError: null });
    try {
      const report = await this.api.analytics.report(filter, abort.signal);
      if (!this.current(generation, request)) return;
      this.publish({ phase: 'ready', report });
    } catch (error) {
      if (this.current(generation, request)) this.readFailed(error);
    }
  }
  async retry(): Promise<void> {
    if (this.state.session) this.receiveSession(this.state.session, true);
    else await this.checkSession();
  }
  async exportCsv(): Promise<void> {
    if (!this.api.analytics || this.state.phase !== 'ready' || this.state.exporting) return;
    const generation = this.generation, request = this.request, filter = { ...this.state.filter };
    this.publish({ exporting: true, exportError: null });
    try {
      const csv = await this.api.analytics.exportCsv(filter);
      if (!this.current(generation, request) || this.state.phase !== 'ready') return;
      this.options.download(csv, `bevi-analytics-${filter.from}-to-${filter.to}.csv`);
      this.publish({ exporting: false });
    } catch (error) {
      if (!this.current(generation, request)) return;
      if (isApiError(error) && error.code === 'unauthorized') this.readFailed(error);
      else this.publish({ exporting: false, exportError: 'Could not export the report. Try again.' });
    }
  }
  /** Also clears the DOM before a page can enter the browser's back/forward cache. */
  dispose(): void {
    this.active = false;
    this.authAction++;
    this.knownSession = false;
    this.invalidate();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.options.forgetTransientAuth?.();
    this.publish({ phase: 'checking', session: null, report: null, error: null, exporting: false, exportError: null });
  }
}
