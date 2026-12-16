import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const preview = process.argv.includes('--preview');
const root = fileURLToPath(new URL(preview ? '../.test-output/' : '../dist/', import.meta.url));
const port = Number(process.env.DASHBOARD_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('DASHBOARD_PORT must be 1024–65535.');
const headers = JSON.parse(await readFile(path.join(root, '.headers.json'), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const file = path.resolve(root, `.${decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)}`);
    const type = types[path.extname(file)];
    if (!file.startsWith(root) || !type || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404, headers); res.end(); return; }
    const contents = await readFile(file);
    res.writeHead(200, { ...headers, 'Content-Type': type });
    res.end(req.method === 'HEAD' ? undefined : contents);
  } catch { res.writeHead(404, headers); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`${preview ? 'Synthetic preview' : 'Dashboard'} at http://127.0.0.1:${port}`));
