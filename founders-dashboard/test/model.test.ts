import { describe, expect, it } from 'vitest';
import { ANALYTICS_DEFINITIONS } from '@bevi/shared';
import { comparison, escape, filterProblem, metricValue, nyDay, preset, shiftDay } from '../src/model';
import { PREVIEW_NOW, reportFixture } from './fixtures';

describe('calendar windows', () => {
  it('uses New York boundaries across both DST transitions', () => {
    expect(nyDay(new Date('2026-03-08T04:59:00Z'))).toBe('2026-03-07');
    expect(nyDay(new Date('2026-03-08T05:00:00Z'))).toBe('2026-03-08');
    expect(nyDay(new Date('2026-11-01T03:59:00Z'))).toBe('2026-10-31');
    expect(nyDay(new Date('2026-11-01T04:00:00Z'))).toBe('2026-11-01');
    expect(shiftDay('2026-03-08', 1)).toBe('2026-03-09');
    expect(shiftDay('2026-11-01', 1)).toBe('2026-11-02');
    expect(preset(7, new Date('2026-03-09T04:30:00Z'))).toEqual({ from: '2026-03-02', to: '2026-03-08' });
  });
  it('rejects impossible, future, reversed, oversized and expired ranges', () => {
    expect(filterProblem({ from: '2026-02-30', to: '2026-03-01' }, PREVIEW_NOW)).toContain('valid');
    expect(filterProblem({ from: '2026-12-08', to: '2026-12-09' }, PREVIEW_NOW)).toContain('future');
    expect(filterProblem({ from: '2026-12-08', to: '2026-12-07' }, PREVIEW_NOW)).toContain('on or after');
    expect(filterProblem(preset(91, PREVIEW_NOW), PREVIEW_NOW)).toContain('90');
    expect(filterProblem({ from: '2026-01-01', to: '2026-01-05' }, PREVIEW_NOW)).toContain('210');
    expect(filterProblem(preset(90, PREVIEW_NOW), PREVIEW_NOW)).toBeNull();
    expect(preset(1, PREVIEW_NOW, true)).toEqual({ from: '2026-12-08', to: '2026-12-08' });
  });
});
describe('metric semantics', () => {
  const d = ANALYTICS_DEFINITIONS.find(d => d.id === 'activation_first')!;
  const r = reportFixture().rows.find(r => r.metric === d.id)!;
  it('divides numerator by the eligible sample, and never invents a zero rate', () => {
    expect(metricValue(r, d)).toBe('74%');
    expect(metricValue({ ...r, value: 0 }, d)).toBe('0%');
    expect(metricValue({ ...r, value: 0, denominator: 0 }, d)).toBe('—');
    expect(metricValue({ ...r, denominator: null }, d)).toBe('—');
    expect(metricValue({ ...r, value: null }, d)).toBe('—');
    expect(metricValue({ ...r, status: 'unavailable' }, d)).toBe('—');
    expect(metricValue({ ...r, value: NaN }, d)).toBe('—');
  });
  it('compares rates in percentage points and handles zero previous counts', () => {
    expect(comparison({ ...r, previous: 1, previousDenominator: 2 }, d).change).toBe('+24 pp');
    expect(comparison({ ...r, previousDenominator: 0 }, d).change).toBe('No comparison');
    const count = ANALYTICS_DEFINITIONS.find(d => d.id === 'sessions')!;
    expect(comparison({ ...r, value: 12, previous: 0 }, count).change).toBe('+12 from 0');
    expect(comparison({ ...r, previous: null }, d).previous).toContain('unavailable');
  });
  it('escapes both HTML text and attributes', () => {
    expect(escape('<img src=x onerror="alert(1)">\' &')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&#39; &amp;');
  });
});
