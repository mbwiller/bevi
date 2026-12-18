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
const previewDir = process.env.BEVI_PROTOTYPE_PREVIEWS || path.join(root, 'previews');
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
async function finishSampleRanking(id, bucket = 'loved', photo = null) {
  await click(`[data-action=rank-bucket][data-bucket=${bucket}]`);
  await click(`[data-action=rank-compare][data-choice=${id}]`);
  if (photo) await click(`[data-action=sample-photo][data-photo=${photo}]`);
  await click('[data-action=rank-submit]');
  await click('[data-action=rank-done]');
}

async function addSampleReply(text) {
  await evaluate(`(() => {
    const message = document.querySelector('[name=comment]');
    message.value = ${JSON.stringify(text)};
    message.form.requestSubmit();
  })()`);
  await settled();
  await click('[data-action=close-sheet]');
}
const mixClick = (action,choice) => click(`[data-action=mix-${action}]${choice===undefined?'':'[data-choice="'+choice+'"]'}`);
const hasText = (selector,part) => `document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(part)})`;
async function checkGatherThemes() {
  const palettes = ['matcha', 'blueberry', 'hibiscus', 'ube', 'midnight', 'chai'];
  const option = id => '.gather-option[data-gather-theme=' + id + ']';
  const themed = (id, screen) => `location.hash==='#gather/${screen}/${id}' &&
    document.querySelector('.live-device .theme-gather').dataset.gatherTheme==='${id}' &&
    document.querySelector('.site-actions .gather-themes').dataset.gatherTheme==='${id}' &&
    !document.querySelector('.gather-theme-dialog')`;
  await check(`document.querySelector('.gather-theme-dialog:modal')?.contains(document.activeElement) &&
    [...document.querySelectorAll('.gather-option strong')].map(e=>e.textContent).join()==='Chai,Matcha,Blueberry,Hibiscus,Ube,Midnight' &&
    !document.querySelector('.gather-option[aria-pressed=true]')`, 'The standalone link starts with six choices.');
  if (screenshots) await screenShot('themes.png', '.gather-theme-dialog');
  const accents = new Set();
  for (const id of palettes) {
    if (id !== palettes[0]) await click('.site-actions .gather-themes');
    const accent = await evaluate(`getComputedStyle(document.querySelector('${option(id)} .gather-choose-icon')).backgroundColor`);
    accents.add(accent);
    await click(option(id));
    await check(`${themed(id,'feed')} &&
      getComputedStyle(document.querySelector('.gather-friends [aria-pressed=true] .loop-ring')).backgroundColor==='${accent}'`,
      id + ' uses the color shown in the picker.');
    const tint = await evaluate(`getComputedStyle(document.querySelector('.gather-bubble')).backgroundColor`);
    if (screenshots && ['matcha','chai'].includes(id)) await screenShot(id+'-feed.png', '.live-device', profile);
    await click('.apps-nav [data-screen=lists]');
    await check(`${themed(id,'lists')} &&
      getComputedStyle(document.querySelector('.apps-nav [aria-current]')).color==='${accent}' &&
      getComputedStyle(document.querySelector('.study-segment')).backgroundColor==='${tint}'`, id + ' carries into Shelves.');
    if (screenshots && ['matcha','chai'].includes(id)) await screenShot(id+'-shelves.png', '.live-device', profile);
    await click('.apps-nav [data-screen=profile]');
    await check(`${themed(id,'profile')} &&
      getComputedStyle(document.querySelector('.signal-list [aria-pressed=true]')).backgroundColor==='${tint}' &&
      getComputedStyle(document.querySelector('.signal-list .score')).color==='${accent}' &&
      getComputedStyle(document.querySelector('.signal-chart [aria-pressed=true] .signal-bar')).backgroundColor!=='${tint}'`,
      id + ' uses the same tint and accent on the ranking screen.');
    if (screenshots && ['matcha','chai'].includes(id)) await screenShot(id+'-you.png', '.live-device', profile);
    await click('.apps-nav [data-screen=map]');
    await check(`${themed(id,'map')} &&
      getComputedStyle(document.querySelector('.detour-pin[aria-pressed=true]')).backgroundColor==='${accent}'`,
      id + ' highlights the selected place.');
    await click('.apps-nav [data-screen=feed]');
    await click('.gather-header [data-screen=discover]');
    await check(themed(id,'discover'), id + ' opens search in the same palette.');
    await click('.lib-open');
    await check(`!!document.querySelector('.theme-gather[data-gather-theme=${id}] .detail-hero .bev-art')`,
      id + ' includes drink details.');
    await click('[data-action=close-sheet]');
    await click('.apps-nav [data-screen=feed]');
  }
  assert.equal(accents.size, palettes.length);
  await click('.gather-post [data-action=like]');
  await click('.apps-nav [data-screen=profile]');
  await click('.signal-chart [data-bev=margarita]');
  await evaluate("document.querySelector('.app-content').scrollTop=80");
  await click('.gather-palette-button');
  await check(`document.activeElement.matches('${option('chai')}[aria-pressed=true]')`,'The picker focuses the active theme.');
  await click(option('midnight'));
  await check(`${themed('midnight','profile')} &&
    document.querySelector('.signal-list [aria-pressed=true]').dataset.bev==='margarita' &&
    document.querySelector('.app-content').scrollTop===80 &&
    document.activeElement.matches('.gather-palette-button')`,'Changing theme keeps selection, scroll and keyboard focus.');
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText: async text => { window.testThemeLink = text; }
  }}) && true`);
  await click('[data-action=copy-link]');
  await check(`window.testThemeLink === 'https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html#gather/profile/midnight'`,
    'Copy link shares the chosen screen and palette without sample activity.');
  await evaluate('delete navigator.clipboard; delete window.testThemeLink');
  await click('.apps-nav [data-screen=feed]');
  await check(`document.querySelector('.gather-post [data-action=like]').ariaPressed==='true'`, 'Changing theme keeps sample likes.');
  await click('[data-action=reset]');
  await check(themed('midnight','feed'),'Reset only clears demo activity.');
  await click('.site-header a[href="#gather/themes"]');
  await check(`location.hash==='#gather/themes' && !!document.querySelector('.gather-theme-dialog:modal')`,
    'The wordmark link always opens the choices.');
  for (const type of ['keyDown','keyUp']) await command('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await settled();
  await check(`${themed('midnight','feed')} && document.activeElement.matches('.gather-themes')`, 'Escape keeps the color and restores focus.');
  await route('#gather/lists/unknown');
  await click('.gather-theme-dialog [data-dismiss]');
  await check(themed('midnight','lists'),'An unknown theme offers a choice and preserves the requested screen.');
  await route('#gather/feed/chai');
  await check(themed('chai','feed'),'A shared theme opens directly and overrides an earlier choice.');
  await command('Emulation.setDeviceMetricsOverride',{width:568,height:320,deviceScaleFactor:1,mobile:true});
  await click('.site-actions .gather-themes');
  await check(`document.querySelector('.gather-theme-dialog').scrollHeight <=
    document.querySelector('.gather-theme-dialog').clientHeight + 1`,'All six choices fit in landscape.');
  for (const [key, windowsVirtualKeyCode] of [['Tab',9],['Enter',13]]) {
    const params = {key,code:key,windowsVirtualKeyCode};
    await command('Input.dispatchKeyEvent',{type:'keyDown',...params,...(key==='Enter'?{text:'\r'}:{})});
    await command('Input.dispatchKeyEvent',{type:'keyUp',...params});
  }
  await settled();
  await check(themed('matcha','feed'), 'Use Tab and Enter to switch from Chai to Matcha.');
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await route('#gather/feed/chai');
  await click('[data-action=reset]');
  console.log('PASS Gather themes: six palettes on five screens, state, links, keyboard and deep links.');
}

async function checkGather() {
  await route('#gather/feed/chai');
  await click('[data-action=reset]');
  await check(`[...document.querySelectorAll('.apps-nav button span')].map(el=>el.textContent).join() === 'Feed,Shelves,Rank,Map,You' &&
    document.querySelectorAll('.gather-post').length === 8 && !document.querySelector('[data-action=vote]')`,
    'Gather opens a full stream with a dedicated Shelves tab.');
  await mixClick('friend','MC');
  await check(`[...document.querySelectorAll('.gather-post')].map(el=>el.dataset.entry).join() === 'maya-oat,maya-orange'`,
    'Picking a friend shows their latest and older posts.');
  await click('.gather-photo .loop-media');
  await check(`!!document.querySelector('[role=dialog][aria-labelledby=sheet-title-gather] #sheet-title-gather') &&
    document.querySelector('.loop-story').dataset.entry === 'maya-oat'`, 'A story has the right name and photo.');
  await click('.loop-story [data-action=like]');
  await click('.loop-story [data-control=arrow]');
  await click('.loop-story [data-control=reply]');
  await addSampleReply('Orange <3');
  await check(`document.querySelector('.gather-friends [data-choice=MC]').classList.contains('caught-up') &&
    document.querySelector('[data-entry=maya-oat] [data-action=like]').ariaPressed === 'true' &&
    ${hasText('[data-entry=maya-orange] .gather-reply', 'Orange <3')} &&
    !document.querySelector('[data-entry=maya-oat] .gather-reply')`, 'Story actions stay attached to the right posts.');
  await click('.gather-compose');
  await addSampleReply('Sunday!');
  await mixClick('friend','all');
  await check(hasText('[data-entry=maya-oat] .gather-reply','Sunday!'), 'Club replies survive a change of friend.');
  await click('.apps-nav [data-screen=lists]');
  await check(`[...document.querySelectorAll('.gather-shelf-label strong')].map(e=>e.textContent).join() === 'Alcohol,Soda,Café,More drinks' &&
    document.querySelectorAll('.gather-display .bev-art').length===12 &&
    !!document.querySelector('.gather-display [data-bev=poppi] small .icon')`, 'Shelves show drinks with a score or a saved marker.');
  await click('.gather-display [data-bev=martini]');
  await click('.gather-see-ranks');
  await check(`document.querySelector('.signal-readout button').dataset.bev==='martini' &&
    document.querySelector('.signal-chart [aria-pressed=true] small').textContent==='10'`, 'A drink outside the top six opens at its true position.');
  await click('[data-control=top]');
  await check(`document.querySelectorAll('.signal-chart button').length===6 &&
    document.querySelectorAll('.signal-list button').length===10`, 'You combines the top six with the complete ranking.');
  await click('.signal-chart [data-bev=margarita]');
  await check(`document.querySelector('.signal-list [aria-pressed=true]').dataset.bev==='margarita' &&
    ${hasText('.signal-readout','Margarita')}`, 'A Signal bar and its row share one selection.');
  await click('.signal-list [data-bev=sprite]');
  await check(`document.querySelector('.signal-chart [aria-pressed=true]').dataset.bev==='sprite' &&
    ${hasText('.signal-readout','Sprite')}`, 'Choosing a lower-ranked row also moves the bar chart.');
  await click('.apps-nav [data-screen=lists]');
  await click('.gather-shelf-label[data-shelf=cafe]');
  await click('.gather-see-ranks');
  await check(`location.hash==='#gather/profile/chai' && document.querySelector('[data-select=gather-group]').value==='cafe' &&
    [...document.querySelectorAll('.signal-chart button')].map(e=>e.dataset.bev).join()==='oat,matcha,coldBrew'`,
    'The Café shelf opens just its own rankings in You.');
  const filter = async key => {
    await evaluate(`(() => {const field = document.querySelector('[data-select=gather-group]');
      field.value='${key}'; field.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await settled();
  };
  await filter('soda');
  await check(`document.querySelectorAll('.signal-list button').length === 2 && !document.querySelector('.signal-list [data-bev=poppi]')`,
    'A bookmark alone cannot count as a score.');
  await click('.apps-nav [data-screen=lists]');
  await click('.gather-new');
  const saveShelf = async (name, ids) => {
    await evaluate(`(() => {const form=document.querySelector('[data-form=gather-shelf]');
      form.elements.title.value=${JSON.stringify(name)};
      for(const input of form.elements.drink) input.checked=${JSON.stringify(ids)}.includes(input.value);
    })()`);
    await click('.gather-editor [type=submit]');
  };
  await saveShelf('  cafe ',['oat']);
  await check(hasText('.gather-error','already'), 'Duplicate names ignore case, spaces and accents.');
  await saveShelf('Summer',[]);
  await check(hasText('.gather-error','Choose'), 'A new shelf needs a drink.');
  await saveShelf('Summer <tea>',['poppi']);
  await check(`${hasText('.gather-shelf-label','Summer <tea>')} && !document.querySelector('.gather-shelf tea')`,
    'User shelf names are plain text.');
  await click('.apps-nav [data-screen=profile]');
  await filter('mine-1');
  await check(hasText('.empty-state','No scores'), 'A shelf of only unranked drinks has an empty state.');
  await click('.empty-state button');
  await click('.gather-item [data-action=rank-start]');
  await finishSampleRanking('poppi','loved');
  await click('.apps-nav [data-screen=profile]');
  await check(`document.querySelector('.profile-stats strong').textContent === '11' &&
    document.querySelector('.signal-readout button').dataset.bev === 'poppi'`, 'A new ranking is immediately available in You.');
  await click('.apps-nav [data-screen=lists]');
  await check(`document.querySelectorAll('.gather-display [data-bev=poppi]').length===2 &&
    [...document.querySelectorAll('.gather-display [data-bev=poppi] small')].every(el=>el.textContent==='9.2') &&
    ${hasText('[data-action=list-tab][data-tab=saved]','1')}`, 'One score updates multiple shelves and removes the bookmark.');
  await click('.gather-shelf-label[data-shelf=mine-1]');
  await click('.gather-shelf-head button');
  await saveShelf('Late nights',['poppi','martini','oat','diet']);
  await click('.gather-shelf-label[data-shelf=mine-1]');
  await check(`${hasText('.gather-shelf-head','Late nights')} && document.querySelectorAll('.gather-item').length === 4`,
    'Rename a shelf and see more than three members in the full view.');
  await click('.gather-shelf-head button');
  await mixClick('remove'); await mixClick('delete');
  await check(`!document.querySelector('[data-shelf=mine-1]') && ${hasText('.gather-display [data-bev=poppi] small','9.2')}`,
    'Deleting a custom shelf leaves the ranking on Soda.');
  await click('.gather-header [data-screen=discover]');
  await click('[data-category=Alcohol]');
  await check(`document.querySelectorAll('.lib-item').length === 3`, 'All Alcohol entries are discoverable.');
  await click('[data-action=save][data-bev=guinness]');
  await route('#gather/lists/chai');
  await click('[data-action=list-tab][data-tab=saved]');
  await check(`!!document.querySelector('.ranked-list [data-bev=guinness]')`,'A new drink travels with the shared bookmark.');
  await route('#gather/feed/chai');
  await mixClick('friend','TP');
  for (const bucket of ['loved','okay']) {
    await click('.apps-nav .nav-rank');
    await click('[data-action=rank-select][data-bev=guinness]');
    await finishSampleRanking('guinness',bucket);
  }
  await click('[data-action=profile-tab][data-tab=top]');
  await check(`document.querySelectorAll('.signal-list [data-bev=guinness]').length === 1 &&
    ${hasText('.signal-list [data-bev=guinness] .score','6.4')} &&
    document.querySelector('.profile-stats strong').textContent === '11'`, 'Re-ranks replace the score without duplicating the drink.');
  await click('.apps-nav [data-screen=feed]');
  await check(`[...document.querySelectorAll('.gather-tag[data-bev=guinness] .score')].map(el=>el.textContent).join()==='6.4,9.2' &&
    document.querySelector('.gather-friends [aria-pressed=true]').dataset.choice==='all'`, 'Both posts remain visible, newest first.');
  await route('#gather/lists/chai'); await click('[data-action=reset]');
  await check(`document.querySelectorAll('.gather-shelf').length===4 &&
    ${hasText('.gather-display [data-bev=guinness] small','8.6')}`, 'Reset restores the shelf and ranking fixtures.');
  console.log('PASS Gather: friend conversations, story navigation, shelves, custom groups and Signal rankings.');
}

async function checkGatherTouch() {
  if (!await evaluate("!!document.querySelector('.gather-theme-dialog[open]')")) await touchStudy('.site-actions .gather-themes');
  await check(`[...document.querySelectorAll('.gather-option')].every(e=>{
    const rect=e.getBoundingClientRect();
    return rect.left>=0 && rect.right<=innerWidth && rect.top>=0 && rect.bottom<=innerHeight;
  }) && document.documentElement.scrollWidth<=innerWidth`,'Every theme fits on the phone.');
  await touchStudy('.gather-option[data-gather-theme=matcha]');
  await touchStudy('.gather-friends [data-choice=EB]');
  await check(`document.querySelector('.gather-tag').dataset.bev==='diet'`, 'Tap a friend on a phone.');
  await touchStudy('.gather-photo .loop-media');
  await check(`document.querySelector('.loop-story-sheet').offsetHeight === document.querySelector('.sheet-backdrop').offsetHeight &&
    document.querySelector('.loop-story').dataset.bev==='diet'`,'The story fills the phone.');
  await touchStudy('.loop-story-sheet [data-action=close-sheet]');
  await check(`!document.querySelector('.app-sheet')`, 'Close the full-height story before tapping a tab.');
  await touchStudy('.apps-nav [data-screen=lists]');
  await check(`document.querySelector('.gather-shelf[data-shelf=cafe]').getBoundingClientRect().bottom <=
      document.querySelector('.apps-nav').getBoundingClientRect().top &&
    [...document.querySelectorAll('.gather-display strong')].every(e=>e.scrollWidth<=e.clientWidth+1)`,
    'The three category shelves and labels fit above navigation.');
  await touchStudy('.gather-shelf-label[data-shelf=alcohol]');
  await touchStudy('.gather-see-ranks');
  await touchStudy('.signal-chart [data-bev=guinness]');
  await check(`location.hash==='#gather/profile/matcha' && ${hasText('.signal-readout','Guinness')}`,
    'Touch a Signal bar from the Alcohol shelf in the selected theme.');
  await touchStudy('.signal-readout button');
  await check(`!!document.querySelector('.detail-hero .bev-art')`, 'The selected bar opens drink details.');
  await touchStudy('[data-action=close-sheet]');
  await touchStudy('[data-action=reset]');
}
async function touchStudy(selector, tune = false) {
  context = `touch ${selector}`;
  const rect = await evaluate(`(() => {
    const control = document.querySelector(${JSON.stringify(selector)});
    control.scrollIntoView({ block: 'center', inline: 'center' });
    const r = control.getBoundingClientRect();
    return { left: r.left, y: r.top + r.height / 2, width: r.width };
  })()`);
  const distance = tune ? .75 * (rect.width - 20) : 0;
  const start = rect.left + (tune ? 10 + distance : rect.width / 2);
  const touch = (type, x) => command('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: rect.y }],
  });
  await touch('touchStart', start);
  if (tune) for (let i = 1; i <= 8; i++) await touch('touchMove', start - distance * i / 8);
  await touch('touchEnd');
  await pause(100);
  await settled();
}
async function screenShot(file, selector, output = previewDir) {
  await settled();
  await evaluate(`document.querySelectorAll('#toast,.skip-link').forEach(e => e.style.setProperty('visibility','hidden'))`);
  await pause(280);
  const rect = selector ? await evaluate(`(() => { const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}; })()`) : null;
  const result = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, ...(rect ? { clip: rect } : {}) });
  await writeFile(path.join(output, file), Buffer.from(result.data, 'base64'));
  await evaluate(`document.querySelectorAll('#toast,.skip-link').forEach(e => e.style.removeProperty('visibility'))`);
}
async function makeTriptych(name, files) {
  const shots = await Promise.all(files.map(async name => {
    const data = await readFile(path.join(profile, name));
    return `<img src="data:image/png;base64,${data.toString('base64')}">`;
  }));
  const file = path.join(profile, name + '.html');
  await writeFile(file, `<!doctype html><style>
    body { margin:0; padding:32px; display:flex; gap:24px; width:max-content; background:#f5f4f0 }
    img { display:block; width:393px; border-radius:38px }
  </style><body>${shots.join('')}</body>`);
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: pathToFileURL(file).href });
  await pause(100);
  await screenShot(name + '.png', 'body');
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
  if (screenshots) await mkdir(previewDir, { recursive: true });
  await check('!document.querySelector("iframe, [data-action=vote], .direction-card")','Standalone preview has no ballot or gallery.');
  await checkGatherThemes();
  await checkGather();
  await route('#gather/feed/midnight');
  await click('.nav-rank');
  await click('[data-action=rank-select][data-bev=oat]');
  await click('[data-action=rank-bucket][data-bucket=loved]');
  await click('[data-action=rank-compare][data-choice=oat]');
  const doc = await command('DOM.getDocument');
  const fileInput = await command('DOM.querySelector', {nodeId:doc.root.nodeId,selector:'[data-input=photo]'});
  await command('DOM.setFileInputFiles',{nodeId:fileInput.nodeId,files:[path.join(root,'assets/iced-coffee.jpg')]});
  await settled();
  await check("!!document.querySelector('.photo-picker > img')",'A local photo loads.');
  await evaluate(`(() => {const input=document.querySelector('[data-input=caption]');input.value='Taste <tea>';input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await click('[data-action=rank-submit]');
  await click('[data-action=rank-done]');
  await click('.gather-themes');
  await click('.gather-option[data-gather-theme=ube]');
  await check(`location.hash==='#gather/profile/ube' && !!document.querySelector('.personal-photo[alt^=Alex]') &&
    !document.querySelector('.caption tea') && ${hasText('.caption','Taste <tea>')}`,
    'Switching theme preserves the post, caption and photo locally.');
  await click('.apps-nav [data-screen=feed]');
  await check(`!!document.querySelector('.gather-post .personal-photo[alt^=Alex]')`,'The photo appears on Feed, too.');
  await click('[data-action=reset]');
  await check(`!document.querySelector('.gather-post .personal-photo[alt^=Alex]')`,'Reset clears local posts.');
  await click('.apps-nav [data-screen=map]');
  await click('[data-action=detour-list]');
  await click('.detour-option[data-venue=deli]');
  await click('[data-action=detour-preview]');
  await check("!!document.querySelector('[data-action=detour-next]')",'A walk can be previewed.');
  await click('[data-action=detour-next]');
  await click('[data-action=detour-end]');
  await click('.apps-nav [data-screen=feed]');
  await click('[data-action=study-menu]');
  await click('.study-menu-item[data-screen=discover]');
  await evaluate(`(() => {const input=document.querySelector('[data-input=search]');input.value='DIET';input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await check(`document.querySelectorAll('.lib-item').length===1 && !!document.querySelector('.lib-open[data-bev=diet]')`,
    'Discover search filters the examples.');
  await command('Emulation.setTouchEmulationEnabled', {enabled:true,maxTouchPoints:1});
  for (const [width,height] of [[320,660],[390,844],[430,932]]) {
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
    await route('#gather/feed/blueberry');
    await checkGatherTouch();
    for (const screen of ['feed','lists','map','profile','discover']) {
      await route('#gather/'+screen+'/hibiscus');
      await check(`document.documentElement.scrollWidth<=innerWidth &&
        document.querySelector('.app-content').scrollWidth<=document.querySelector('.app-content').clientWidth+1 &&
        [...document.querySelectorAll('.app-content button, .apps-nav button')].every(e=>e.offsetWidth>=44 && e.offsetHeight>=44 && e.ariaLabel)`,
        width+'px '+screen+' fits, with sized and labeled controls.');
    }
    console.log('PASS '+width+'px touch, shelves, navigation, ranking chart and controls.');
  }
  await command('Emulation.setTouchEmulationEnabled', {enabled:false});
  if (screenshots) {
    for (const id of ['chai','matcha']) {
      await makeTriptych(id,[id+'-feed.png',id+'-shelves.png',id+'-you.png']);
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests.filter(url => /^https?:/i.test(url)), []);
  console.log('PASS '+checks+' Gather browser checks, zero external requests and no runtime errors.');
} catch (error) {
  console.error('Browser check context:',context,errors,chromeError.slice(-240));
  throw error;
} finally {
  ws?.close();
  chrome.kill('SIGTERM');
  await pause(250);
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150});
}
