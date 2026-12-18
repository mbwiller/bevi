import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';
import { loadCatalog } from './catalog.ts';
import { format } from './format.ts';
import { GROUP } from './people.ts';
import { DEFAULT_SEED, DEFAULT_VIEWERS, MAX_USERS, MAX_VIEWERS, run, validate } from './run.ts';

const help = [
  'npm run eval:personas -w packages/ranking -- [options]',
  '  --users N       Synthetic histories (' + GROUP + ' to ' + MAX_USERS + ', default ' + GROUP + ')',
  '  --viewers N     Full catalog evaluations (' + GROUP + ' to min(users, ' + MAX_VIEWERS +
    '), default min(users, ' + DEFAULT_VIEWERS + '))',
  '  --seed NAME     Repeatable scenario key (default ' + DEFAULT_SEED + ')',
  '  --json          Stable aggregate JSON on stdout. Use npm run --silent for piping.',
  '  --resources     Report runtime and memory to stderr',
  '  --help          Print these options',
  'No accounts or files are created. No external services are called.',
].join('\n');

function count(raw: string | undefined, fallback: number) {
  if (raw === undefined) return fallback;
  if (!/^[1-9][0-9]{0,5}$/.test(raw)) throw new Error('Use positive decimal counts without separators');
  return Number(raw);
}

async function main() {
  const { values, tokens } = parseArgs({ strict: true, allowPositionals: false, tokens: true, options: {
    users: { type: 'string' }, viewers: { type: 'string' }, seed: { type: 'string' },
    resources: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  const flags = tokens.filter(t => t.kind === 'option').map(t => t.name);
  if (new Set(flags).size !== flags.length) throw new Error('Specify each option once');
  if (values.help) return console.log(help);
  const users = count(values.users, GROUP);
  const viewers = count(values.viewers, Math.min(users, DEFAULT_VIEWERS));
  const opts = { users, viewers, seed: values.seed ?? DEFAULT_SEED };
  validate(opts);
  const start = performance.now();
  const cpu = process.cpuUsage();
  const usage = (people: number) => {
    const { user, system } = process.cpuUsage(cpu);
    const rss = process.resourceUsage().maxRSS / 1024;
    console.error(people + ' histories · ' + ((performance.now() - start) / 1000).toFixed(2) +
      ' s elapsed · ' + ((user + system) / 1e6).toFixed(2) + ' s CPU · ' + rss.toFixed(1) + ' MiB peak RSS');
  };
  const result = run(await loadCatalog(), opts, n => {
    // The first complete cohort at or past each requested scale milestone.
    const milestone = Math.floor(n / 10_000) !== Math.floor((n - GROUP) / 10_000);
    if (values.resources && n !== users && milestone) usage(n);
  });
  console.log(values.json ? JSON.stringify(result) : format(result));
  if (values.resources) usage(users);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
