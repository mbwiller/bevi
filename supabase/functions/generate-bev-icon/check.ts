// Signed non-generating deployment preflight CLI.
import { checkWorker } from './check-core.ts';
export { checkWorker };

if (import.meta.main) {
  try {
    if (Deno.args.length !== 2 || Deno.args[0] !== '--url') {
      throw new Error('Usage: check.ts --url <worker-url>');
    }
    const result = await checkWorker(Deno.args[1], Deno.env.get('ICON_WEBHOOK_SECRET') ?? '');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Worker preflight failed');
    Deno.exitCode = 1;
  }
}
