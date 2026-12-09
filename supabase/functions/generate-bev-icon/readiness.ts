// Private operations payload, not an app contract. Never carries secret values.
export const PIPELINE_CHECKS = [
  'functionUrlMatches', 'webhookTokenMatches', 'drainScheduled',
  'networkExtension', 'styleBucket', 'outputBucket',
] as const;
export const QUEUE_COUNTS = ['pending', 'processing', 'completed', 'terminal', 'expired', 'eligible', 'backfillEligible'] as const;
export interface PipelineHealth {
  version: 1;
  ready: boolean;
  checks: Record<(typeof PIPELINE_CHECKS)[number], boolean>;
  queue: Record<(typeof QUEUE_COUNTS)[number], number> & { oldestPendingAt: string | null };
}
export function parsePipelineHealth(value: unknown): PipelineHealth {
  const data = value as Partial<PipelineHealth> | null;
  if (!data || data.version !== 1 || typeof data.ready !== 'boolean' ||
    !data.checks || PIPELINE_CHECKS.some((key) => typeof data.checks?.[key] !== 'boolean') ||
    !data.queue || QUEUE_COUNTS.some((key) => !Number.isSafeInteger(data.queue?.[key]) || (data.queue?.[key] ?? -1) < 0) ||
    !(data.queue.oldestPendingAt === null || (typeof data.queue.oldestPendingAt === 'string' && Number.isFinite(Date.parse(data.queue.oldestPendingAt)))) ||
    data.ready !== PIPELINE_CHECKS.every((key) => data.checks?.[key] === true)) {
    throw new Error('Invalid icon pipeline health response');
  }
  // Project through the allowlist: neither extra DB fields nor server error
  // bodies may accidentally become CLI output or a preflight response.
  return {
    version: 1, ready: data.ready,
    checks: Object.fromEntries(PIPELINE_CHECKS.map((key) => [key, data.checks![key]])) as PipelineHealth['checks'],
    queue: { ...Object.fromEntries(QUEUE_COUNTS.map((key) => [key, data.queue![key]])), oldestPendingAt: data.queue.oldestPendingAt } as PipelineHealth['queue'],
  };
}
