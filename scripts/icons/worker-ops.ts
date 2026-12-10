/** Readiness, idempotent wiring and capped backfill; no automatic deployments. */
import { parseOptions, runOperation, settingsFromEnv } from './worker-ops-core.ts';

try {
  const options = parseOptions(process.argv.slice(2));
  const settings = settingsFromEnv(process.env, options.projectRef);
  console.log(JSON.stringify(await runOperation(options, settings), null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Icon operations failed');
  process.exitCode = 1;
}
