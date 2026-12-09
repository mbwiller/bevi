import { parsePipelineHealth } from './readiness.ts';

function fixture() {
  return {
    version: 1, ready: true,
    checks: { functionUrlMatches: true, webhookTokenMatches: true, drainScheduled: true, networkExtension: true, styleBucket: true, outputBucket: true },
    queue: { pending: 1, processing: 0, completed: 2, terminal: 0, expired: 0, eligible: 1, backfillEligible: 5, oldestPendingAt: '2026-12-09T00:00:00Z' },
  };
}
Deno.test('readiness: output is allowlisted and never carries unexpected server fields', () => {
  const input = { ...fixture(), token: 'do-not-output', checks: { ...fixture().checks, token: 'do-not-output' } };
  if (JSON.stringify(parsePipelineHealth(input)).includes('do-not-output')) throw new Error('Unexpected field leaked');
});
Deno.test('readiness: malformed counts or contradictory readiness cannot pass', () => {
  const invalid = [
    { ...fixture(), ready: false },
    { ...fixture(), checks: { ...fixture().checks, webhookTokenMatches: false } },
    { ...fixture(), queue: { ...fixture().queue, pending: -1 } },
    { ...fixture(), queue: { ...fixture().queue, backfillEligible: 0.5 } },
    { ...fixture(), queue: { ...fixture().queue, oldestPendingAt: 'invalid' } },
  ];
  for (const value of invalid) {
    let rejected = false;
    try { parsePipelineHealth(value); } catch { rejected = true; }
    if (!rejected) throw new Error('Malformed diagnostics passed');
  }
});
