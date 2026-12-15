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
const ballot = 'https://bitibybit.com/s/swift-quorum-638ybv8vfpkfg7';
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
async function checkVoting() {
  // Replace only the ballot frame in the isolated test profile. Never submit
  // a test vote or load the live poll during an offline gallery run.
  const { identifier } = await command('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const frames = HTMLIFrameElement.prototype;
    const native = Object.getOwnPropertyDescriptor(frames, 'src');
    Object.defineProperty(frames, 'src', { ...native, set(url) {
      this.dataset.requested = url;
      this.srcdoc = '<!doctype html><title>Offline ballot fixture</title>';
    } });
  }` });
  const lock = 'bevi-design-vote:' + ballot;
  // The public HTMLPreview shell injects a raw GitHub base before our script.
  // A normal hash-only link would navigate away to the HTML source.
  const wrapped = path.join(profile, 'preview.html');
  const original = await readFile(path.join(root, 'index.html'), 'utf8');
  await writeFile(wrapped, original.replace('<head>', '<head><base href="https://raw.githubusercontent.com/mbwiller/bevi/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html">'));
  await command('Page.navigate', { url: pathToFileURL(wrapped).href });
  await pause(200); await settled();
  await check(`document.querySelector('.preview-link').href === location.href + '#cabinet/feed'`,
    'Thumbnails must stay in the preview when HTMLPreview adds a raw GitHub base.');
  await check(`[...document.querySelectorAll('.direction-card')].every(card =>
    card.querySelector('[data-action=vote]')?.dataset.id === card.dataset.card)`,
    'Every design must have its own vote action.');
  await check(`!document.querySelector('iframe') && document.querySelector('.gallery-poll').textContent.includes('No sign-in')`,
    'Browsing designs must not contact the poll or require a login.');
  await click('.site-actions [data-action=vote]');
  await check(`document.querySelector('.ballot:modal #ballot-title').textContent === 'Pick one favorite' &&
    document.activeElement.closest('dialog') !== null && !document.querySelector('dialog form') &&
    document.querySelector('dialog iframe').dataset.requested === '${ballot}'`,
    'The gallery should open the shared ballot without submitting a choice.');
  await check(`(() => { const frame = document.querySelector('dialog iframe');
    return !!frame.title && frame.referrerPolicy === 'no-referrer' &&
      frame.sandbox.contains('allow-same-origin') && !frame.sandbox.contains('allow-top-navigation');
  })()`, 'Allow the poll to remember votes without giving it control over the gallery.');
  await click('dialog summary');
  await check(`document.querySelector('details[open] a').href === '${ballot}' &&
    document.querySelector('details[open] a').relList.contains('noreferrer') &&
    document.querySelector('details[open]').textContent.includes('Only vote once')`,
    'If the frame cannot load, explain how to open the same poll and avoid double voting.');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await settled();
  await check(`!document.querySelector('dialog, iframe') && document.activeElement.matches('.site-actions [data-action=vote]')`,
    'Escape should remove the frame and restore focus to the vote button.');

  const cards = await evaluate(`[...document.querySelectorAll('[data-card]')].map(card => ({
    id: card.dataset.card, number: card.dataset.number, name: card.querySelector('h3').textContent,
  }))`);
  for (const { id, number, name } of cards) {
    await click(`[data-card=${id}] [data-action=vote]`);
    await check(`document.querySelector('#ballot-title').textContent === 'Vote for ${name}' &&
      document.querySelector('#ballot-hint strong').textContent === '${number} · ${name}' &&
      document.querySelector('dialog iframe').dataset.requested === '${ballot}'`,
      `${id}: the voting instructions should identify the correct choice on one combined ballot.`);
    await click('[data-close]');
  }

  // Hold the same Web Lock as a second gallery tab that opened voting first.
  await evaluate(`new Promise(ready => navigator.locks.request('${lock}', () =>
    new Promise(release => { window.releaseVoteLock = release; ready(true); })))`);
  await click('.gallery-poll [data-action=vote]');
  await check(`!document.querySelector('iframe') && document.querySelector('.ballot-bottom details').hidden &&
    document.querySelector('.ballot [role=status]').textContent.includes('other Bevi tab')`,
    'A still-open ballot in another tab must hold off a duplicate voting form.');
  await click('[data-close]');
  await click('[data-action=results]');
  await evaluate('window.releaseVoteLock()');
  await settled();
  await check(`document.querySelectorAll('iframe').length === 1 &&
    document.querySelector('dialog iframe').dataset.requested === '${ballot}#voteBtn' &&
    document.querySelector('#ballot-hint').textContent.includes('Peek at the results')`,
    'After the other tab closes, only the current dialog should load the poll.');
  await click('[data-close]');
  await check(`navigator.locks.query().then(locks => ![...locks.held, ...locks.pending].some(l => l.name === '${lock}'))`,
    'Closing voting must release held locks and cancel any pending request.');

  await evaluate("Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined })");
  await route('#results');
  await check(`document.querySelector('.ballot:modal iframe').dataset.requested === '${ballot}#voteBtn'`,
    'The direct results link should work in browsers without Web Locks.');
  await evaluate(`Object.defineProperty(navigator, 'locks', { configurable: true,
    value: { request: async () => { throw Error('Unavailable'); } } })`);
  await route('#vote');
  await check(`document.querySelector('.ballot:modal iframe').dataset.requested === '${ballot}' &&
    !document.querySelector('.ballot details').hidden`,
    'Denied Web Locks should still allow the provider to manage an anonymous ballot.');
  await evaluate('delete navigator.locks');
  await route('#gallery');
  await click('[data-card=orbit] .preview-link');
  await check(`location.hash === '#orbit/feed' && !document.querySelector('dialog[open]')`,
    'Opening a design must keep the viewer active.');
  await click('.site-actions [data-action=vote]');
  await check(`document.querySelector('#ballot-hint strong').textContent === '12 · Orbit'`,
    'A single design should identify the matching option.');
  await click('[data-close]');
  await command('Emulation.setDeviceMetricsOverride', { width: 601, height: 850, deviceScaleFactor: 1, mobile: false });
  await check(`document.documentElement.scrollWidth <= innerWidth && document.querySelector('.site-actions [data-action=vote]').getBoundingClientRect().right <= innerWidth`,
    'The toolbar and single design vote action must fit on a small tablet.');
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await route('#compare/quiet,dispatch/feed');
  await click('.compare-column [data-action=vote][data-id=dispatch]');
  await check(`document.querySelector('#ballot-hint strong').textContent === '18 · Dispatch'`, 'Vote on the right of a comparison.');
  await click('[data-close]');
  await click('.compare-column [data-action=vote][data-id=quiet]');
  await check(`document.querySelector('#ballot-hint strong').textContent === '01 · Quiet'`, 'Vote on the left of a comparison.');
  await click('[data-close]');
  await command('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
  await pause(200); await settled();
  console.log('PASS anonymous voting, all 20 choices, concurrent tabs, results links, fallback and keyboard navigation.');
  return identifier;
}
async function checkLiveBallot(stub) {
  // Read-only. All submissions, including repeat-vote tests, belong on a
  // disposable poll. This check can run even after real voting has begun.
  const response = await fetch(ballot, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-frame-options'), null);
  const html = await response.text();
  assert.match(html, /Choose one · secret ballot/);
  assert.doesNotMatch(html, /id="(voterName|suggestion)"/);
  assert.equal(html.match(/type="radio" name="choice"/g)?.length, 20);
  assert.match(html, /id="peekBtn"/);
  assert.match(html, /id="changeBtn"/);
  await command('Page.removeScriptToEvaluateOnNewDocument', { identifier: stub });
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
  await pause(200); await settled();
  const choices = await evaluate(`[...document.querySelectorAll('[data-card]')].map(card =>
    card.dataset.number + ' · ' + card.querySelector('h3').textContent).sort()`);
  assert.deepEqual([...html.matchAll(/<span class="poll-opt-text">([^<]+)<\/span>/g)].map(m => m[1]), choices);
  await click('[data-card=quiet] [data-action=vote]');
  for (let i = 0; i < 80 && await evaluate("!!document.querySelector('.ballot-panel [role=status]')"); i++) await pause(200);
  await check(`document.querySelector('.ballot iframe')?.src === '${ballot}' &&
    !document.querySelector('.ballot-panel [role=status]')`, 'The guest poll should finish loading.');
  if (screenshots) await screenShot('voting.png', '.ballot');
  await click('[data-close]');
  assert.deepEqual(errors, []);
  console.log('PASS shared single-choice ballot matches all 20 designs. No votes submitted.');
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
async function makeOverview(directions, output = 'overview.png', collection = '01') {
  await command('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
  await pause(100); await settled();
  await route('#gallery');
  const descriptions = await evaluate(`Object.fromEntries([...document.querySelectorAll('.direction-card')].map(c => [c.dataset.card, {number:c.dataset.number,name:c.querySelector('h3').textContent,tagline:c.querySelector('.card-copy p').textContent,color:c.querySelector('.preview-stage').style.getPropertyValue('--stage')}]))`);
  const font = (await readFile(path.join(root, 'assets/inter-latin.woff2'))).toString('base64');
  const cards = [];
  for (const id of directions) {
    const d = descriptions[id];
    const file = `${d.number}-${id}.png`;
    const data = (await readFile(path.join(root, 'previews', file))).toString('base64');
    cards.push(`<article><div class="picture" style="background:${d.color}"><img src="data:image/png;base64,${data}"></div><h2><span>${d.number}</span>${d.name}</h2><p>${d.tagline}</p></article>`);
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:400 800}*{box-sizing:border-box}body{margin:0;background:#f5f4f0;color:#283126;font-family:Inter,sans-serif;padding:48px;width:1800px}header{display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid #ccd5c4;padding-bottom:26px;margin-bottom:30px}header h1{font-size:42px;font-weight:500;letter-spacing:-1.9px;margin:0}header p{font-size:12px;color:#65755a;line-height:1.8;margin:0}header small{font-size:10px;letter-spacing:2px;display:block;margin-bottom:13px}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:30px 22px}.picture{padding:17px;border-radius:10px;display:flex;justify-content:center}.picture img{width:269px;height:583px;object-fit:contain}h2{font-weight:500;font-size:22px;letter-spacing:-.6px;margin:15px 0 7px;display:flex;align-items:center;gap:12px}h2 span{font-size:11px;letter-spacing:0;color:#7a836f}article p{font-size:10px;color:#626f59;margin:0}footer{font-size:10px;color:#65755a;border-top:1px solid #ccd5c4;margin-top:32px;padding-top:20px;display:flex;justify-content:space-between}</style></head><body><header><div><small>BEVI / UI EXPLORATIONS</small><h1>Ten directions. One good taste.</h1></div><p>10 visual directions · 5 core screens each · Clickable ranking flows<br>Same fictional people and sample content, different ways to feel like Bevi.</p></header><div class="grid">${cards.join('')}</div><footer><span>Open the interactive gallery from the branch README to explore and compare.</span><span>prototype/bevi-ui-explorations · Design studies / 01</span></footer></body></html>`;
  const file = path.join(profile, 'overview.html');
  const edition = collection === '02' ? html.replace('Ten directions. One good taste.', 'Ten new ways into Bevi.').replace('10 visual directions', '10 interaction studies').replace('Design studies / 01', 'Design studies / 02') : html;
  await writeFile(file, edition.replace('object-fit:contain}', 'object-fit:contain;border-radius:27px}'));
  await command('Emulation.setDeviceMetricsOverride', { width: 1800, height: 1700, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: pathToFileURL(file).href }); await pause(100); await settled();
  await screenShot(output, 'body');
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
  await check('document.querySelectorAll(".direction-card").length === 20', 'Gallery must show twenty directions.');
  await check('document.querySelector(".direction-card").dataset.card === "cabinet"', 'The new collection must appear first.');
  await check('[...document.images].every(i => i.complete && i.naturalWidth > 0)', 'Every embedded image should load.');
  if (screenshots) { await mkdir(path.join(root, 'previews'), { recursive: true }); await screenShot('gallery.png'); }
  const ballotStub = await checkVoting();

  const originalDirections = ['quiet', 'field', 'journal', 'index', 'studio', 'afterhours', 'pebble', 'cobalt', 'social', 'focus'];
  const newDirections = ['cabinet', 'orbit', 'daybook', 'flight', 'palette', 'atlas', 'commons', 'dispatch', 'mosaic', 'meter'];
  const directions = [...originalDirections, ...newDirections];
  const screens = ['feed', 'lists', 'discover', 'map', 'profile'];
  for (const [index, id] of directions.entries()) {
    for (const screen of screens) {
      await route(`#${id}/${screen}`);
      await check(`document.querySelector('.live-device')?.dataset.direction === '${id}' && document.querySelector('.app-content').getAttribute('aria-label').endsWith('${screen} screen')`, `${id}/${screen} must render.`);
      await check('document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".app-content")].every(e => e.scrollWidth <= e.clientWidth + 1)', `${id}/${screen} must fit horizontally.`);
      if (screen === 'lists' || screen === 'discover') await check('[...document.querySelectorAll(".category-chips button")].every(e => e.scrollWidth <= e.clientWidth + 1)', `${id}/${screen}: category labels must not overlap.`);
      if (screenshots && screen === 'feed') await screenShot(`${String(index + 1).padStart(2, '0')}-${id}.png`, '.live-device');
      if (screenshots && id === 'quiet' && screen !== 'feed') await screenShot(`quiet-${screen}.png`, '.live-device');
      if (screenshots && id === 'cabinet' && screen !== 'feed') await screenShot(`cabinet-${screen}.png`, '.live-device');
    }
    await route(`#${id}/feed`);
    if (newDirections.includes(id)) {
      await check('!!document.querySelector(".study-nav") && !document.querySelector(".bottom-nav")', `${id}: new studies must have their own navigation.`);
      await click('.live-device [data-action="study-menu"]');
      await check('document.querySelectorAll(".study-menu-item[data-screen]").length === 5 && !!document.activeElement.closest("[role=dialog]")', `${id}: the menu must expose all five screens and receive focus.`);
      await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab' });
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' });
      await check('!!document.activeElement.closest("[role=dialog]") && document.querySelector(".app-content").inert', `${id}: focus must remain in the menu while the background is inert.`);
      await click('.study-menu-item[data-screen="discover"]');
      await check(`location.hash === '#${id}/discover' && !document.querySelector('[role=dialog]')`, `${id}: menu navigation must open the selected route.`);
      await route(`#${id}/feed`);
    }
    await click('.live-device [data-action="like"]');
    await check('document.querySelector(".live-device [data-action=like]").getAttribute("aria-pressed") === "true"', `${id}: like must toggle.`);
    const savedBev = await evaluate('document.querySelector(".live-device [data-action=save][aria-pressed=false]").dataset.bev');
    await click(`.live-device [data-action="save"][data-bev="${savedBev}"]`);
    await route(`#${id}/lists`); await click('.live-device [data-action="list-tab"][data-tab="saved"]');
    await check(`!!document.querySelector('.ranked-list [data-bev="${savedBev}"]')`, `${id}: saving must update Want to Try.`);
    await route(`#${id}/feed`); await click('.nav-rank');
    await click('[data-action="rank-select"][data-bev="oat"]');
    if (screenshots && id === 'quiet') await screenShot('ranking-gut-check.png', '.live-device');
    await click('[data-action="rank-bucket"][data-bucket="loved"]');
    if (screenshots && id === 'quiet') await screenShot('ranking-comparison.png', '.live-device');
    await click('[data-action="rank-compare"][data-choice="oat"]');
    if (id === 'quiet' || id === 'cabinet') {
      const doc = await command('DOM.getDocument');
      const input = await command('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-input="photo"]' });
      await command('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [path.join(root, 'assets/iced-coffee.jpg')] });
      await settled();
      await check('!!document.querySelector(".photo-picker > img")', `${id}: a local image file must populate the post photo.`);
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
  await route('#cabinet/feed');
  await click('[data-action="study-shelf"][data-shelf="coffee"]');
  await check('document.querySelector(".cabinet-shelves").textContent.includes("Coffee, in every mood") && !!document.querySelector(".shelf-drink[data-bev=coldBrew]")', 'Cabinet: choosing a shelf must change its drinks.');
  await click('[data-action="study-shelf"][data-shelf="saved"]');
  await check('document.querySelectorAll(".shelf-drink").length === 2 && !!document.querySelector(".shelf-drink[data-bev=poppi]")', 'Cabinet: the saved shelf must show the saved collection.');
  await route('#orbit/feed'); await click('[data-action="study-orbit"][data-bev="matcha"]');
  await check('document.querySelector(".orbit-inspector").textContent.includes("Iced matcha") && document.querySelector(".orbit-node[aria-pressed=true]").dataset.bev === "matcha"', 'Orbit: a node must update both selection and inspector.');
  if (screenshots) await screenShot('orbit-selected.png', '.live-device');
  await route('#daybook/feed'); await click('[data-action="study-day"][data-day="17"]');
  await check('document.querySelector(".daybook-date > strong").textContent === "17" && !!document.querySelector(".daybook-entries .empty-state")', 'Daybook: an empty day must show its own date and empty state.');
  await click('[data-action="study-day"][data-day="14"]');
  await check('document.querySelectorAll(".daybook-entry").length === 2 && document.querySelector(".daybook-entries").textContent.includes("Topo Chico")', 'Daybook: changing days must show different moments.');
  await route('#flight/feed'); await click('[data-action="study-flight-pick"][data-bev="matcha"]');
  await check('document.querySelector(".flight-verdict").textContent.includes("You picked Iced matcha") && document.querySelector(".flight-candidate[aria-pressed=true]").dataset.bev === "matcha"', 'Flight: choosing a drink must show the preference.');
  await click('[data-action="study-flight-next"]');
  await check('!!document.querySelector(".flight-candidate[data-bev=topo]") && !document.querySelector(".flight-candidate[aria-pressed=true]")', 'Flight: the next pairing must show new drinks and clear the last choice.');
  await click('[data-action="study-flight-next"]'); await click('[data-action="study-flight-next"]');
  await check('!!document.querySelector(".flight-candidate[data-bev=oat]")', 'Flight: all three pairings must form a repeatable loop.');
  await route('#palette/feed'); await click('[data-action="study-mood"][data-mood="bright"]');
  await check('document.querySelector(".mood-results").textContent.includes("Orange juice") && !!document.querySelector(".mood-pick[data-bev=poppi]")', 'Palette: bright must show its own selection.');
  await click('[data-action="study-mood"][data-mood="bold"]');
  await check('!!document.querySelector(".mood-pick[data-bev=coldBrew]") && !document.querySelector(".mood-pick[data-bev=orange]")', 'Palette: switching moods must replace the suggestions.');
  await route('#atlas/feed');
  for (const [id, name] of [['sunday', 'Sunday Coffee'], ['greenhouse', 'Greenhouse'], ['corner', 'Corner Store']]) {
    await click(`.atlas-pin[data-venue="${id}"]`);
    await check(`document.querySelector('.atlas-place-heading').textContent.includes('${name}') && document.querySelector('.atlas-pin[aria-pressed=true]').dataset.venue === '${id}'`, `Atlas: ${name} must update the map inspector.`);
  }
  await route('#commons/feed'); await click('[data-action="study-room"][data-room="tea"]');
  await check('document.querySelector(".room-message").textContent.includes("Theo") && document.querySelector(".room-drink").textContent.includes("Iced matcha")', 'Commons: the tea room must show its own conversation.');
  await click('.room-reply');
  await evaluate(`document.querySelector('[name=comment]').value = 'Tea sounds good.'`);
  await click('[data-form="comment"] button[type="submit"]');
  await check('document.querySelector(".comment-list").textContent.includes("Tea sounds good.")', 'Commons: a reply must appear in the sample conversation.');
  await click('[data-action="close-sheet"]'); await click('[data-action="study-room"][data-room="all"]');
  await check('document.querySelector(".table-title").textContent.includes("Open table") && document.querySelector(".room-message").textContent.includes("Nina")', 'Commons: switching rooms must update the table and message.');
  await route('#dispatch/feed'); await click('[data-action="study-contents"]');
  await check('document.querySelectorAll(".contents-row").length === 5', 'Dispatch: the contents must include the cover and four stories.');
  await click('.contents-row[data-page="1"]');
  await check('document.querySelector(".dispatch-story h1").textContent.includes("Iced matcha")', 'Dispatch: contents must open the chosen story.');
  if (screenshots) await screenShot('dispatch-story.png', '.live-device');
  await click('.study-nav [data-action="study-edition"][data-page="2"]');
  await check('document.querySelector(".dispatch-story h1").textContent.includes("Topo Chico")', 'Dispatch: next must turn the page.');
  await click('.study-nav [data-action="study-edition"][data-page="3"]');
  await check(`document.querySelector('[aria-label="Next page"]').disabled && document.querySelector('.dispatch-endnote').textContent.includes('all caught up')`, 'Dispatch: the edition must have an explicit end.');
  await click('.study-nav [aria-label="Previous page"]');
  await check('document.querySelector(".dispatch-story h1").textContent.includes("Topo Chico")', 'Dispatch: previous must return to the prior story.');
  await route('#mosaic/feed');
  const initialPhotoX = await evaluate('document.querySelector(".memory-0").getBoundingClientRect().x');
  await click('[data-action="study-arrange"]');
  await check(`Math.abs(document.querySelector('.memory-0').getBoundingClientRect().x - ${initialPhotoX}) > 30`, 'Mosaic: rearranging must visibly move the photo prints.');
  await click('[data-action="study-arrange"]');
  await check('document.querySelector(".mosaic-canvas").classList.contains("layout-2")', 'Mosaic: a third arrangement must be available.');
  await click('[data-action="study-arrange"]');
  await check('document.querySelector(".mosaic-canvas").classList.contains("layout-0")', 'Mosaic: rearranging must cycle back to the starting composition.');
  await route('#meter/feed'); await click('[data-action="study-day"][data-day="14"]');
  await check('document.querySelector(".study-moment").textContent.includes("Maya Chen")', 'Meter: choosing a day must update the moment.');
  await click('[data-action="study-category"][data-category="Tea"]');
  await check('location.hash === "#meter/lists" && document.querySelectorAll(".collection-card").length === 1 && document.querySelector(".collection-card").textContent.includes("Iced matcha")', 'Meter: a category bar must open the filtered collection.');
  await route('#meter/feed'); await click('[data-action="study-explore"]');
  await check('location.hash === "#meter/discover" && document.querySelectorAll(".discovery-card").length === 1 && document.querySelector(".discovery-card").textContent.includes("Horchata")', 'Meter: explore must open its suggested category.');
  await click('[data-action="reset"]');
  console.log('PASS new interactions: shelves, constellation, calendar, pairings, moods, venues, rooms, edition, scrapbook and dashboard.');

  await route('#cabinet/discover'); await click('[data-input="search"]');
  await command('Input.insertText', { text: 'matcha' }); await settled();
  await check('document.querySelectorAll(".discovery-card").length === 1 && document.querySelector(".discovery-card").textContent.includes("Iced matcha")', 'New collection search must filter drinks.');
  await click('[data-action="clear-search"]'); await click('[data-action="category"][data-category="Coffee"]');
  await check('document.querySelectorAll(".discovery-card").length === 2', 'New collection category filters must narrow results.');
  await click('[data-action="reset"]');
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
  await check('document.querySelectorAll(".direction-card").length === 3 && ["afterhours", "flight", "commons"].every(id => document.querySelector(`[data-card="${id}"]`))', 'Gallery dark filter must include both collections.');
  await click('[data-action="gallery-filter"][data-filter="all"]');
  await route('#gallery/new');
  await check('document.querySelectorAll(".direction-card").length === 10 && [...document.querySelectorAll(".direction-card")].every(c => c.dataset.batch === "new")', 'New collection links must show only directions 11–20.');
  await route('#gallery/original');
  await check('document.querySelectorAll(".direction-card").length === 10 && [...document.querySelectorAll(".direction-card")].every(c => c.dataset.batch === "original")', 'Original collection links must preserve the first ten directions.');
  await route('#compare/quiet,cabinet/lists');
  await check('document.querySelectorAll(".live-device").length === 2 && !!document.querySelector(".study-nav") && !!document.querySelector(".bottom-nav")', 'Cross-collection comparison must preserve both navigation designs.');
  if (screenshots) { await route('#compare/orbit,dispatch/feed'); await screenShot('comparison-new.png'); }
  await route('#gallery');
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
    await route('#gallery/new');
    await check('document.documentElement.scrollWidth <= innerWidth && document.querySelectorAll(".direction-card").length === 10', `${width}px: the new gallery must fit.`);
    await click('[data-card=cabinet] [data-action=vote]');
    await check(`document.querySelector('.ballot:modal').scrollWidth <= document.querySelector('.ballot').clientWidth &&
      document.querySelector('#ballot-hint strong').textContent === '11 · Cabinet' &&
      document.querySelector('[data-close]').clientHeight >= 44 && document.querySelector('.ballot iframe').clientHeight >= 300`,
      `${width}px: voting must fit with a full-size action.`);
    await click('[data-close]');
    console.log(`PASS ${width}px: all 100 screen layouts fit.`);
    if (screenshots && width === 390) { await route('#mosaic/feed'); await screenShot('mobile-new.png'); }
  }
  await route('#quiet/feed');
  if (screenshots) await screenShot('mobile.png');
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await click('.nav-rank');
  await check('getComputedStyle(document.querySelector(".app-sheet")).animationName === "none"', 'Reduced-motion preference must disable sheet animation.');
  assert.deepEqual(errors, [], `No browser exceptions expected: ${errors.join('\n')}`);
  assert.deepEqual(requests.filter(url => /^https?:/i.test(url)), [], 'The standalone artifact must make no network requests.');
  if (screenshots) {
    await makeOverview(originalDirections);
    await makeOverview(newDirections, 'overview-new.png', '02');
  }
  console.log(`PASS ${checks} browser assertions; no runtime errors; no network requests.`);
  if (process.argv.includes('--live-ballot')) await checkLiveBallot(ballotStub);
} catch (error) {
  console.error('Browser check context:', context);
  console.error('Chrome diagnostics:', chromeError.split('\n').filter(line => /FATAL|ERROR|crash|memory|kill/i.test(line)).slice(0, 16).join('\n'));
  throw error;
} finally {
  ws?.close(); chrome.kill('SIGTERM');
  await pause(250);
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
}
