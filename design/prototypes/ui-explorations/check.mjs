import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Real-browser smoke checks, using Chrome's protocol and Node built-ins only.
// Run `node build.mjs` first. Set BEVI_PROTOTYPE_CHROME to override Chrome's path.
const root = path.dirname(fileURLToPath(import.meta.url));
const chromePath = process.env.BEVI_PROTOTYPE_CHROME || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const screenshots = process.argv.includes('--screenshots');
const profile = await mkdtemp(path.join(tmpdir(), 'bevi-ui-review-'));
const chrome = spawn(chromePath, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-background-networking', '--disable-component-update',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeError = '', ws, sequence = 0, checks = 0, context = 'startup';
chrome.stderr.on('data', data => { chromeError += data.toString(); });
chrome.on('error', error => { chromeError += error.message; });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const pending = new Map(), errors = [], requests = [];
function command(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method} during ${context}; ${String(params.expression || '').slice(0, 120)}`)); }, 20000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function settled() {
  // Detached images may leave decode() promises pending when a route replaces
  // the document subtree. Poll the current images, rather than stale nodes.
  for (let i = 0; i < 40; i++) {
    const ready = await evaluate(`document.fonts.status === 'loaded' && [...document.images].every(i => i.complete && i.naturalWidth > 0)`);
    if (ready && i > 0) return;
    await pause(50);
  }
  throw new Error(`Images or fonts did not load during ${context}`);
}
async function route(hash) {
  context = hash;
  await evaluate(`location.hash = ${JSON.stringify(hash)}`);
  await pause(120);
  await settled();
}
async function click(selector) {
  context = `click ${selector}`;
  const rect = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) throw Error('Missing control: ' + ${JSON.stringify(selector)}); e.scrollIntoView({block:'center',inline:'nearest'}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...rect });
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...rect });
  await settled();
}
async function check(expression, message) {
  assert.equal(await evaluate(expression), true, message); checks++;
}
async function screenShot(file, selector) {
  await settled();
  await evaluate(`document.getElementById('toast')?.style.setProperty('visibility','hidden')`);
  await pause(220);
  const rect = selector ? await evaluate(`(() => { const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}; })()`) : null;
  const result = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, ...(rect ? { clip: rect } : {}) });
  await writeFile(path.join(root, 'previews', file), Buffer.from(result.data, 'base64'));
  await evaluate(`document.getElementById('toast')?.style.removeProperty('visibility')`);
}
async function makeOverview(directions) {
  await route('#gallery');
  const descriptions = await evaluate(`[...document.querySelectorAll('.direction-card')].map(c => ({name:c.querySelector('h3').textContent,tagline:c.querySelector('.card-copy p').textContent,color:c.querySelector('.preview-stage').style.getPropertyValue('--stage')}))`);
  const font = (await readFile(path.join(root, 'assets/inter-latin.woff2'))).toString('base64');
  const cards = [];
  for (const [index, id] of directions.entries()) {
    const file = `${String(index + 1).padStart(2, '0')}-${id}.png`;
    const data = (await readFile(path.join(root, 'previews', file))).toString('base64');
    const d = descriptions[index];
    cards.push(`<article><div class="picture" style="background:${d.color}"><img src="data:image/png;base64,${data}"></div><h2><span>${String(index + 1).padStart(2, '0')}</span>${d.name}</h2><p>${d.tagline}</p></article>`);
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:400 800}*{box-sizing:border-box}body{margin:0;background:#f5f4f0;color:#283126;font-family:Inter,sans-serif;padding:48px;width:1800px}header{display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid #ccd5c4;padding-bottom:26px;margin-bottom:30px}header h1{font-size:42px;font-weight:500;letter-spacing:-1.9px;margin:0}header p{font-size:12px;color:#65755a;line-height:1.8;margin:0}header small{font-size:10px;letter-spacing:2px;display:block;margin-bottom:13px}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:30px 22px}.picture{padding:17px;border-radius:10px;display:flex;justify-content:center}.picture img{width:269px;height:583px;object-fit:contain}h2{font-weight:500;font-size:22px;letter-spacing:-.6px;margin:15px 0 7px;display:flex;align-items:center;gap:12px}h2 span{font-size:11px;letter-spacing:0;color:#7a836f}article p{font-size:10px;color:#626f59;margin:0}footer{font-size:10px;color:#65755a;border-top:1px solid #ccd5c4;margin-top:32px;padding-top:20px;display:flex;justify-content:space-between}</style></head><body><header><div><small>BEVI / UI EXPLORATIONS</small><h1>Ten directions. One good taste.</h1></div><p>10 visual directions · 5 core screens each · Clickable ranking flows<br>Same fictional people and sample content, different ways to feel like Bevi.</p></header><div class="grid">${cards.join('')}</div><footer><span>Open the interactive gallery from the branch README to explore and compare.</span><span>prototype/bevi-ui-explorations · Design studies / 01</span></footer></body></html>`;
  const file = path.join(profile, 'overview.html'); await writeFile(file, html);
  await command('Emulation.setDeviceMetricsOverride', { width: 1800, height: 1700, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: pathToFileURL(file).href }); await pause(100); await settled();
  await screenShot('overview.png', 'body');
}
try {
  let port;
  for (let tries = 0; tries < 60; tries++) {
    try { port = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break; } catch { await pause(150); }
  }
  if (!port) throw new Error(`Could not start Chrome. ${chromeError.slice(-1500)}`);
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const request = pending.get(message.id); pending.delete(message.id);
      if (message.error) request?.reject(new Error(JSON.stringify(message.error))); else request?.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    else if (message.method === 'Inspector.targetCrashed' || message.method === 'Inspector.detached') console.error(message.method, message.params);
    else if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
  });
  await command('Page.enable'); await command('Runtime.enable'); await command('Network.enable'); await command('Performance.enable');
  await command('Emulation.setFocusEmulationEnabled', { enabled: true });
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
  await pause(200); await settled();
  await check('document.querySelectorAll(".direction-card").length === 10', 'Gallery must show ten directions.');
  await check('[...document.images].every(i => i.complete && i.naturalWidth > 0)', 'Every embedded image should load.');
  if (screenshots) { await mkdir(path.join(root, 'previews'), { recursive: true }); await screenShot('gallery.png'); }

  const directions = ['quiet', 'field', 'journal', 'index', 'studio', 'afterhours', 'pebble', 'cobalt', 'social', 'focus'];
  const screens = ['feed', 'lists', 'discover', 'map', 'profile'];
  for (const [index, id] of directions.entries()) {
    for (const screen of screens) {
      await route(`#${id}/${screen}`);
      await check(`document.querySelector('.live-device')?.dataset.direction === '${id}' && document.querySelector('.app-content').getAttribute('aria-label').endsWith('${screen} screen')`, `${id}/${screen} must render.`);
      await check('document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".app-content")].every(e => e.scrollWidth <= e.clientWidth + 1)', `${id}/${screen} must fit horizontally.`);
      if (screen === 'lists' || screen === 'discover') await check('[...document.querySelectorAll(".category-chips button")].every(e => e.scrollWidth <= e.clientWidth + 1)', `${id}/${screen}: category labels must not overlap.`);
      if (screenshots && screen === 'feed') await screenShot(`${String(index + 1).padStart(2, '0')}-${id}.png`, '.live-device');
      if (screenshots && id === 'quiet' && screen !== 'feed') await screenShot(`quiet-${screen}.png`, '.live-device');
    }
    await route(`#${id}/feed`);
    await click('.live-device [data-action="like"]');
    await check('document.querySelector(".live-device [data-action=like]").getAttribute("aria-pressed") === "true"', `${id}: like must toggle.`);
    await click('.live-device [data-action="save"][data-bev="oat"]');
    await route(`#${id}/lists`); await click('.live-device [data-action="list-tab"][data-tab="saved"]');
    await check('!!document.querySelector(".ranked-list [data-bev=oat]")', `${id}: saving must update Want to Try.`);
    await route(`#${id}/feed`); await click('.nav-rank');
    await click('[data-action="rank-select"][data-bev="oat"]');
    if (screenshots && id === 'quiet') await screenShot('ranking-gut-check.png', '.live-device');
    await click('[data-action="rank-bucket"][data-bucket="loved"]');
    if (screenshots && id === 'quiet') await screenShot('ranking-comparison.png', '.live-device');
    await click('[data-action="rank-compare"][data-choice="oat"]');
    if (id === 'quiet') {
      const doc = await command('DOM.getDocument');
      const input = await command('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-input="photo"]' });
      await command('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [path.join(root, 'assets/iced-coffee.jpg')] });
      await settled();
      await check('!!document.querySelector(".photo-picker > img")', 'A local image file must populate the post photo.');
    }
    await click('[data-action="sample-photo"][data-photo="matchaPhoto"]');
    if (id === 'quiet') await click('[data-action="sample-photo"][data-photo="coffeePhoto"]');
    await evaluate(`(() => { const e=document.querySelector('[data-input=caption]'); e.value='A new little favorite.'; e.dispatchEvent(new Event('input',{bubbles:true})); })()`);
    if (screenshots && id === 'quiet') await screenShot('ranking-photo.png', '.live-device');
    await click('[data-action="rank-submit"]');
    await check('document.querySelector("[role=dialog]").textContent.includes("Consider it Bev’d")', `${id}: ranking must reach success.`);
    await click('[data-action="rank-done"]');
    await check('document.querySelector(".app-content").textContent.includes("A new little favorite.")', `${id}: ranking must create a post.`);
    await check('!!document.querySelector(".live-device .personal-photo[alt^=Alex]")', `${id}: post must use the selected photo.`);
    await route(`#${id}/profile`);
    await check('document.querySelector(".profile-stats strong").textContent === "48"', `${id}: re-ranking an existing Bev must not increase the unique Bev count.`);
    await click('[data-action="reset"]');
    console.log(`PASS ${id}: five screens, like/save, ranking with photo.`);
  }
  await route('#quiet/discover');
  await click('[data-input="search"]');
  await command('Input.insertText', { text: 'matcha' }); await settled();
  await check('document.querySelectorAll(".discovery-card").length === 1 && document.querySelector(".discovery-card").textContent.includes("Iced matcha")', 'Search must filter by name.');
  await click('[data-action="clear-search"]'); await click('[data-action="category"][data-category="Coffee"]');
  await check('document.querySelectorAll(".discovery-card").length === 2', 'Category filter must narrow results.');
  await route('#quiet/map'); await click('[data-action="venue"][data-venue="greenhouse"]');
  await check('document.querySelector(".venue-card").textContent.includes("Greenhouse")', 'Map selection must update the location card.');
  await route('#quiet/feed'); await click('[data-action="comments"]');
  await evaluate(`(() => {const e=document.querySelector('[name=comment]');e.value='<img src=x onerror=alert(1)> Looks good.';})()`);
  await click('[data-form="comment"] button[type="submit"]');
  await check('document.querySelector(".comment-list").textContent.includes("<img src=x") && document.querySelectorAll(".comment-list img").length === 0', 'Comments must be rendered as text.');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' }); await settled();
  await check('!document.querySelector("[role=dialog]") && document.activeElement.dataset.action === "comments"', 'Escape must dismiss a sheet and return focus.');
  await route('#compare/quiet,journal/lists');
  await check('document.querySelectorAll(".live-device").length === 2 && [...document.querySelectorAll(".app-content")].every(e => e.getAttribute("aria-label").endsWith("lists screen"))', 'Comparison deep link must show matching screens.');
  if (screenshots) { await route('#compare/quiet,journal/feed'); await screenShot('comparison.png'); }
  await route('#gallery'); await click('[data-action="gallery-filter"][data-filter="dark"]');
  await check('document.querySelectorAll(".direction-card").length === 1 && document.querySelector(".direction-card").dataset.card === "afterhours"', 'Gallery theme filter must work.');
  await click('[data-action="gallery-filter"][data-filter="all"]');
  await click('[data-action="shortlist"][data-id="field"]'); await click('[data-action="shortlist"][data-id="studio"]');
  await check('document.querySelectorAll(".compare-choice[aria-pressed=true]").length === 2', 'Two comparison directions must be selected.');
  await click('[data-action="compare-selected"]');
  await check('location.hash === "#compare/field,studio/feed"', 'Gallery comparison selection must open the chosen pair.');

  for (const width of [390, 320]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
    for (const id of directions) {
      for (const screen of screens) {
        await route(`#${id}/${screen}`);
        await check('document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".app-content")].every(e => e.scrollWidth <= e.clientWidth + 1)', `${width}px ${id}/${screen} must fit horizontally.`);
      }
    }
    console.log(`PASS ${width}px: all 50 screen layouts fit.`);
  }
  await route('#quiet/feed');
  if (screenshots) await screenShot('mobile.png');
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await click('.nav-rank');
  await check('getComputedStyle(document.querySelector(".app-sheet")).animationName === "none"', 'Reduced-motion preference must disable sheet animation.');
  assert.deepEqual(errors, [], `No browser exceptions expected: ${errors.join('\n')}`);
  assert.deepEqual(requests.filter(url => /^https?:/i.test(url)), [], 'The standalone artifact must make no network requests.');
  if (screenshots) await makeOverview(directions);
  console.log(`PASS ${checks} browser assertions; no runtime errors; no network requests.`);
} catch (error) {
  console.error('Browser check context:', context);
  console.error('Chrome diagnostics:', chromeError.split('\n').filter(line => /FATAL|ERROR|crash|memory|kill/i.test(line)).slice(0, 16).join('\n'));
  throw error;
} finally {
  ws?.close(); chrome.kill('SIGTERM');
  await pause(250);
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
}
