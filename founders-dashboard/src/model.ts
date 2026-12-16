import { ANALYTICS_TIMEZONE, type AnalyticsDefinition, type AnalyticsFilter, type AnalyticsRow, type AnalyticsSection } from '@bevi/shared';

export const SECTIONS: { id: AnalyticsSection; label: string; description: string }[] = [
  { id: 'overview', label: 'Overview', description: 'Who is finding Bevi, and who is using it?' },
  { id: 'activation', label: 'Activation', description: 'Follow the path from a new account to the first useful experience.' },
  { id: 'retention', label: 'Retention', description: 'See which signup cohorts return on day 1, 7 and 30.' },
  { id: 'discovery', label: 'Discovery', description: 'Understand how people find a Bev and what happens next.' },
  { id: 'recommendations', label: 'Recommendations', description: 'Connect actual views to saves, rankings and reactions.' },
  { id: 'features', label: 'Feature use', description: 'See the actions people take, including unfinished flows.' },
  { id: 'reliability', label: 'Reliability', description: 'Find failed actions, slow requests and measurement gaps.' },
];

const DAY_MS = 86_400_000;
const count = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function number(value: number): string { return count.format(value); }
export function nyDay(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: ANALYTICS_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (name: string) => parts.find(p => p.type === name)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function validDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
/** Calendar arithmetic in UTC avoids shifting a New York date at a DST boundary. */
export function shiftDay(day: string, amount: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + amount * DAY_MS).toISOString().slice(0, 10);
}
export function preset(days: number, now = new Date(), today = false): Pick<AnalyticsFilter, 'from' | 'to'> {
  const to = shiftDay(nyDay(now), today ? 0 : -1);
  return { from: shiftDay(to, 1 - days), to };
}
export function filterProblem(filter: AnalyticsFilter, now = new Date()): string | null {
  if (!validDay(filter.from) || !validDay(filter.to)) return 'Choose valid start and end dates.';
  const span = (Date.parse(filter.to) - Date.parse(filter.from)) / DAY_MS + 1;
  if (span < 1) return 'The end date must be on or after the start date.';
  if (span > 90) return 'Choose a range of 90 days or fewer.';
  if (filter.to > nyDay(now)) return 'The end date cannot be in the future in New York.';
  if (filter.from < shiftDay(nyDay(now), -210)) return 'Choose a start date within the last 210 days.';
  if (filter.platform && !['ios', 'web'].includes(filter.platform)) return 'Choose a supported platform.';
  if (filter.cohort && !['all', 'new', 'existing'].includes(filter.cohort)) return 'Choose a supported account cohort.';
  if (filter.appVersion && !/^(unknown|\d{1,4}\.\d{1,4}\.\d{1,4}([-+][0-9A-Za-z.]{1,24})?)$/.test(filter.appVersion)) return 'Choose a supported app version.';
  return null;
}
export function dateLabel(day: string): string {
  if (!validDay(day)) return 'Unknown date';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${day}T12:00:00Z`));
}
export function timestamp(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Not yet observed';
  return new Intl.DateTimeFormat('en-US', { timeZone: ANALYTICS_TIMEZONE, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(value));
}
export function hasValue(row: AnalyticsRow): boolean {
  return ['available', 'partial'].includes(row.status) && row.value !== null && Number.isFinite(row.value);
}
function unitValue(value: number | null, denominator: number | null, unit: AnalyticsDefinition['unit']): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  if (unit === 'percent' || unit === 'ratio') return denominator !== null && Number.isFinite(denominator) && denominator > 0 ? value / denominator * (unit === 'percent' ? 100 : 1) : null;
  return value;
}
function formatted(value: number | null, unit: AnalyticsDefinition['unit']): string {
  if (value === null) return '—';
  if (unit === 'percent') return `${decimal.format(value)}%`;
  if (unit === 'ratio') return decimal.format(value);
  if (unit === 'milliseconds') return `${number(value)} ms`;
  if (unit === 'seconds') {
    if (value >= 86_400) return `${decimal.format(value / 86_400)} days`;
    if (value >= 3_600) return `${decimal.format(value / 3_600)} hr`;
    if (value >= 60) return `${decimal.format(value / 60)} min`;
    return `${decimal.format(value)} sec`;
  }
  return number(value);
}
export function metricValue(row: AnalyticsRow, definition: AnalyticsDefinition): string {
  return formatted(hasValue(row) ? unitValue(row.value, row.denominator, definition.unit) : null, definition.unit);
}
export function comparison(row: AnalyticsRow, definition: AnalyticsDefinition): { change: string; previous: string } {
  const current = hasValue(row) ? unitValue(row.value, row.denominator, definition.unit) : null;
  const previous = unitValue(row.previous, row.previousDenominator, definition.unit);
  if (current === null || previous === null) return { change: 'No comparison', previous: 'Previous period unavailable' };
  const delta = current - previous;
  const sign = delta > 0 ? '+' : '';
  let change = 'No change';
  if (delta !== 0) {
    if (definition.unit === 'percent') change = `${sign}${decimal.format(delta)} pp`;
    else if (definition.unit === 'ratio') change = `${sign}${decimal.format(delta)} per user`;
    else if (previous === 0) change = `${sign}${formatted(delta, definition.unit)} from 0`;
    else change = `${sign}${decimal.format(delta / Math.abs(previous) * 100)}%`;
  }
  return { change, previous: `Previous: ${formatted(previous, definition.unit)}` };
}
export const AVAILABILITY = { available: 'Measured', partial: 'Partial coverage', unavailable: 'Unavailable', not_instrumented: 'Not instrumented' } as const;
export function sample(row: AnalyticsRow, definition: AnalyticsDefinition): string {
  const pieces: string[] = [];
  if (hasValue(row) && ['percent', 'ratio'].includes(definition.unit) && row.denominator !== null && row.denominator > 0) pieces.push(`${number(row.value!)} / ${number(row.denominator)}`);
  else if (row.denominator !== null) pieces.push(`${number(row.denominator)} eligible observations`);
  if (row.users !== null) pieces.push(`${number(row.users)} ${row.users === 1 ? 'person' : 'people'}`);
  return pieces.length ? pieces.join(' · ') : 'Sample not available';
}
export function smallSample(row: AnalyticsRow): boolean {
  const n = row.users ?? row.denominator;
  return n !== null && n > 0 && n < 20;
}
/** All report strings are untrusted, including aggregate group labels. */
export function escape(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
export function groupLabel(group: string): string {
  if (group === 'all') return 'All';
  if (validDay(group)) return dateLabel(group);
  return group.replace(/_/g, ' ').replace(/:/g, ' · ').replace(/^./, c => c.toUpperCase());
}
