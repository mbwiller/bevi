import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { contentPolicy, publicConfig } from './config.mjs';

const workspace = fileURLToPath(new URL('../', import.meta.url));
const repo = path.resolve(workspace, '..');
const preview = process.argv.includes('--preview');
const config = preview ? null : publicConfig(process.env);
const out = path.join(workspace, preview ? '.test-output' : 'dist');
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'assets'), { recursive: true });

// The existing design-system tokens are the sole source of brand, type and spacing values.
const tokens = JSON.parse(await readFile(path.join(repo, 'design/system/project/tokens.json'), 'utf8'));
function variables(theme) {
  const declarations = tokens.color.tokens.map(t => `--${t.name}:${t.value[theme]}`);
  for (const group of ['spacing', 'radius', 'size']) for (const t of tokens[group].tokens) declarations.push(`--${t.name}:${t.value}`);
  declarations.push(`--font-sans:${tokens.type.families.sans}`);
  for (const group of tokens.type.groups) for (const style of group.styles) {
    declarations.push(`--${style.name}-size:${style.fontSize}`, `--${style.name}-line:${style.lineHeight}`, `--${style.name}-weight:${style.fontWeight}`);
  }
  return declarations.join(';');
}
const css = `:root{${variables('light')}}html[data-theme="dark"]{${variables('dark')}}\n${await readFile(path.join(workspace, 'src/styles.css'), 'utf8')}`;
const compiledCss = (await transform(css, { loader: 'css', minify: true, target: 'es2022' })).code;
const cssName = `styles-${createHash('sha256').update(compiledCss).digest('hex').slice(0, 12)}.css`;
await writeFile(path.join(out, 'assets', cssName), compiledCss);

const result = await build({
  absWorkingDir: repo,
  entryPoints: [path.join(workspace, preview ? 'test/preview.ts' : 'src/main.ts')],
  bundle: true, format: 'esm', platform: 'browser', target: ['es2022'], minify: true,
  entryNames: 'app-[hash]', outdir: path.join(out, 'assets'), metafile: true, legalComments: 'none',
  define: { __PUBLIC_CONFIG__: JSON.stringify(config), 'process.env.NODE_ENV': '"production"' },
});
if (!preview && Object.keys(result.metafile.inputs).some(input => /founders-dashboard\/test\/|app\/src\/testing\//.test(input))) {
  throw new Error('Test fixtures must never reach the production dashboard.');
}
const entry = Object.entries(result.metafile.outputs).find(([, info]) => info.entryPoint && info.bytes > 0);
if (!entry) throw new Error('Dashboard entry was not built.');
const scriptName = path.basename(entry[0]);
const policy = contentPolicy(config?.url);
const html = (await readFile(path.join(workspace, 'index.html'), 'utf8'))
  .replace('__CSP__', policy).replace('__CSS__', `/assets/${cssName}`).replace('__SCRIPT__', `/assets/${scriptName}`);
await writeFile(path.join(out, 'index.html'), html);
for (const name of ['wordmark.svg', 'wordmark-dark.svg']) await cp(path.join(repo, 'design/brand', name), path.join(out, 'assets', name));
const headers = { 'Content-Security-Policy': `${policy}; frame-ancestors 'none'`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
await writeFile(path.join(out, '_headers'), `/*\n${Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`);
await writeFile(path.join(out, '.headers.json'), JSON.stringify(headers));
await writeFile(path.join(out, '.build-meta.json'), JSON.stringify(result.metafile));
console.log(`${preview ? 'Synthetic preview' : 'Production dashboard'} built in ${path.relative(repo, out)} (${entry[1].bytes} JS bytes).`);
