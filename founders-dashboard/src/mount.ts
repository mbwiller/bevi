import type { AnalyticsFilter, AnalyticsSection } from '@bevi/shared';
import { DashboardController } from './controller';
import { SECTIONS, filterProblem, preset } from './model';
import { renderDashboard } from './view';

export function mountDashboard(root: HTMLElement, controller: DashboardController, options: { now?: () => Date; preview?: boolean } = {}): () => void {
  const now = options.now ?? (() => new Date());
  const initial = location.hash.slice(1);
  let section: AnalyticsSection = SECTIONS.find(s => s.id === initial)?.id ?? 'overview';
  let theme: 'light' | 'dark' = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const render = () => {
    const focused = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement : null;
    const action = focused?.dataset.action;
    document.documentElement.dataset.theme = theme;
    document.title = `Bevi founders · ${SECTIONS.find(s => s.id === section)!.label}`;
    root.innerHTML = renderDashboard(controller.snapshot, { section, theme, now: now(), preview: options.preview });
    if (action && /^[a-z]+$/.test(action)) root.querySelector<HTMLElement>(`[data-action="${action}"]`)?.focus();
  };
  const stop = controller.subscribe(render);
  function filterFrom(form: HTMLFormElement): AnalyticsFilter {
    const data = new FormData(form), platform = String(data.get('platform') ?? ''), appVersion = String(data.get('appVersion') ?? '');
    return { from: String(data.get('from')), to: String(data.get('to')), cohort: String(data.get('cohort') ?? 'all') as AnalyticsFilter['cohort'],
      includeInternal: data.get('includeInternal') === 'on', ...(platform ? { platform: platform as AnalyticsFilter['platform'] } : {}), ...(appVersion ? { appVersion } : {}) };
  }
  function apply(filter: AnalyticsFilter) {
    const problem = filterProblem(filter, now());
    const field = root.querySelector<HTMLElement>('#filter-error');
    if (problem) {
      if (field) { field.textContent = problem; field.setAttribute('tabindex', '-1'); field.focus(); }
      return;
    }
    void controller.applyFilter(filter);
  }
  function submit(event: Event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();
    if (form.id === 'signin') {
      const username = form.elements.namedItem('username') as HTMLInputElement;
      const password = form.elements.namedItem('password') as HTMLInputElement;
      const value = password.value;
      password.value = '';
      void controller.signIn(username.value, value);
    } else if (form.id === 'filters') apply(filterFrom(form));
  }
  function click(event: Event) {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('[data-action],[data-section],[data-preset]');
    if (!target || !root.contains(target) || target.matches(':disabled')) return;
    const view = SECTIONS.find(s => s.id === target.dataset.section);
    if (view) {
      event.preventDefault();
      section = view.id;
      history.replaceState(null, '', `#${section}`);
      render();
      root.querySelector<HTMLElement>('#main')?.focus();
    } else if (target.dataset.preset) {
      const form = root.querySelector<HTMLFormElement>('#filters');
      if (form) apply({ ...filterFrom(form), ...preset(target.dataset.preset === 'today' ? 1 : Number(target.dataset.preset), now(), target.dataset.preset === 'today') });
    } else switch (target.dataset.action) {
      case 'theme': {
        theme = theme === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = theme;
        target.textContent = theme === 'light' ? 'Dark mode' : 'Light mode';
        target.setAttribute('aria-label', `Use ${theme === 'light' ? 'dark' : 'light'} mode`);
        break;
      }
      case 'signout': void controller.signOut(); break;
      case 'retry': void controller.retry(); break;
      case 'refresh': void controller.refresh(); break;
      case 'export': void controller.exportCsv(); break;
    }
  }
  function hashChange() {
    const view = SECTIONS.find(s => s.id === location.hash.slice(1));
    if (view) { section = view.id; render(); }
  }
  function pageHide() { controller.dispose(); }
  function pageShow(event: PageTransitionEvent) { if (event.persisted) void controller.start(); }
  root.addEventListener('click', click);
  root.addEventListener('submit', submit);
  window.addEventListener('hashchange', hashChange);
  window.addEventListener('pagehide', pageHide);
  window.addEventListener('pageshow', pageShow);
  void controller.start();
  return () => {
    stop(); controller.dispose(); root.replaceChildren();
    root.removeEventListener('click', click); root.removeEventListener('submit', submit);
    window.removeEventListener('hashchange', hashChange); window.removeEventListener('pagehide', pageHide); window.removeEventListener('pageshow', pageShow);
  };
}
