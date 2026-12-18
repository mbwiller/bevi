import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANALYTICS_DEFINITIONS } from '@bevi/shared';
import { DashboardController, type DashboardState } from '../src/controller';
import { mountDashboard } from '../src/mount';
import { SECTIONS } from '../src/model';
import { renderDashboard } from '../src/view';
import { FOUNDER, MEMBER, PREVIEW_NOW, fixtureApi, reportFixture } from './fixtures';

const options = { section: 'overview' as const, theme: 'light' as const, now: PREVIEW_NOW };
function state(): DashboardState { const report = reportFixture(); return { phase: 'ready', session: FOUNDER, filter: report.filter, report, error: null, exporting: false, exportError: null }; }
const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach(stop => stop()); document.body.replaceChildren(); history.replaceState(null, '', '/'); });
function show(s: DashboardState, section = options.section as typeof SECTIONS[number]['id']) {
  document.body.innerHTML = renderDashboard(s, { ...options, section });
}
function control(label: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>('button,a')].find(el => {
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove());
    return (el.getAttribute('aria-label') ?? copy.textContent?.trim()) === label;
  });
  expect(found, `control: ${label}`).toBeTruthy(); return found!;
}
async function live(mode = 'ready') {
  const { api, changeSession } = fixtureApi(mode), download = vi.fn();
  const controller = new DashboardController(api, { now: () => PREVIEW_NOW, download, clearAuth: vi.fn() });
  const root = document.createElement('div'); document.body.append(root);
  cleanups.push(mountDashboard(root, controller, { now: () => PREVIEW_NOW }));
  await vi.waitFor(() => expect(['ready', 'signedOut', 'denied', 'error']).toContain(controller.snapshot.phase));
  return { root, api, controller, changeSession, download };
}

describe('accessible aggregate views', () => {
  it('renders every metric definition in its section, with no unlabelled missing data', () => {
    for (const section of SECTIONS) {
      show(state(), section.id);
      expect(document.querySelector('h1')?.textContent).toBe(section.label);
      for (const d of ANALYTICS_DEFINITIONS.filter(d => d.section === section.id)) expect(document.body.textContent).toContain(d.definition);
      expect(document.body.textContent).toContain('America/New_York');
      expect(document.body.textContent).toContain('Data coverage');
      expect(document.body.textContent).not.toContain('NaN');
      expect(document.querySelectorAll('input:not([name])')).toHaveLength(0);
    }
  });
  it('presents distinct opt-in and impression samples without treating them as a single funnel', () => {
    show(state());
    const region = document.querySelector('[aria-labelledby="engagement-title"]')!;
    expect(region.textContent).toContain('Usage sharing is optional');
    expect(region.textContent).toContain('11 / 22');
    expect(region.textContent).toContain('35 / 148');
    expect(region.textContent).toContain('14 / 25');
    expect(region.textContent).toContain('322');
    expect(region.textContent).toContain('Small sample');
    expect(region.querySelectorAll('.metric-card')).toHaveLength(5);
    show(state(), 'activation');
    expect(document.body.textContent).toContain('Starter drinks count toward');
    expect(document.querySelectorAll('#metric-voluntary_rank_7d')).toHaveLength(1);
  });
  it('does not turn an older server into a dashboard of zeros', () => {
    const s = state();
    s.report!.rows = s.report!.rows.filter(r => !['voluntary_rank_7d','logging_three_days','rec_loved_rate','repeat_log_median_ms'].includes(r.metric));
    show(s);
    expect(document.querySelector('#engagement-title')).toBeNull();
    expect(document.querySelector('#metric-dau')).toBeTruthy();
    show(s, 'activation');
    expect(document.querySelector('#metric-voluntary_rank_7d')?.closest('article')?.textContent).toContain('Unavailable');
  });
  it('shows unknown and immature retention as unavailable, with no invented percentage', () => {
    const s = state();
    s.report!.rows = [{ metric: 'retention_d1', group: '2026-12-07', value: 0, denominator: 0, users: 2, previous: null, previousDenominator: null, status: 'unavailable', note: 'Immature' }];
    show(s, 'retention');
    const table = document.querySelector('.retention-table')!;
    expect(table.textContent).toContain('Unavailable');
    expect(table.textContent).toContain('0 eligible observations');
    expect(table.textContent).not.toContain('0%');
    expect(table.textContent).toContain('Small sample');
  });
  it('shows labelled sign-in, denied, loading, empty and retryable error states', () => {
    const s = state();
    show({ ...s, phase: 'signedOut', session: null, report: null });
    expect(document.querySelector('input[type=password]')?.closest('label')?.textContent).toBe('Password');
    expect(document.querySelector('input[name=username]')?.getAttribute('autocomplete')).toBe('username');
    show({ ...s, phase: 'denied', report: null }); expect(document.body.textContent).toContain('Founder access required');
    show({ ...s, phase: 'loading', report: null }); expect(document.querySelector('[aria-busy=true]')).toBeTruthy();
    s.report!.rows = [];
    show(s); expect(document.body.textContent).toContain('No observations for these filters');
    show({ ...s, phase: 'error', report: null, error: 'Could not load the report.' }); expect(control('Try again')).toBeTruthy();
  });
  it('escapes untrusted group labels, notes, releases and session handles', () => {
    const s = state(), attack = '<img src=x onerror="window.leak=1">';
    s.session = { ...FOUNDER, handle: attack };
    s.report!.versions = [attack];
    s.report!.rows.push({ metric: 'api_failures', group: attack, value: 1, previous: null, users: 1, denominator: 2, previousDenominator: null, status: 'partial', note: attack });
    show(s, 'reliability');
    expect(document.querySelector('img[src=x]')).toBeNull();
    expect(document.querySelector('[onerror]')).toBeNull();
    expect(document.body.textContent).toContain(attack);
    expect(document.querySelectorAll('script')).toHaveLength(0);
  });
  it('makes the chart values available in a table and keeps missing days distinct from zero', () => {
    const s = state();
    const active = s.report!.rows.find(r => r.metric === 'daily_active')!;
    active.status = 'not_instrumented'; active.value = null;
    show(s);
    expect(document.querySelector('svg[role=img] title')?.textContent).toContain('New York');
    const table = document.querySelector('[aria-label="Daily activity data"]')!;
    expect(table.textContent).toContain('Not instrumented');
    expect(table.querySelectorAll('tbody tr')).toHaveLength(30);
    expect(document.querySelectorAll('.series-active')).toHaveLength(29);
  });
});
describe('dashboard interactions', () => {
  it('navigates all views and switches themes without making more report requests', async () => {
    const { api } = await live(), spy = vi.spyOn(api.analytics!, 'report');
    control('Retention').click();
    expect(document.querySelector('h1')?.textContent).toBe('Retention');
    expect(location.hash).toBe('#retention');
    const date = document.querySelector<HTMLInputElement>('[name=from]')!;
    date.value = '2026-12-01';
    const details = document.querySelector('details')!; details.open = true;
    control('Use dark mode').click(); expect(document.documentElement.dataset.theme).toBe('dark');
    control('Use light mode').click(); expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.querySelector<HTMLInputElement>('[name=from]')!.value).toBe('2026-12-01');
    expect(document.querySelector('details')!.open).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });
  it('validates dates before requesting, and includes platform/cohort/internal filters', async () => {
    const { api, controller } = await live(), spy = vi.spyOn(api.analytics!, 'report');
    const form = document.querySelector<HTMLFormElement>('#filters')!;
    (form.elements.namedItem('from') as HTMLInputElement).value = '2026-08-01';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(document.querySelector('#filter-error')?.textContent).toContain('90 days');
    expect(spy).not.toHaveBeenCalled();
    (form.elements.namedItem('from') as HTMLInputElement).value = '2026-12-01';
    (form.elements.namedItem('platform') as HTMLSelectElement).value = 'ios';
    (form.elements.namedItem('cohort') as HTMLSelectElement).value = 'new';
    (form.elements.namedItem('includeInternal') as HTMLInputElement).checked = true;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ from: '2026-12-01', platform: 'ios', cohort: 'new', includeInternal: true }), expect.any(AbortSignal));
    expect(document.body.textContent).toContain('Internal traffic included');
  });
  it('uses New York preset days and exports the selected period', async () => {
    const { controller, download } = await live();
    control('Today').click(); await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
    expect(controller.snapshot.filter).toMatchObject({ from: '2026-12-08', to: '2026-12-08' });
    expect(document.body.textContent).toContain('Today is still in progress');
    control('Export CSV').click(); await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(download.mock.calls[0]![1]).toContain('2026-12-08-to-2026-12-08');
  });
  it('clears passwords immediately on submit and never puts them in report state', async () => {
    const { api, controller } = await live('signedout'), signIn = vi.spyOn(api, 'signIn');
    const form = document.querySelector<HTMLFormElement>('#signin')!;
    (form.elements.namedItem('username') as HTMLInputElement).value = 'founder';
    const password = form.elements.namedItem('password') as HTMLInputElement;
    password.value = 'transient-password-fixture';
    control('Use dark mode').click();
    expect(password.isConnected).toBe(true);
    expect(password.value).toBe('transient-password-fixture');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(password.value).toBe('');
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
    expect(signIn).toHaveBeenCalledWith({ username: 'founder', password: 'transient-password-fixture' });
    expect(document.body.innerHTML).not.toContain('transient-password-fixture');
    expect(JSON.stringify(controller.snapshot)).not.toContain('transient-password-fixture');
  });
  it('removes all metric values from the DOM on account changes and pagehide', async () => {
    const { controller, changeSession } = await live();
    expect(document.querySelector('.metric-value')).toBeTruthy();
    changeSession(MEMBER);
    expect(document.querySelector('.metric-value')).toBeNull();
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('denied'));
    changeSession(FOUNDER);
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    expect(document.querySelector('.metric-value')).toBeNull();
    expect(controller.snapshot.report).toBeNull();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await vi.waitFor(() => expect(controller.snapshot.phase).toBe('ready'));
  });
});
