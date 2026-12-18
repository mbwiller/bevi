import { ANALYTICS_DEFINITIONS, ANALYTICS_TIMEZONE, type AnalyticsDefinition, type AnalyticsReport, type AnalyticsRow, type AnalyticsSection } from '@bevi/shared';
import type { DashboardState } from './controller';
import { AVAILABILITY, SECTIONS, comparison, dateLabel, escape as e, groupLabel, hasValue, metricValue, number, nyDay, sample, shiftDay, smallSample, timestamp, validDay } from './model';

export interface ViewOptions { section: AnalyticsSection; theme: 'light' | 'dark'; now: Date; preview?: boolean }
const busy = (state: DashboardState) => ['checking', 'signingIn', 'signingOut', 'authorizing', 'loading'].includes(state.phase);
const disabled = (condition: boolean) => condition ? ' disabled' : '';
const selected = (condition: boolean) => condition ? ' selected' : '';
function definition(id: string): AnalyticsDefinition { return ANALYTICS_DEFINITIONS.find(d => d.id === id)!; }
function rows(report: AnalyticsReport, id: string): AnalyticsRow[] { return report.rows.filter(r => r.metric === id); }
function absent(id: string): AnalyticsRow {
  return { metric: id, group: 'all', value: null, previous: null, users: null, denominator: null, previousDenominator: null,
    status: definition(id).source === 'none' ? 'not_instrumented' : 'unavailable', note: 'No observations returned for this metric and these filters.' };
}
function row(report: AnalyticsReport, id: string): AnalyticsRow { return rows(report, id).find(r => r.group === 'all') ?? absent(id); }
function availability(r: AnalyticsRow, d: AnalyticsDefinition): string {
  if (hasValue(r) && ['percent', 'ratio'].includes(d.unit) && !(r.denominator !== null && r.denominator > 0)) return 'No eligible sample';
  return AVAILABILITY[r.status] ?? 'Unavailable';
}
function range(report: AnalyticsReport): string { return `${dateLabel(report.filter.from)} – ${dateLabel(report.filter.to)}`; }
function sourceDetails(report: AnalyticsReport, d: AnalyticsDefinition): string {
  const coverage = report.coverage.find(c => c.source === d.source);
  if (!coverage) return '<p>No collection coverage is established for this source.</p>';
  return `<p><strong>Source:</strong> ${e(groupLabel(d.source))} · ${e(AVAILABILITY[coverage.status])}</p>
    <p>${e(coverage.note)}</p><p>First observation: ${e(timestamp(coverage.from))}. Through: ${e(timestamp(coverage.through))}.
    Retention: ${coverage.retentionDays === null ? 'with the account' : `${e(coverage.retentionDays)} days`}.</p>`;
}
function details(report: AnalyticsReport, d: AnalyticsDefinition, note = ''): string {
  return `<details class="metric-details"><summary>Definition &amp; coverage</summary><div>
    <p>${e(d.definition)}</p>${note ? `<p>${e(note)}</p>` : ''}
    <p><strong>Window:</strong> ${e(range(report))} · ${ANALYTICS_TIMEZONE}.</p>${sourceDetails(report, d)}
  </div></details>`;
}
function metricCard(report: AnalyticsReport, id: string): string {
  const d = definition(id), r = row(report, id), change = comparison(r, d);
  return `<article class="metric-card" aria-labelledby="metric-${e(id)}">
    <div class="metric-top"><h2 id="metric-${e(id)}">${e(d.label)}</h2><span class="status">${e(availability(r, d))}</span></div>
    <p class="metric-value">${e(metricValue(r, d))}${d.unit === 'ratio' ? '<span class="unit">per user</span>' : ''}</p>
    <p class="comparison">${e(change.change)}<span>${e(change.previous)}</span></p>
    <p class="sample">${e(sample(r, d))}${smallSample(r) ? '<span class="small-sample">Small sample · interpret with care</span>' : ''}</p>
    ${details(report, d, r.note)}
  </article>`;
}
function groupedTable(report: AnalyticsReport, d: AnalyticsDefinition, items: AnalyticsRow[]): string {
  return `<article class="panel grouped"><div class="panel-heading"><h2>${e(d.label)}</h2><span class="caption">${e(items.length)} aggregate groups</span></div>
    ${d.id === 'recommendations_viewed' ? '<p class="caption">Position, category and policy each group the same views. Do not add counts across dimensions.</p>' : ''}
    ${d.id === 'api_failures' ? '<p class="caption">Error-code rows break down the action totals. Do not add them to their parent action.</p>' : ''}
    ${details(report, d)}
    ${items.length ? `<div class="table-scroll" tabindex="0" role="region" aria-label="${e(d.label)} table"><table>
      <caption>${e(d.label)} · ${e(range(report))} · ${ANALYTICS_TIMEZONE}</caption>
      <thead><tr><th scope="col">Group</th><th scope="col">Value</th><th scope="col">Sample</th><th scope="col">Previous period</th><th scope="col">Coverage</th></tr></thead>
      <tbody>${items.map(r => { const change = comparison(r, d); return `<tr>
        <th scope="row">${e(groupLabel(r.group))}</th><td class="numeric">${e(metricValue(r, d))}</td>
        <td>${e(sample(r, d))}${smallSample(r) ? '<small>Small sample</small>' : ''}</td>
        <td>${e(change.change)}<small>${e(change.previous)}</small></td>
        <td>${e(availability(r, d))}${r.note ? `<small>${e(r.note)}</small>` : ''}</td></tr>`; }).join('')}</tbody>
    </table></div>` : '<p class="empty-inline">No observations for these filters. A missing group is not a measured zero.</p>'}
  </article>`;
}
function dailyChart(report: AnalyticsReport): string {
  const active = rows(report, 'daily_active'), created = rows(report, 'new_accounts').filter(r => r.group !== 'all');
  const days: string[] = [];
  for (let day = report.filter.from; day <= report.filter.to && days.length < 90; day = shiftDay(day, 1)) days.push(day);
  const values = (items: AnalyticsRow[]) => days.map(day => items.find(r => r.group === day));
  const a = values(active), b = values(created);
  const max = Math.max(1, ...[...a, ...b].map(r => r && hasValue(r) ? r.value! : 0));
  const width = 792 / Math.max(1, days.length);
  const bars = (series: (AnalyticsRow | undefined)[], kind: string, offset: number) => series.map((r, i) => {
    if (!r || !hasValue(r)) return '';
    const height = Math.max(0, r.value!) / max * 168;
    return `<rect class="series-${kind}" x="${48 + i * width + offset * width}" y="${192 - height}" width="${width * 0.32}" height="${height}"><title>${e(dateLabel(days[i]!))}: ${e(r.value)} ${kind === 'active' ? 'active people' : 'new accounts'}</title></rect>`;
  }).join('');
  const observed = [...a, ...b].some(r => r && hasValue(r));
  return `<article class="panel daily-chart"><div class="panel-heading"><div><h2>Activity over time</h2><p>Daily people and new accounts. A person can appear on more than one day.</p></div>
    <div class="legend"><span><i class="key-active" aria-hidden="true"></i>Active people</span><span><i class="key-new" aria-hidden="true"></i>New accounts</span></div></div>
    ${observed ? `<svg class="chart" viewBox="0 0 864 232" role="img" aria-labelledby="daily-title daily-desc">
      <title id="daily-title">Active people and new accounts by New York day</title><desc id="daily-desc">${e(range(report))}. Missing observations have no bar. The data table below gives every value and its coverage.</desc>
      ${[0, .5, 1].map(f => `<line class="gridline" x1="48" x2="840" y1="${192 - 168 * f}" y2="${192 - 168 * f}"/><text x="38" y="${197 - 168 * f}" text-anchor="end">${e(number(max * f))}</text>`).join('')}
      ${bars(a, 'active', .12)}${bars(b, 'new', .54)}
      <text x="48" y="220">${e(dateLabel(days[0]!))}</text><text x="840" y="220" text-anchor="end">${e(dateLabel(days.at(-1)!))}</text>
    </svg>` : '<p class="empty-inline">No daily observations yet. Missing history is not shown as zero.</p>'}
    <p class="caption">${e(range(report))} · ${ANALYTICS_TIMEZONE}. Filled bars: active people. Outlined bars: new accounts.</p>
    <details><summary>View daily data</summary><div class="table-scroll" tabindex="0" role="region" aria-label="Daily activity data"><table><caption>Daily activity values and coverage</caption>
      <thead><tr><th scope="col">New York day</th><th scope="col">Active people</th><th scope="col">New accounts</th></tr></thead><tbody>
      ${days.map((day, i) => `<tr><th scope="row">${e(dateLabel(day))}</th>${[a[i] ?? absent('daily_active'), b[i] ?? absent('new_accounts')].map(r => `<td>${e(metricValue(r, definition(r.metric)))}<small>${e(availability(r, definition(r.metric)))}</small></td>`).join('')}</tr>`).join('')}
      </tbody></table></div></details>
    <div class="definitions-pair">${details(report, definition('daily_active'))}${details(report, definition('new_accounts'))}</div>
  </article>`;
}
function funnel(report: AnalyticsReport): string {
  const ids = ['onboarding_profile', 'onboarding_picks', 'onboarding_complete'];
  return `<article class="panel"><div class="panel-heading"><div><h2>Observed onboarding</h2><p>Ordered steps within seven days of signup, among mature observed signup cohorts.</p></div></div>
    <ol class="funnel">${ids.map((id, i) => {
      const r = row(report, id), d = definition(id), measurable = hasValue(r) && r.denominator !== null && r.denominator > 0;
      return `<li><div class="funnel-title"><span class="step-number">0${i + 1}</span><h3>${e(d.label)}</h3><strong>${e(metricValue(r, d))}</strong></div>
        ${measurable ? `<meter min="0" max="${r.denominator}" value="${r.value}" aria-label="${e(d.label)}: ${r.value} of ${r.denominator}"></meter>` : '<p class="caption">No eligible observed cohort</p>'}
        <p class="caption">${e(sample(r, d))} · ${e(availability(r, d))}${smallSample(r) ? ' · Small sample' : ''}</p>${details(report, d, r.note)}</li>`;
    }).join('')}</ol>
    <p class="caption">Account totals and server ranking milestones use different populations; they are shown separately below.</p>
  </article>`;
}
function retention(report: AnalyticsReport): string {
  const ids = ['retention_d1', 'retention_d7', 'retention_d30'];
  const days = [...new Set(report.rows.filter(r => ids.includes(r.metric) && validDay(r.group)).map(r => r.group))].sort().reverse();
  return `<article class="panel"><div class="panel-heading"><div><h2>Signup cohorts</h2><p>Exact-day return visits, with seven extra days allowed for late arrivals. Each cell shows returned / eligible people.</p></div></div>
    ${days.length ? `<div class="table-scroll" tabindex="0" role="region" aria-label="Retention by signup cohort"><table class="retention-table"><caption>Signup cohorts in ${e(range(report))} · ${ANALYTICS_TIMEZONE}</caption>
      <thead><tr><th scope="col">Signup day</th>${ids.map(id => `<th scope="col">${e(definition(id).label)}</th>`).join('')}</tr></thead><tbody>
      ${days.map(day => `<tr><th scope="row">${e(dateLabel(day))}</th>${ids.map(id => {
        const r = rows(report, id).find(r => r.group === day) ?? absent(id), d = definition(id);
        return `<td><strong>${e(metricValue(r, d))}</strong><small>${e(sample(r, d))}</small><small>${e(availability(r, d))}${smallSample(r) ? ' · Small sample' : ''}</small></td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="empty-inline">No observed signup cohorts in this range. Return rates appear when cohorts have enough follow-up.</p>'}
    ${ids.map(id => `<div class="retention-definition"><h3>${e(definition(id).label)}</h3>${details(report, definition(id))}</div>`).join('')}
  </article>`;
}
function coveragePanel(report: AnalyticsReport): string {
  return `<section class="panel coverage" aria-labelledby="coverage-heading"><div class="panel-heading"><div><h2 id="coverage-heading">Data coverage</h2><p>Missing observations, opt-outs and late delivery can change these numbers.</p></div><span class="status">Aggregate data only</span></div>
    <dl class="freshness"><div><dt>Report generated</dt><dd>${e(timestamp(report.generatedAt))}</dd></div><div><dt>Latest usage received</dt><dd>${e(timestamp(report.lastReceivedAt))}</dd></div><div><dt>Collection installed</dt><dd>${e(timestamp(report.installedAt))}</dd></div></dl>
    ${report.deliveryFailures > 0 ? `<p class="notice" role="status">${e(number(report.deliveryFailures))} server milestone collection failures have been recorded. Affected incomplete histories are excluded.</p>` : ''}
    <details><summary>Sources, history and retention</summary><div class="table-scroll" tabindex="0" role="region" aria-label="Source coverage"><table><caption>Coverage reported by the server</caption>
      <thead><tr><th scope="col">Source</th><th scope="col">First observation</th><th scope="col">Through</th><th scope="col">Retention</th><th scope="col">Coverage and limits</th></tr></thead>
      <tbody>${report.coverage.map(c => `<tr><th scope="row">${e(groupLabel(c.source))}</th><td>${e(timestamp(c.from))}</td><td>${e(timestamp(c.through))}</td><td>${c.retentionDays === null ? 'With account' : `${e(c.retentionDays)} days`}</td><td>${e(AVAILABILITY[c.status])}<small>${e(c.note)}</small></td></tr>`).join('')}</tbody>
    </table></div></details><p class="caption">Account deletion removes associated observations and can revise past reports. No individual activity records are displayed or exported.</p>
  </section>`;
}
const engagement = ['voluntary_rank_7d', 'logging_three_days', 'rec_view_to_rank', 'rec_loved_rate', 'repeat_log_median_ms'] as const;

function engagementPanel(report: AnalyticsReport): string {
  // Older services only return the existing view-to-rank row. Don't imply a
  // data outage, or render a panel of empty percentages on those services.
  if (!engagement.some(id => id !== 'rec_view_to_rank' && rows(report, id).length)) return '';
  return `<section aria-labelledby="engagement-title">
    <div class="panel-heading"><div><h2 id="engagement-title">After the starter quiz</h2>
      <p>Each measure has its own sample. Usage sharing is optional. A qualifying recommendation needs an actual view.</p>
    </div></div>
    <div class="metrics-grid">${engagement.map(id => metricCard(report, id)).join('')}</div>
  </section>`;
}

function sectionContent(report: AnalyticsReport, section: AnalyticsSection): string {
  const excluded = new Set(section === 'overview' ? ['daily_active'] : section === 'activation' ? ['onboarding_profile', 'onboarding_picks', 'onboarding_complete'] : section === 'retention' ? ['retention_d1', 'retention_d7', 'retention_d30'] : []);
  const definitions = ANALYTICS_DEFINITIONS.filter(d => d.section === section && !excluded.has(d.id));
  const cards = definitions.filter(d => rows(report, d.id).some(r => r.group === 'all') || rows(report, d.id).length === 0);
  const groups = definitions.flatMap(d => {
    const grouped = rows(report, d.id).filter(r => r.group !== 'all');
    return grouped.length && !(section === 'overview' && d.id === 'new_accounts') ? [groupedTable(report, d, grouped)] : [];
  });
  return `${report.rows.length === 0 ? '<div class="notice" role="status"><strong>No observations for these filters.</strong> Missing history is shown as unavailable, not as zero. Try a different range or check collection coverage.</div>' : ''}
    ${section === 'recommendations' ? '<p class="notice">These are observed associations, not evidence that recommendations caused a save or ranking. Conversion uses mature views and a seven-day follow-up; served lists are not views.</p>' : ''}
    ${section === 'overview' ? engagementPanel(report) : ''}
    ${section === 'activation' ? '<p class="notice">Starter drinks count toward the first and third ranking milestones. The post-onboarding measure requires a later, voluntary ranking from someone sharing usage.</p>' + funnel(report) : ''}
    ${section === 'retention' ? retention(report) : ''}
    <div class="metrics-grid">${cards.map(d => metricCard(report, d.id)).join('')}</div>
    ${section === 'overview' ? dailyChart(report) : ''}${groups.join('')}${coveragePanel(report)}`;
}
function filterForm(state: DashboardState, options: ViewOptions): string {
  const f = state.filter, versions = [...new Set([...(state.report?.versions ?? []), ...(f.appVersion ? [f.appVersion] : [])])].sort();
  return `<form id="filters" class="filters" aria-label="Report filters"><fieldset${disabled(busy(state))}><legend class="sr-only">Report filters</legend>
    <div class="filter-fields"><label>From<input name="from" type="date" required value="${e(f.from)}" min="${shiftDay(nyDay(options.now), -210)}" max="${nyDay(options.now)}"></label>
    <label>To<input name="to" type="date" required value="${e(f.to)}" min="${shiftDay(nyDay(options.now), -210)}" max="${nyDay(options.now)}"></label>
    <label>Platform<select name="platform"><option value="">All platforms</option><option value="ios"${selected(f.platform === 'ios')}>iOS</option><option value="web"${selected(f.platform === 'web')}>Web</option></select></label>
    <label>App version<select name="appVersion"><option value="">All versions</option>${versions.map(v => `<option${selected(f.appVersion === v)} value="${e(v)}">${e(v)}</option>`).join('')}</select></label>
    <label>Account cohort<select name="cohort"><option value="all"${selected(!f.cohort || f.cohort === 'all')}>All accounts</option><option value="new"${selected(f.cohort === 'new')}>New in period</option><option value="existing"${selected(f.cohort === 'existing')}>Existing before period</option></select></label>
    <button class="button primary" type="submit">Apply filters</button></div>
    <div class="filter-bottom"><div class="presets" aria-label="Date presets">${[7, 30, 90].map(n => `<button type="button" class="button quiet" data-preset="${n}">Last ${n} days</button>`).join('')}<button type="button" class="button quiet" data-preset="today">Today</button></div>
    <label class="checkbox"><input name="includeInternal" type="checkbox"${f.includeInternal ? ' checked' : ''}>Include internal traffic</label></div>
    </fieldset><p id="filter-error" class="form-error" role="alert"></p>
    <p class="caption">Dates use ${ANALYTICS_TIMEZONE}. Presets exclude today. Internal means explicitly marked admin or tester.</p>
  </form>`;
}
function authContent(state: DashboardState): string {
  if (['checking', 'authorizing', 'signingOut'].includes(state.phase)) {
    const text = state.phase === 'checking' ? 'Checking your session' : state.phase === 'authorizing' ? 'Checking founder access' : 'Signing out';
    return `<section class="auth-card"><p class="eyebrow">Founders dashboard</p><h1>${text}</h1><p role="status">One moment…</p></section>`;
  }
  if (state.phase === 'denied') return `<section class="auth-card"><p class="eyebrow">Founders dashboard</p><h1>Founder access required</h1><p>This account cannot read Bevi analytics. Sign in with an admin account.</p>${state.error ? `<p class="form-error">${e(state.error)}</p>` : ''}<div class="actions"><button class="button primary" data-action="signout">Sign out</button><button class="button" data-action="retry">Check access again</button></div></section>`;
  if (state.phase === 'error' && !state.session) return `<section class="auth-card"><p class="eyebrow">Founders dashboard</p><h1>Could not connect</h1><p role="alert">${e(state.error)}</p><button class="button primary" data-action="retry">Try again</button></section>`;
  return `<section class="auth-card"><p class="eyebrow">Founders dashboard</p><h1>A clearer view of Bevi.</h1><p>Usage, activation and retention in one place. Sign in with your Bevi admin account.</p>
    <form id="signin"><label>Username<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="30"${disabled(busy(state))}></label>
    <label>Password<input name="password" type="password" autocomplete="current-password" required${disabled(busy(state))}></label>
    ${state.error ? `<p class="form-error" role="alert">${e(state.error)}</p>` : ''}<button class="button primary" type="submit"${disabled(busy(state))}>${state.phase === 'signingIn' ? 'Signing in…' : 'Sign in'}</button></form>
    <p class="caption">Your session stays in this tab. Reports require admin access on every read and export.</p></section>`;
}
export function renderDashboard(state: DashboardState, options: ViewOptions): string {
  const section = SECTIONS.find(s => s.id === options.section)!, authenticated = Boolean(state.session) && ['loading', 'ready', 'error'].includes(state.phase);
  return `${options.preview ? '<div class="preview-banner" role="note">Synthetic preview · example data only · no live Bevi connection</div>' : ''}
    <a class="skip-link" href="#main">Skip to content</a><div class="dashboard-shell">
    <aside class="sidebar"><a class="brand" href="#overview" data-section="overview" aria-label="Bevi dashboard overview"><img class="wordmark-light" src="/assets/wordmark.svg" alt="Bevi" width="100" height="48"><img class="wordmark-dark" src="/assets/wordmark-dark.svg" alt="Bevi" width="100" height="48"></a>
    <p class="sidebar-caption">Founders dashboard</p>
    ${authenticated ? `<nav aria-label="Dashboard views">${SECTIONS.map((s, i) => `<a href="#${s.id}" data-section="${s.id}"${s.id === options.section ? ' aria-current="page"' : ''}><span class="nav-number" aria-hidden="true">0${i + 1}</span>${s.label}</a>`).join('')}</nav>` : '<p class="sidebar-note">Understand the moments that bring people back.</p>'}
    <div class="sidebar-foot"><p>Bevi, by the numbers.</p><p class="caption">${ANALYTICS_TIMEZONE}</p></div></aside>
    <div class="workspace"><header class="topbar"><span class="caption">${authenticated ? `Analytics / ${e(section.label)}` : 'Private analytics'}${options.preview ? ' / Synthetic preview' : ''}</span><div class="actions">
    <button class="button quiet" data-action="theme" aria-label="Use ${options.theme === 'light' ? 'dark' : 'light'} mode">${options.theme === 'light' ? 'Dark mode' : 'Light mode'}</button>
    ${state.session ? `<span class="account">@${e(state.session.handle)}</span><button class="button" data-action="signout">Sign out</button>` : ''}</div></header>
    <main id="main" tabindex="-1">${authenticated ? `<div class="page-heading"><div><p class="eyebrow">Founders dashboard</p><h1>${section.label}</h1><p>${section.description}</p></div><div class="actions">
      <button class="button" data-action="refresh"${disabled(busy(state))}>Refresh</button><button class="button primary" data-action="export"${disabled(state.phase !== 'ready' || state.exporting)}>${state.exporting ? 'Exporting…' : 'Export CSV'}</button></div></div>
      ${filterForm(state, options)}<div class="window-summary"><span>${e(dateLabel(state.filter.from))} – ${e(dateLabel(state.filter.to))}</span><span>${state.filter.includeInternal ? 'Internal traffic included' : 'Internal traffic excluded'}</span></div>
      ${state.filter.to === nyDay(options.now) ? '<p class="notice">Today is still in progress. Previous-period comparisons are withheld until the day closes.</p>' : state.report ? `<p class="caption period-comparison">Compared with ${e(dateLabel(state.report.previous.from))} – ${e(dateLabel(state.report.previous.to))}, where history supports it.</p>` : ''}
      ${state.report ? `<p class="caption period-comparison">Updated ${e(timestamp(state.report.generatedAt))} · Latest usage received ${e(timestamp(state.report.lastReceivedAt))}</p>` : ''}
      ${state.filter.platform || state.filter.appVersion ? '<p class="notice">This release slice includes observed clients only. Server ranking milestones and historical ranking counts have no release context and will be unavailable.</p>' : ''}
      ${state.exportError ? `<p class="form-error" role="alert">${e(state.exportError)}</p>` : ''}
      ${state.phase === 'loading' ? '<section class="panel loading" aria-busy="true"><h2>Loading the report</h2><p role="status">Checking access and gathering aggregate metrics…</p><div class="skeleton-grid" aria-hidden="true"><i></i><i></i><i></i></div></section>' : state.phase === 'error' ? `<section class="panel empty-state"><h2>Report unavailable</h2><p role="alert">${e(state.error)}</p><button class="button primary" data-action="retry">Try again</button></section>` : state.report ? sectionContent(state.report, options.section) : ''}
      <footer class="page-foot">Small samples are directional. Late observations may revise the last seven days.</footer>` : authContent(state)}
    </main></div></div>`;
}
