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
const ballot = 'https://bitibybit.com/s/wily-tally-rzgcfvgv2jj9ww';
const fusionPairs = [
  ['halo', 'focus', 'orbit'],
  ['folio', 'journal', 'daybook'],
  ['nightcap', 'afterhours', 'flight'],
  ['trail', 'field', 'atlas'],
  ['tint', 'pebble', 'palette'],
  ['signal', 'index', 'meter'],
  ['crate', 'cobalt', 'cabinet'],
  ['frame', 'studio', 'mosaic'],
  ['club', 'social', 'commons'],
  ['brief', 'quiet', 'dispatch'],
];
const fusionDirections = fusionPairs.map(([id]) => id);
const latestDirections = ['pour', 'dial', 'postcard', 'junction', 'bloom', 'roundtable'];
const latestViews = [...latestDirections, 'pour-everyday'];
const appDirections = ['loop', 'detour', 'crush', 'echo', 'pulse', 'flash', 'rounds', 'quest'];
const mixPairs = [
  ['rally', 'loop', 'quest'],
  ['roam', 'detour', 'flash'],
  ['blend', 'crush', 'echo'],
  ['ticker', 'loop', 'pulse'],
  ['parcel', 'rounds', 'flash'],
  ['passport', 'detour', 'quest'],
  ['duet', 'loop', 'crush'],
  ['radar', 'detour', 'echo'],
  ['bingo', 'rounds', 'quest'],
  ['booth', 'flash', 'loop'],
  ['flip', 'crush', 'pulse'],
  ['halfway', 'detour', 'rounds'],
  ['lens', 'flash', 'echo'],
  ['climb', 'pulse', 'quest'],
  ['mutual', 'crush', 'rounds'],
];
const mixDirections = mixPairs.map(([id])=>id);
const appViews = [...appDirections,...mixDirections,'gather'];
const appMixes = [['gather','loop','club','signal'], ...mixPairs];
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
async function checkFusions() {
  await route('#gallery/fusion');
  await check(`document.querySelectorAll('.direction-card').length === 11 &&
    [...document.querySelectorAll('.direction-card')].every(c => (c.dataset.batch === 'fusion' || c.dataset.card === 'roundtable') &&
      c.querySelectorAll('.source-pair i').length === 2 && c.querySelector('.drink-mark .bev-art + .score'))`,
    'Fusion contains eleven interactive previews with paired sources and illustrated scores.');
  await click('[data-filter=dark]');
  await check(`[...document.querySelectorAll('.direction-card')].map(c => c.dataset.card).join() === 'roundtable,nightcap,frame'`,
    'The Fusion palette filter should show Roundtable, Nightcap and Frame.');
  await click('[data-filter=all]');
  await click('.site-header [data-action=compare-open]');
  await check(`location.hash === '#compare/roundtable,orbit/feed' &&
    !!document.querySelector('.round-orbit') && !!document.querySelector('.orbit-node')`,
    'The Fusion compare shortcut should open Roundtable alongside Orbit.');
  if (screenshots) {
    await screenShot('comparison-roundtable.png');
    await route('#compare/halo,orbit/feed');
    await screenShot('comparison-fusion.png');
  }
  await command('Emulation.setDeviceMetricsOverride', { width: 768, height: 1024, deviceScaleFactor: 1, mobile: false });
  await check(`document.querySelector('.compare-scroll').scrollWidth <= document.querySelector('.compare-scroll').clientWidth + 1`,
    'A tablet should fit both comparison columns without clipping the voting controls.');
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  for (const [id, style, interaction] of fusionPairs) {
    await route(`#${id}/feed`);
    await check(`document.querySelector('.fusion-ui').classList.contains('theme-${style}') &&
      document.querySelector('.work-toolbar a').hash === '#gallery/fusion' &&
      [...document.querySelectorAll('.notes-link')].map(link => link.hash).join('|') ===
        '#compare/${id},${style}/feed|#compare/${id},${interaction}/feed'`,
      `${id}: both original designs must be available for comparison.`);
    await check(`[...document.querySelectorAll('.fusion-ui .score')].every(s => !!s.closest('.drink-mark')?.querySelector('.bev-art'))`,
      `${id}: each score should have a matching drink icon.`);
  }
  await route('#halo/feed');
  await click('.halo-node[data-page="1"]');
  await check(`document.querySelector('.halo-node[aria-pressed=true]').dataset.post === 'theo-matcha' &&
    document.querySelector('.halo-center .personal-photo').alt.includes('Theo Park') &&
    document.querySelector('.halo-center .drink-mark .bev-art').alt.includes('Iced matcha') &&
    document.querySelector('.halo-center .score').textContent === '8.8' &&
    document.querySelector('.halo .caption').textContent.includes('afternoon ritual')`,
    'Halo should switch the active node, photo, author, caption and illustrated score together.');
  if (screenshots) await screenShot('halo-selected.png', '.live-device');
  await click('.viewer-controls [data-control=previous]');
  await click('.viewer-controls [data-control=previous]');
  await check(`document.querySelector('.halo-node[aria-pressed=true]').dataset.page === '3' &&
    document.activeElement.dataset.control === 'previous'`, 'Halo should wrap backward and retain focus.');
  await click('.viewer-controls [data-control=next]');
  await click('.halo-center .post-photo');
  await check(`document.querySelector('.detail-score .drink-mark .score').textContent === '9.2' &&
    document.querySelector('.detail-score .bev-art').alt.includes('Iced oat latte')`, 'Halo should open an illustrated detail sheet.');
  await click('[data-action=close-sheet]');
  await click('.notes-link[href="#compare/halo,focus/feed"]');
  await check(`!!document.querySelector('.halo-node') && !!document.querySelector('.focus-feed')`, 'Halo can be compared with Focus.');
  await click('.halo [data-action=like]');
  await check(`document.querySelector('.focus-feed [data-action=like]').getAttribute('aria-pressed') === 'true'`,
    'A comparison shares likes on the same post across both devices.');

  await route('#folio/feed');
  for (const [day, id] of [['09','coldBrew'], ['10','horchata'], ['11','diet'], ['12','topo'], ['13','matcha'], ['14','oat'], ['15','orange']]) {
    await click(`.folio-week [data-day="${day}"]`);
    await check(`document.querySelector('.folio-week [aria-pressed=true]').dataset.day === '${day}' &&
      document.querySelector('.folio-page .post-photo').dataset.bev === '${id}'`, `Folio: December ${day} should display ${id}.`);
  }
  await click('.folio-page [data-action=comments]');
  await check(`document.querySelector('[role=dialog]').textContent.includes('Orange juice')`,
    'A fusion-only sample post opens its own comments.');
  await click('[data-action=close-sheet]');

  await route('#nightcap/feed');
  for (const id of ['matcha', 'topo', 'topo']) {
    await check(`document.querySelector('[data-action=fusion-next]').disabled`, 'Nightcap requires a pick each round.');
    await click(`.night-option[data-bev="${id}"]`);
    await check(`document.querySelector('.night-option[aria-pressed=true]').dataset.bev === '${id}'`, 'Show the current choice.');
    await click('[data-action=fusion-next]');
    await check(`document.querySelector('.night-pair .night-option, .night-winner .post-photo').dataset.bev === '${id}'`,
      'The winning drink should carry through to the next pairing or result.');
  }
  await click('.night-winner [data-action=rank-start]');
  await check(`document.querySelector('.rank-hero .bev-art').alt.includes('Topo Chico')`, 'Start ranking the final Nightcap pick.');
  await click('[data-action=close-sheet]'); await click('[data-action=fusion-restart]');
  await check(`!!document.querySelector('.night-pair [data-bev=oat]') && document.querySelector('.night-next button').disabled`,
    'Nightcap should reset the first round.');

  await route('#trail/feed');
  await click('.trail-stop[data-venue=greenhouse]');
  await check(`document.querySelector('.trail-log h2').textContent === 'Greenhouse' &&
    document.querySelector('.trail-timeline [aria-pressed=true]').dataset.venue === 'greenhouse'`,
    'Trail shares one selection across the route, timeline and journal.');
  await click('.trail-controls [data-action=venue]');
  await click('.trail-controls [data-screen=map]');
  await check(`location.hash === '#trail/map' && document.querySelector('.atlas-place-heading').textContent.includes('Corner Store')`,
    'Trail carries the selected stop into Places.');
  await click('.atlas-pin[data-venue=sunday]'); await click('.fusion-nav [data-screen=feed]');
  await check(`document.querySelector('.trail-stop[aria-pressed=true]').dataset.venue === 'sunday'`,
    'Changes in Places should update the walk.');

  await route('#tint/feed');
  for (const [mood, first, second] of [['comfort','oat','horchata'], ['crisp','topo','matcha'], ['bold','coldBrew','diet'], ['bright','orange','poppi']]) {
    await click(`.tint-swatches [data-mood=${mood}]`);
    await check(`document.querySelector('.tint-drink').dataset.bev === '${first}'`, `Tint: ${mood} should start with ${first}.`);
    await click('.tint-swap');
    await check(`document.querySelector('.tint-drink').dataset.bev === '${second}' &&
      document.querySelector('.tint .post-actions [data-action=save]').dataset.bev === '${second}'`, `Tint should also show ${second}.`);
  }
  await click('.tint-swap'); await click('.tint [data-action=save]'); await click('.fusion-nav [data-action=study-saved]');
  await check(`!!document.querySelector('.ranked-list [data-bev=orange]')`, 'Tint saves the featured drink to Want to Try.');

  await route('#signal/feed');
  await check(`[...document.querySelectorAll('.signal-bar')].every((bar, i, bars) =>
    i === 0 || bar.getBoundingClientRect().height < bars[i - 1].getBoundingClientRect().height)`,
    'Different sample scores must produce different bar heights in descending order.');
  await click('.signal-chart [data-bev=coldBrew]');
  await check(`document.querySelector('.signal-list [aria-pressed=true]').dataset.bev === 'coldBrew' &&
    document.querySelector('.signal-readout .score').textContent === '8.0'`, 'Tap a Signal bar to select a score and row.');
  await click('.signal-list [data-bev=diet]');
  await check(`document.querySelector('.signal-chart [aria-pressed=true]').dataset.bev === 'diet' &&
    document.activeElement.closest('.signal-list') !== null && document.querySelector('.study-post').textContent.includes('Eli')`,
    'Tap a ledger row to select its bar and matching note without moving keyboard focus.');

  await route('#crate/feed');
  await click('[data-shelf=coffee]');
  await check(`document.querySelectorAll('.crate-cell').length === 2 && !!document.querySelector('.crate-open[data-bev=coldBrew]')`,
    'Crate should filter to coffee.');
  await click('.crate-cell [data-action=save][data-bev=coldBrew]'); await click('[data-shelf=saved]');
  await check(`!!document.querySelector('.crate-open[data-bev=coldBrew]')`, 'Crate includes newly bookmarked drinks.');
  await click('.crate-cell [data-action=save][data-bev=coldBrew]');
  await check(`!document.querySelector('.crate-open[data-bev=coldBrew]')`, 'Removing a bookmark updates the saved shelf immediately.');

  await route('#frame/feed');
  await click('.frame-strip [data-page="1"]');
  await check(`document.querySelector('.frame-print .personal-photo').alt.includes('Orange juice') &&
    document.querySelector('.frame-print .score').textContent === '7.6'`, 'Choose a photo in the Frame filmstrip.');
  await click('[data-control=next]');
  await check(`document.querySelector('.frame-strip [aria-pressed=true]').dataset.page === '2' &&
    document.querySelector('.frame-top h1').textContent === 'Iced matcha'`, 'Frame arrows and thumbnails stay in sync.');
  await click('.frame-strip [data-page="4"]');
  await check(`!!document.querySelector('.frame-print .no-photo-art')`, 'Frame also shows a drink with no uploaded photo.');

  await route('#club/feed');
  await click('.club-seats [data-post=maya-oat]'); await click('.club-compose');
  await evaluate(`document.querySelector('[name=comment]').value = 'Worth the walk.'`);
  await click('[data-form=comment] button[type=submit]'); await click('[data-action=close-sheet]');
  await check(`document.activeElement.matches('.club-compose') && document.querySelector('.club-reply').textContent === 'Worth the walk.'`,
    'Club shows the newest reply and returns focus to the reply control.');
  await click('.club-seats [data-post=nina-topo]');
  await check(`!document.querySelector('.club-reply') && document.querySelector('.club-actions h2').textContent === 'Topo Chico'`,
    'Replies must stay with the right person.');
  await click('.club-seats [data-post=maya-oat]');
  await check(`document.querySelector('.club-reply').textContent === 'Worth the walk.'`, 'Return to a seat to see your reply.');

  await route('#brief/feed');
  await click('.brief-row[data-post=nina-topo]');
  await check(`document.querySelectorAll('.brief-body').length === 1 &&
    document.querySelector('.brief-body .post-photo').dataset.bev === 'topo'`, 'Brief expands a single story at a time.');
  for (let i = 1; i <= 4; i++) {
    await click('[data-action=fusion-read]');
    await check(`document.querySelectorAll('.brief-progress .read').length === ${i}`, 'Brief tracks the number of distinct stories read.');
  }
  await check(`document.querySelector('.brief h1').textContent === 'All caught up.' && !document.querySelector('.brief-body')`,
    'Brief ends after the last unread post.');
  await click('[data-action=fusion-replay]');
  await check(`!document.querySelector('.brief-progress .read') && document.querySelector('.brief-row[aria-expanded=true]').dataset.post === 'maya-oat'`,
    'Read again opens the first story and resets progress.');

  // A new tasting must stay distinct from a first post on the same drink.
  await click('.nav-rank');
  await click('[data-action=rank-select][data-bev=oat]');
  await click('[data-action=rank-bucket][data-bucket=okay]');
  await click('[data-action=rank-compare][data-choice=oat]');
  await click('[data-action=rank-submit]');
  await click('[data-action=rank-done]');
  await route('#brief/feed');
  await check(`document.querySelectorAll('.brief-row').length === 5 &&
    document.querySelector('.brief-row[aria-expanded=true] .score').textContent === '6.4' &&
    document.querySelector('.brief-row[data-post=maya-oat] .score').textContent === '9.2'`,
    'Brief opens the new tasting and preserves the original post and its own score.');
  await route('#signal/feed');
  await check(`document.querySelector('.signal-list button:last-child').dataset.bev === 'oat' &&
    document.querySelector('.signal-chart [data-bev=oat] .score').textContent === '6.4'`,
    'A new score should reorder the Signal chart and ledger together.');
  await route('#halo/feed');
  await check(`!!document.querySelector('.halo-center .no-photo-art') &&
    document.querySelector('.halo-center .score').textContent === '6.4'`,
    'A tasting without a photo should show its drink icon and personal score.');
  await click('.halo-node[data-page="1"]');
  await check(`!!document.querySelector('.halo-center .personal-photo') &&
    document.querySelector('.halo-center .score').textContent === '9.2'`,
    'The same drink from a friend keeps its own photo and score in Halo.');
  await click('[data-action=reset]');
  console.log('PASS ten Fusion interactions, illustrated scores, shared demo state and comparisons with source designs.');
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

async function checkLatest() {
  await route('#gallery/latest');
  await check(`document.querySelector('.site-actions [data-action=copy-link]') &&
    [...document.querySelectorAll('.direction-card')].map(c=>c.dataset.card).join() === '${latestDirections.join()}' &&
    !document.querySelector('[data-action=vote], [data-action=results], iframe') &&
    [...document.querySelectorAll('.preview-device')].every(c=>c.querySelector('.drink-mark .bev-art + .score'))`,
    'Latest should show exactly six preview-only studies with illustrated scores.');
  await click('[data-filter=dark]');
  await check(`[...document.querySelectorAll('.direction-card')].map(c=>c.dataset.card).join() === 'dial,roundtable'`, 'Latest dark filter.');
  await click('[data-filter=all]');
  await click('[data-action=compare-open]');
  await check(`location.hash === '#compare/pour,dial/feed' && !document.querySelector('[data-action=vote]')`,
    'Compare the first two new designs without suggesting an unavailable ballot choice.');
  await click('.pour-stage [data-control=next]');
  await check(`document.querySelector('.pour-title h1').textContent === 'Iced matcha' &&
    document.querySelector('.dial-credit strong').textContent === 'Orange juice'`,
    'Each side of a comparison should keep its own controls.');
  await route('#pour/feed');
  await click('.pour-options [data-control=size][data-choice="2"]');
  await click('.pour-options [data-control=ice][data-choice="0"]');
  await click('.pour-options [data-control=syrup][data-choice="2"]');
  await check(`document.querySelector('.pour-glass').style.getPropertyValue('--glass-scale') === '1' &&
    !document.querySelector('.pour-glass rect') && document.querySelector('.pour .latest-sr').textContent === 'Large, no ice, extra syrup.'`,
    'Pour should redraw the customized cup and make the order audible.');
  await click('.pour-stage [data-control=next]');
  await check(`document.querySelector('.pour-title h1').textContent === 'Black cold brew' &&
    document.querySelectorAll('.pour-glass rect').length === 7`, 'Each drink gets independent options.');
  await click('.pour-stage [data-control=previous]');
  await click('.pour-submit');
  await click('[data-action=rank-bucket][data-bucket=loved]');
  await click('[data-action=rank-compare][data-choice=matcha]');
  await check(`document.querySelector('[data-input=caption]').value === 'Large, no ice, extra syrup.'`,
    'The selected order must be an editable ranking caption.');
  await click('[data-action=rank-submit]'); await click('[data-action=rank-done]');
  await check(`document.querySelector('.study-post .caption').textContent === 'Large, no ice, extra syrup.' &&
    document.querySelector('.profile-stats strong').textContent === '48'`,
    'A custom order becomes a post for the existing Bev.');
  await route('#postcard/feed');
  await check(`!!document.querySelector('.mail-illustration img[alt^="Iced matcha"]')`,
    'A photo-free tasting should still produce an illustrated postcard.');
  await click('[data-action=reset]');

  await route('#dial/feed');
  const tuning = await evaluate(`(() => {
    const input = document.querySelector('[data-input=tuner]');
    input.scrollIntoView({block:'center'}); const r = input.getBoundingClientRect();
    return { start:r.left+10+(r.width-20)*.75, end:r.left+10, y:r.top+r.height/2 };
  })()`);
  await command('Input.dispatchMouseEvent', { type:'mousePressed', button:'left', clickCount:1, x:tuning.start, y:tuning.y });
  for (let i=1; i<=6; i++) {
    await command('Input.dispatchMouseEvent', { type:'mouseMoved', button:'left', buttons:1, x:tuning.start+(tuning.end-tuning.start)*i/6, y:tuning.y });
  }
  await command('Input.dispatchMouseEvent', { type:'mouseReleased', button:'left', x:tuning.end, y:tuning.y });
  await settled();
  await check(`document.querySelector('.dial-credit strong').textContent === 'Black cold brew' &&
    document.querySelector('.dial-note [data-action=like]').dataset.post === 'eli-cold' &&
    document.querySelector('.dial input').getAttribute('aria-valuetext').includes('88.3')`,
    'A real pointer drag should tune the drink, note, actions, and accessible label together.');
  await evaluate(`document.querySelector('.dial input').focus()`);
  for (const type of ['keyDown','keyUp']) await command('Input.dispatchKeyEvent', { type, key:'ArrowRight', code:'ArrowRight', windowsVirtualKeyCode:39 });
  await settled();
  await check(`document.activeElement.dataset.input === 'tuner' &&
    document.querySelector('.dial-credit strong').textContent === 'Iced oat latte' &&
    document.querySelector('.dial-credit .score').textContent === '9.2'`, 'Keyboard tuning retains focus.');
  await click('.dial-controls [data-control=previous]'); await click('.dial-controls [data-control=previous]');
  await check(`document.querySelector('.dial input').value === '4' &&
    document.querySelector('.dial-sleeve').dataset.bev === 'topo'`, 'Wrap around the tuning scale.');
  await click('.dial-sleeve');
  await check(`document.querySelector('.detail-score .drink-mark .score').textContent === '8.4'`, 'The sleeve opens the tuned Bev.');
  await click('[data-action=close-sheet]');
  await click('[data-action=reset]');

  await route('#postcard/feed');
  await click('.mail-card');
  await check(`!!document.querySelector('.mail-back .mail-stamp') &&
    document.querySelector('.mail-message').textContent.includes('afternoon ritual') &&
    document.activeElement.matches('.mail-card')`, 'Turn over a postcard without losing focus.');
  if (screenshots) await screenShot('postcard-back.png', '.live-device');
  await click('.mail-reply'); await addSampleReply('Meet you there <tomorrow>.');
  await check(`document.querySelector('.mail-answer').textContent.includes('<tomorrow>') &&
    !document.querySelector('.mail-answer tomorrow')`, 'A reply appears as plain text on the correct postcard.');
  await click('.mail-controls [data-control=next]');
  await check(`document.querySelector('.mail-front').dataset.post === 'nina-topo' &&
    !document.querySelector('.mail-answer')`, 'The next card starts on its own front.');
  await click('.mail-controls [data-control=previous]'); await click('.mail-turn');
  await check(`document.querySelector('.mail-answer').textContent.includes('Meet you there')`, 'The reply stays on the first postcard.');
  await click('.latest-nav .nav-rank'); await click('[data-action=rank-select][data-bev=oat]');
  await finishSampleRanking('oat','loved','coffeePhoto'); await route('#postcard/feed');
  await check(`!!document.querySelector('.mail-front .personal-photo[alt^=Alex]') &&
    document.querySelector('.mail-head span').textContent === '01 / 05'`, 'A new photo is the top card.');
  await click('[data-action=reset]');

  await route('#junction/feed');
  await check(`document.querySelector('.junction-stop[aria-pressed=true]').dataset.bev === 'oat' &&
    document.querySelector('.junction-next [data-control=next]').dataset.bev === 'matcha'`, 'Start on the Rich line.');
  await click('.junction-transfer');
  await check(`document.querySelector('.junction-stop[aria-pressed=true]').dataset.bev === 'oat' &&
    document.querySelector('.junction-next [data-control=next]').dataset.bev === 'horchata' &&
    document.activeElement.matches('.junction-lines [data-choice=b]')`,
    'A transfer keeps the selected drink and changes the route and next station.');
  for (const id of ['horchata','poppi','orange']) {
    await click('.junction-next [data-control=next]');
    await check(`document.querySelector('.junction-stop[aria-pressed=true]').dataset.bev === '${id}' &&
      document.querySelector('.junction-drink [data-action=detail]').dataset.bev === '${id}'`, `Visit ${id} on the Sweet line.`);
  }
  await check(`document.querySelector('.junction-next [data-control=next]').disabled`, 'Stop at the end of a line.');
  await click('.junction-stop[data-bev=diet]');
  await check(`document.querySelector('.junction-lines [aria-pressed=true]').dataset.choice === 'c' &&
    document.querySelector('.junction-next [data-control=previous]').disabled`, 'A direct station jump selects the right line.');
  await click('[data-action=reset]');

  await route('#bloom/feed');
  await check(`document.querySelectorAll('.garden-plant').length === 8 && document.querySelectorAll('.bloom-open').length === 6`,
    'The garden begins with six flowers and two buds.');
  for (const [id, bucket, count] of [['poppi','okay',7], ['poppi','loved',7], ['horchata','okay',8]]) {
    await click(`.garden-plant[data-bev=${id}]`); await click('.bloom-plant');
    await finishSampleRanking(id, bucket); await click('.latest-nav [data-screen=feed]');
    await check(`document.querySelectorAll('.bloom-open').length === ${count} &&
      !!document.querySelector('.garden-plant[data-bev=${id}] .bloom-open') &&
      document.querySelector('.bloom-pick .score').textContent === '${bucket === 'okay' ? '6.4' : '9.2'}' &&
      document.querySelector('.bloom-pick small').textContent === 'Your rating'`,
      `Bloom should count each drink once and show its latest rating (${id}, ${count}).`);
  }
  await check(`document.querySelector('.bloom-title p').textContent.includes('Every flower is open') &&
    !document.querySelector('[data-control=next-bud]')`, 'Bloom should have a complete garden state.');
  await click('[data-action=reset]');

  await route('#roundtable/feed');
  await check(`document.querySelector('.theme-roundtable').classList.contains('theme-commons') &&
    [...document.querySelectorAll('.notes-link')].map(a => a.hash).join('|') === '#compare/roundtable,commons/feed|#compare/roundtable,orbit/feed' &&
    document.querySelectorAll('.round-seat').length === 4 && !document.querySelector('[data-action=vote]')`,
    'Roundtable must include the Commons theme, orbiting seats and both source links.');
  await click('.round-seat[data-post=theo-matcha]');
  await check(`document.querySelector('.round-center .score').textContent === '8.8' &&
    document.querySelector('.round-center .bev-art').alt.includes('Iced matcha') &&
    document.querySelector('.round-person .personal-photo').alt.includes('Theo Park') &&
    document.querySelector('.round-compose').dataset.post === 'theo-matcha'`, 'Seats update the center, photo and reply target in sync.');
  await click('.round-compose'); await addSampleReply('Same order tomorrow?');
  await click('[data-room=coffee]');
  await check(`!document.querySelector('.round-reply') && document.querySelector('.round-center').dataset.bev === 'coldBrew' &&
    document.querySelectorAll('.round-seat').length === 2`, 'The coffee room has two independent seats.');
  await click('.round-seat[data-post=maya-oat]'); await click('[data-room=bubbles]');
  await check(`document.querySelector('.round-center').dataset.bev === 'topo'`, 'Bubbles opens with Topo Chico.');
  await click('[data-room=coffee]');
  await check(`document.querySelector('.round-center').dataset.bev === 'oat'`, 'Remember a different seat in each room.');
  await click('[data-room=friends]');
  await check(`document.querySelector('.round-reply').textContent.includes('Same order tomorrow?') &&
    document.querySelector('.round-seat[aria-pressed=true]').dataset.post === 'theo-matcha'`, 'Keep a reply tied to Theo and his post.');
  await click('.notes-link[href="#compare/roundtable,commons/feed"]');
  await click('.theme-commons:not(.theme-roundtable) [data-room=tea]');
  await click('.theme-commons:not(.theme-roundtable) [data-action=comments]');
  await check(`document.querySelector('.comment-list').textContent.includes('Same order tomorrow?')`,
    'Roundtable replies must appear on the matching Commons post.');
  await click('[data-action=close-sheet]');
  await route('#roundtable/feed'); await click('.latest-nav .nav-rank');
  await click('[data-action=rank-select][data-bev=orange]'); await finishSampleRanking('orange','okay','coffeePhoto');
  await click('.latest-nav [data-screen=feed]');
  await check(`document.querySelectorAll('.round-seat').length === 5 &&
    document.querySelector('.round-seat[aria-pressed=true]').innerText === 'You' &&
    document.querySelector('.round-center .score').textContent === '6.4' &&
    !!document.querySelector('.round-person img[alt^=Alex]')`, 'A personal post adds a seat to Friends.');
  await click('[data-action=reset]');
  await check(`document.querySelectorAll('.round-seat').length === 4 &&
    document.querySelector('.round-center').dataset.bev === 'oat'`, 'Reset restores the default circle.');
  for (const [id, key, selector] of [
    ['pour','matcha','.pour .pour-submit[data-bev=matcha]'],
    ['pour-everyday','diet','.everyday .pour-art[data-bev=diet]'],
    ['dial','oat','.dial-credit [data-bev=oat]'],
    ['postcard','topo','.mail-back[data-post=nina-topo]'],
    ['junction','diet','.junction-lines [data-choice=c][aria-pressed=true]'],
    ['bloom','matcha','.garden-plant[data-bev=matcha][aria-pressed=true]'],
    ['roundtable','coldBrew','.round-seat[data-post=eli-cold][aria-pressed=true]'],
  ]) {
    await route(`#${id}/lists`);
    await click(`.ranked-list [data-action=latest-open][data-bev=${key}]`);
    await check(`location.hash === '#${id}/feed' && !!document.querySelector('${selector}')`,
      `${id}: reopen the selected drink from its collection.`);
    await route(`#${id}/discover`);
    await click(`.study-find-card [data-bev=${key}]`);
    await check(`!!document.querySelector('.app-sheet [data-action=latest-open][data-bev=${key}]')`,
      `${id}: discover details provide the same route.`);
    await click('.app-sheet [data-action=latest-open]');
    await check(`!document.querySelector('.app-sheet') && !!document.querySelector('${selector}')`,
      `${id}: discover opens the selected drink in context.`);
    await click('[data-action=reset]');
  }
  await route('#pour/lists');
  await check(`document.querySelector('.latest-pick [data-bev=topo][data-action=rank-start]') !== null &&
    !document.querySelector('.latest-pick [data-bev=topo][data-action=latest-open]')`,
    'Drinks without a recipe must offer ranking instead of an unavailable shortcut.');
  await click('[data-action=reset]');
  console.log('PASS Pour orders, pointer and keyboard tuning, two-sided postcards, taste transfers, unique flowers, Commons × Orbit rooms and collection shortcuts.');
}

async function checkEveryday() {
  await route('#gallery/latest');
  await click('[data-card=pour] .iteration-link');
  await check(`location.hash === '#pour-everyday/feed' && document.querySelector('.pour-art').dataset.bev === 'diet'
    && !document.querySelector('[data-action=vote], .everyday-custom, .everyday-serving [aria-pressed=true]')`,
    'The linked Pour iteration opens on Diet Coke with no assumed details or ballot option.');
  await click('.work-toolbar [data-action=compare-open]');
  await check(`location.hash === '#compare/pour-everyday,pour/feed' && document.querySelectorAll('.live-device').length === 2`,
    'Compare Pour Everyday with the original café design.');
  const pick = id => click(`.everyday-shelf [data-bev=${id}]`);
  const serve = value => click(`.everyday-serving [data-choice=${value}]`);
  const submit = async () => {
    await click('[data-action=rank-submit]');
    await click('[data-action=rank-done]');
  };
  await pick('oat');
  await click('.everyday-custom > button');
  await check(`document.activeElement.matches('.everyday [data-control=size]')`, 'Customization focuses the first option.');
  await click('.everyday [data-control=ice][data-choice="0"]');
  await check(`!document.querySelector('.everyday .pour-glass rect') &&
    document.querySelectorAll('[data-direction=pour] .pour-glass rect').length === 7 &&
    new Set([...document.querySelectorAll('.pour-glass [id]')].map(node => node.id)).size === 6`,
    'Side-by-side latte art, gradients and controls are independent.');
  await click('.everyday .pour-submit');
  await check(`document.querySelector('.everyday-custom span').textContent === 'No ice.'`,
    'An ice choice does not imply syrup or size.');
  await route('#pour-everyday/feed');
  await click('[data-action=reset]');

  // Every product is rankable, including a generic entry with no serving metadata.
  for (const [id, choices] of [
    ['diet', 'can,bottle,fountain'], ['oat','customize'], ['topo','bottle,glass,ice'],
    ['poppi','can,glass,ice'], ['orange','bottle,glass,ice'], ['matcha','customize'],
    ['horchata',''], ['coldBrew','bottle,glass,ice'],
  ]) {
    await check(`document.querySelector('.pour-art').dataset.bev === '${id}' &&
      document.querySelectorAll('.everyday-reactions button[data-bev="${id}"]').length === 3 &&
      document.querySelector('.everyday-shelf [aria-pressed=true]').dataset.bev === '${id}' &&
      (document.querySelector('.everyday-custom') ? 'customize' :
        [...document.querySelectorAll('.everyday-serving button')].map(el => el.dataset.choice).join()) === '${choices}'
      && !document.querySelector('.everyday [data-control=syrup]')`, `${id} should only offer the relevant options.`);
    if (id === 'topo') {
      await serve('ice');
      await check(`document.querySelectorAll('.everyday-art rect').length === 5 &&
        document.querySelector('.everyday .latest-sr').textContent === 'Over ice.'`, 'Glass and ice use Topo Chico, not a café recipe.');
      if (screenshots) await screenShot('pour-everyday-ice.png', '.live-device');
      await serve('glass');
      await check(`!document.querySelector('.everyday-art rect')`, 'Switching to a glass clears ice.');
    }
    if (id === 'horchata') {
      await click('[data-bucket=okay]');
      await check(`!!document.querySelector('.comparison-choice[data-choice=horchata]')`, 'Drinks with no configuration support quick ranking.');
      await click('[data-action=close-sheet]');
    }
    await click('.pour-stage [data-control=next]');
  }
  await check(`document.querySelector('.pour-art').dataset.bev === 'diet'`, 'Shelf navigation wraps.');
  await click('[data-bucket=loved]');
  await check(`document.querySelector('.comparison-choice[data-choice=diet]') &&
    !!document.querySelector('.comparison-choice[data-choice=topo]')`, 'A reaction goes directly to the sample comparison.');
  await click('.comparison-choice[data-choice=diet]');
  await check(`document.querySelector('[data-input=caption]').value === ''`, 'No invented serving or café details.');
  await click('[data-action=close-sheet]');
  await serve('can');
  await serve('can');
  await check(`!document.querySelector('.everyday-serving [aria-pressed=true]')`, 'A second tap removes optional details.');
  await serve('bottle');
  await check(`!!document.querySelector('#everyday-cola') && document.querySelector('.everyday .latest-sr').textContent === 'From a bottle.'`,
    'The illustration and optional note follow the selected bottle.');
  await serve('fountain');
  await check(`!!document.querySelector('#everyday-cup') && !document.querySelector('#everyday-cola')`, 'Fountain replaces the bottle.');
  if (screenshots) await screenShot('pour-everyday-fountain.png', '.live-device');
  await pick('oat');
  await click('.everyday-custom > button');
  await click('.everyday [data-control=ice][data-choice="1"]');
  if (screenshots) await screenShot('pour-everyday-latte.png', '.live-device');
  await click('.everyday .pour-submit');
  await pick('diet');
  await check(`document.querySelector('.everyday-serving [aria-pressed=true]').dataset.choice === 'fountain'`,
    'Each drink remembers only its own unfinished choices.');
  await click('[data-bucket=loved]');
  await check(`decodeURIComponent(document.querySelector('.comparison-choice[data-choice=diet] img').src).includes('FOUNTAIN')`,
    'The comparison still shows the fountain cup.');
  await click('.comparison-choice[data-choice=diet]');
  await check(`document.querySelector('[data-input=caption]').value === 'From a fountain.'`,
    'A selected format becomes an editable caption.');
  await evaluate(`(() => {
    const input = document.querySelector('[data-input=caption]');
    input.value += ' At the movies.';
    input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await submit();
  await check(`document.querySelector('.study-post .caption').textContent === 'From a fountain. At the movies.' &&
    decodeURIComponent(document.querySelector('.study-post .no-photo-art img').src).includes('FOUNTAIN') &&
    document.querySelector('.profile-stats strong').textContent === '48'`,
    'A photo-free post keeps its edited caption and serving illustration.');
  await click('.latest-nav [data-screen=feed]');
  await check(`!document.querySelector('.everyday-serving [aria-pressed=true]')`, 'New tastings start fresh.');
  await serve('can');
  await click('[data-bucket=okay]');
  await click('.comparison-choice[data-choice=diet]');
  await check(`document.querySelector('[data-input=caption]').value === 'From a can.'`, 'The new can has independent details.');
  await check(`!document.querySelector('.sample-photo-row')`, 'A soda should not suggest photos of coffee or matcha.');
  const doc = await command('DOM.getDocument');
  const photo = await command('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-input=photo]' });
  await command('DOM.setFileInputFiles', { nodeId: photo.nodeId, files: [path.join(root, 'assets/topo-chico.jpg')] });
  await settled();
  await check(`!!document.querySelector('.photo-picker > img')`, 'A packaged drink still accepts a local photo.');
  await submit();
  await check(`document.querySelectorAll('.study-post').length === 2 &&
    document.querySelectorAll('.study-post .drink-mark .bev-art + .score').length === 2 &&
    !!document.querySelector('.study-post .personal-photo') &&
    document.querySelector('.profile-stats strong').textContent === '48'`,
    'A can and a fountain serving produce separate moments with a single ranking and optional photo.');
  await route('#pour-everyday/lists');
  await check(`document.querySelectorAll('.ranked-list [data-action=latest-open][data-bev=diet]').length === 1`, 'One Diet Coke list entry.');
  await click('.ranked-list [data-action=latest-open][data-bev=oat]');
  await check(`document.querySelector('.everyday-custom span').textContent === 'Light ice.'`, 'The latte draft survives a different drink’s post.');
  await click('.everyday-search');
  await check(`document.activeElement.matches('[data-input=everyday-find]')`, 'Type to search as soon as the picker opens.');
  const search = async text => {
    await evaluate(`(() => { const q=document.querySelector('[data-input=everyday-find]');
      q.value=${JSON.stringify(text)}; q.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  };
  await search('missing');
  await check(`!document.querySelector('.everyday-empty').hidden &&
    !document.querySelector('.rank-choice:not([hidden])')`, 'Empty results can be recovered.');
  await search(' stok ');
  await check(`document.querySelector('.everyday-empty').hidden &&
    document.querySelectorAll('.rank-choice:not([hidden])').length === 1`, 'The search handles accented brand names.');
  await click('.rank-choice[data-bev=coldBrew]');
  await check(`document.querySelector('.pour-art').dataset.bev === 'coldBrew' &&
    !document.querySelector('.everyday-custom') && !!document.querySelector('.everyday-serving [data-choice=bottle]')`,
    'Bottled coffee uses the package options even though the latte is also coffee.');
  await click('[data-action=reset]');
  console.log('PASS Pour Everyday: eight products, optional serving details, quick rankings, search, separate posts and one list entry.');
}

async function waitForControl(selector) {
  for (let i = 0; i < 60; i++) {
    if (await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`)) {
      await settled();
      return;
    }
    await pause(50);
  }
  throw Error('Missing after ' + context + ': ' + selector);
}
async function checkApps() {
  await route('#gallery/apps/originals');
  await check(`[...document.querySelectorAll('.direction-card')].map(c => c.dataset.card).join() === '${appDirections.join()}' &&
    document.querySelectorAll('[data-select=jump] option').length === 9 &&
    !document.querySelector('iframe, [data-action=vote], [data-action=results]') &&
    [...document.querySelectorAll('.direction-card')].every(c => c.querySelector('.latest-name small') &&
      c.querySelector('.drink-mark .bev-art + .score'))`, 'Eight app studies have labeled inspirations and illustrated scores.');
  await click('[data-filter=dark]');
  await check(`[...document.querySelectorAll('[data-select=jump] option')].map(o=>o.value).join() === ',echo,pulse,flash'`,
    'Jump menu follows the palette filter.');
  await click('[data-filter=all]');
  await click('[data-action=compare-open]');
  await check(`location.hash === '#compare/loop,flash/feed' && !document.querySelector('[data-action=vote]')`,
    'Compare the two photo directions directly.');
  await click('.flash-subject [data-action=save]');
  await check(`document.querySelector('.loop-post [data-action=save][data-bev=diet]').getAttribute('aria-pressed') === 'true'`,
    'The same drink is saved across the two studies.');
  await click('[data-action=reset]');
  await click('.work-toolbar a');
  await evaluate(`(() => { const el = document.querySelector('[data-select=jump]');
    el.value='loop'; el.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await waitForControl('.live-device .loop-strip');
  await check(`location.hash === '#loop/feed'`, 'Jump opens an individual study.');

  await click('.loop-strip [data-id=MC]');
  await check(`document.querySelector('.loop-story').dataset.bev === 'oat' &&
    document.querySelectorAll('.loop-progress i').length === 2`, 'Maya has two stories.');
  await click('.loop-story-sheet .sheet-top [data-action=close-sheet]');
  await check(`document.activeElement.dataset.id === 'MC' && document.activeElement.dataset.post === 'maya-orange'`,
    'Return to Maya even though the unread story changed.');
  await click('.loop-strip [data-id=MC]');
  await click('.loop-step[data-control=back]');
  await click('.loop-step[data-control=arrow]');
  await check(`document.querySelector('.loop-story').dataset.bev === 'orange' &&
    document.querySelectorAll('.loop-progress .seen').length === 2`, 'Step backward and forward within a story.');
  await click('.loop-note [data-action=like]');
  await click('.loop-answer');
  await addSampleReply('Great with brunch!');
  await check(`document.querySelector('.loop-post[data-entry=maya-orange] .loop-reply').textContent.includes('Great with brunch!') &&
    !!document.querySelector('[data-entry=maya-orange] [data-action=like][aria-pressed=true]') &&
    !document.querySelector('[data-entry=maya-oat] .loop-reply')`, 'Story likes and replies follow the right feed post.');
  await click('.loop-media[data-bev=topo]');
  await check(`!!document.querySelector('[data-entry=nina-topo] [data-action=like][aria-pressed=true]')`, 'Tap media to like a post.');
  await click('.loop-strip [data-action=rank-start]');
  await click('[data-action=rank-select][data-bev=diet]');
  await finishSampleRanking('diet','okay','sodaPhoto');
  await route('#loop/feed');
  await click('.loop-strip [data-id=AL]');
  await check(`document.querySelector('.loop-story').dataset.bev === 'diet' &&
    document.querySelector('.loop-story .personal-photo').src === document.querySelector('.loop-media img').src`,
    'New posts have their own stories and keep their selected photo.');
  await click('.loop-story-sheet .sheet-top [data-action=close-sheet]');
  await click('[data-action=reset]');

  await route('#detour/feed');
  await click('.detour-pin[data-venue=deli]');
  await check(`document.querySelector('.detour-panel h1').textContent === 'Lake Deli' &&
    document.querySelector('.detour-drink button').dataset.bev === 'diet'`, 'Pin selection changes place and drink.');
  await click('.detour-find');
  await check(`document.querySelectorAll('.detour-option').length === 4 &&
    document.querySelector('.detour-option').dataset.venue === 'greenhouse'`, 'Sort all stops by walking time.');
  await click('.detour-option[data-venue=sunday]');
  await click('[data-action=detour-preview]');
  await check(`document.querySelector('[data-action=detour-back]').disabled &&
    document.querySelector('.walk-cue h2').textContent.includes('Pine')`, 'Start at the first turn.');
  await click('[data-action=detour-next]');
  await check(`document.querySelector('.walk-cue h2').textContent.includes('Willow') &&
    document.querySelector('.detour-drawing polyline').getAttribute('points') === '83,246 83,150'`, 'Move along the selected route.');
  await click('[data-action=detour-back]');
  await click('[data-action=detour-next]');
  await click('[data-action=detour-next]');
  await check(`document.querySelector('.walk-cue h2').textContent === 'Sunday Coffee' &&
    document.querySelector('.walk-actions [data-action=rank-start]').dataset.bev === 'oat'`, 'Arrive and rank the right drink.');
  await click('[data-action=detour-end]');
  await check(`!!document.querySelector('[data-action=detour-preview]')`, 'Exit the walk preview.');

  await route('#crush/feed');
  await click('.crush-choices [data-action=save]');
  await check(`document.querySelector('.crush-card').dataset.bev === 'diet' && document.activeElement.matches('.crush-card')`,
    'Saving opens the next card with keyboard focus.');
  await click('[data-action=crush-undo]');
  await check(`!!document.querySelector('.crush-choices [data-bev=orange][aria-pressed=false]')`, 'Undo restores an unsaved card.');
  for (const key of ['ArrowRight','ArrowLeft','ArrowLeft','ArrowLeft']) {
    await command('Input.dispatchKeyEvent', {type:'keyDown', key, code:key});
    await command('Input.dispatchKeyEvent', {type:'keyUp', key, code:key});
    await settled();
  }
  await check(`document.querySelector('.crush-card').dataset.bev === 'poppi'`, 'Use both arrow keys to work through the deck.');
  await click('.crush-choices [data-action=save]');
  await click('[data-action=crush-undo]');
  await check(`!!document.querySelector('.crush-choices [data-bev=poppi][aria-pressed=true]')`,
    'Undo never removes an existing bookmark.');
  for (let i = 0; i < 4; i++) await click('[data-action=crush-skip]');
  await check(`document.querySelector('.crush-empty').textContent.includes('1 of 8')`, 'Count explicit keeps in the finished deck.');
  await click('[data-action=crush-restart]');
  await check(`document.querySelector('.crush-card').dataset.bev === 'orange' &&
    !!document.querySelector('.crush-choices [aria-pressed=true]')`, 'Restart keeps saved drinks.');
  await click('.apps-nav [data-action=study-saved]');
  await check(`document.querySelectorAll('.lib-item').length === 3 && !document.querySelector('.lib-open[data-bev=diet]')`,
    'Pass leaves the existing list alone.');
  await click('[data-action=reset]');

  await route('#echo/feed');
  await click('[data-action=echo-history]');
  await check(`!document.querySelector('[data-action=echo-restore]')`, 'No fabricated matches.');
  await click('.sheet-top [data-action=close-sheet]');
  await click('.echo-button');
  await check(`document.querySelector('.echo-result').dataset.bev === 'topo' &&
    document.querySelector('.echo-reason').textContent.includes('bubbles')`, 'The drop gives a pick and a reason.');
  await click('[data-action=echo-match]');
  await check(`document.querySelector('.echo-result').dataset.bev === 'poppi'`, 'Another finds the next match.');
  await click('[data-mood=Creamy]');
  await click('.echo-button');
  await check(`document.querySelector('.echo-result').dataset.bev === 'horchata'`, 'Creamy has different picks.');
  await click('[data-action=echo-history]');
  await click('[data-action=echo-restore][data-page="2"]');
  await check(`document.querySelector('.echo-result').dataset.bev === 'topo' &&
    !!document.querySelector('[data-mood=Fizzy][aria-pressed=true]')`, 'History restores the pick and craving.');

  await route('#pulse/feed');
  await check(`document.querySelector('.pulse-value strong').textContent === '8.4' &&
    document.querySelector('.pulse-change strong').textContent === '+1.2'`, 'Start with the one-month community change.');
  await click('[data-input=pulse-cursor]');
  await check(`document.querySelector('.pulse-value strong').textContent === '7.5' &&
    document.querySelector('.pulse-change span').textContent === 'Dec 2' &&
    document.querySelector('.pulse-marker').getAttribute('transform') === 'translate(180 0)' &&
    document.querySelector('[data-input=pulse-cursor]').getAttribute('aria-valuetext').includes('7.5 out of ten')`,
    'Scrub the chart to update the marker, date and accessible value.');
  for (const [label,intervals] of [['1W',7], ['3M',30], ['6M',26], ['1Y',52], ['1M',30]]) {
    await click(`[data-action=pulse-period][data-choice="${label}"]`);
    await check(`document.querySelector('[data-input=pulse-cursor]').value === '${intervals}' &&
      document.querySelector('.pulse-plot polyline').points.length === ${intervals+1} &&
      [...document.querySelectorAll('.pulse-row polyline')].every(line=>line.points.length === ${intervals+1}) &&
      document.querySelector('.pulse-value strong').textContent === '8.4'`, 'Time range retains the last observed score.');
    if (label === '1Y') {
      await check(`[...document.querySelectorAll('.pulse-dates span')].map(s=>s.textContent).join('|') === 'Dec 17, 2025|Dec 17, 2026'`,
        'One-year dates should distinguish the years.');
      await click('[data-input=pulse-cursor]');
      await check(`document.querySelector('.pulse-change span').textContent === 'Jun 17, 2026' &&
        document.querySelector('[data-input=pulse-cursor]').getAttribute('aria-valuetext').startsWith('Jun 17, 2026')`,
        'Scrub to an actual midyear observation in the sparsely sampled range.');
    }
  }
  await click('.pulse-row[data-bev=diet]');
  await check(`document.querySelector('.pulse-value strong').textContent === '8.1' &&
    !!document.querySelector('.pulse.falling .pulse-row[data-bev=topo]') &&
    document.querySelector('.pulse-rank').dataset.bev === 'diet'`, 'Switch the chart, drink and trend direction together.');

  await checkFlash();

  await route('#rounds/feed');
  await click('[data-action=rounds-tab][data-tab=inbox]');
  await check(`document.querySelectorAll('.rounds-entry').length === 3`, 'For me only shows messages addressed to Alex.');
  await click('.rounds-reply');
  await check(`document.querySelector('[name=recipient]').disabled &&
    document.querySelector('[name=recipient]').value === 'MC' && !document.querySelector('[data-form=recommendation]').checkValidity()`,
    'A reply keeps its recipient and requires a drink.');
  await evaluate(`document.querySelector('[name=drink]').value='oat'; document.querySelector('[name=note]').value='Try it <iced>.'`);
  await click('[data-form=recommendation] button');
  await check(`document.querySelector('.rounds-entry').textContent.includes('Try it <iced>.') &&
    document.querySelector('.rounds-entry').textContent.includes('Maya') && !!document.querySelector('.rounds-local')`,
    'Sent shows the demo recipient and literal note.');
  await click('[data-action=rounds-tab][data-tab=friends]');
  await check(`document.querySelector('.rounds-reply').textContent.includes('Iced oat latte')`, 'A reply marks its request answered.');
  await click('[data-control=ask]');
  await evaluate(`document.querySelector('[name=recipient]').value='TP'; document.querySelector('[name=note]').value='   '`);
  await click('[data-form=recommendation] button');
  await check(`!document.querySelector('[name=note]').validity.valid`, 'Reject blank questions.');
  await evaluate(`(() => { const el = document.querySelector('[name=note]'); el.value='Anything fizzy?';
    el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await click('[data-form=recommendation] button');
  await check(`document.querySelectorAll('.rounds-entry').length === 2 &&
    document.querySelector('.rounds-entry').textContent.includes('Anything fizzy?') &&
    document.querySelector('.rounds-entry').textContent.includes('Theo')`, 'A request stays in the local outbox.');

  await route('#quest/feed');
  for (const [i,id] of ['topo','matcha','coldBrew','horchata'].entries()) {
    await check(`document.querySelectorAll('.quest-progress .complete').length === ${i} &&
      document.querySelector('.quest-stone.current').dataset.page === '${i}'`, 'One lesson is active.');
    await click('.quest-stone.current');
    if (!i) {
      await click('[data-action=quest-choose][data-bev=oat]');
      await check(`!!document.querySelector('.quest-answers .wrong') &&
        !document.querySelector('[data-action=quest-claim]') && document.querySelector('.quest-response').textContent.includes('Try again')`,
        'Wrong answers give hints and no XP.');
    }
    await click(`[data-action=quest-choose][data-bev=${id}]`);
    await check(`!!document.querySelector('.quest-answers .right') && document.activeElement.matches('[data-action=quest-claim]')`,
      'Collect once after a correct answer.');
    await click('[data-action=quest-claim]');
  }
  await check(`document.querySelector('.quest-win').textContent.includes('40 XP')`, 'Four lessons unlock the prize.');
  await click('[data-action=quest-restart]');
  await check(`document.querySelector('.quest-prize').disabled && !document.querySelector('.quest-progress .complete')`,
    'Restart clears lesson progress.');
  await route('#quest/profile');
  await click('[data-action=profile-tab][data-tab=activity]');
  await check(`!document.querySelector('.study-post')`, 'A quiz or a recommendation never creates a tasting.');
  await click('[data-action=reset]');
  console.log('PASS Collection 05: gallery, stories, walk, deck, matches, trends, photos, requests and lessons.');
}

async function checkFlash() {
  await route('#flash/feed');
  await click('[data-action=flash-next]');
  await check(`document.querySelector('.flash-subject button').dataset.bev === 'matcha'`, 'Change sample drink.');
  await click('[data-action=flash-sticker]');
  await click('[data-action=flash-move]');
  await click('[data-action=flash-filter]');
  await check(`document.querySelector('.flash-sticker').style.left === '42%' &&
    document.querySelector('.flash-view').style.filter.includes('sepia')`, 'Move the sticker and change the look.');
  await click('.flash-shutter');
  await waitForControl('.flash-review');
  await check(`document.querySelector('.flash-view').naturalWidth === 800 &&
    !document.querySelector('.flash-sticker')`, 'Capture the edited photo as a single image.');
  await click('[data-action=flash-retake]');
  await click('[data-action=flash-filter]');
  // Exercise the fallback for browsers without canvas filter support.
  await evaluate(`window.savedFilter=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'filter');
    delete CanvasRenderingContext2D.prototype.filter`);
  try {
    await click('.flash-shutter');
    await waitForControl('.flash-review');
  } finally {
    await evaluate(`if(window.savedFilter) Object.defineProperty(CanvasRenderingContext2D.prototype,'filter',window.savedFilter); delete window.savedFilter`);
  }
  await check(`(() => {
    const im = document.querySelector('.flash-view'), c = document.createElement('canvas');
    c.width = 100; c.height = 150;
    const ctx = c.getContext('2d');
    ctx.drawImage(im,0,0,c.width,c.height);
    const [r,g,b] = ctx.getImageData(48,80,1,1).data;
    const rgba = ctx.getImageData(42,21,30,40).data;
    return Math.max(r,g,b)-Math.min(r,g,b) < 3 && rgba.some((v,i) => !(i%4) && v-rgba[i+1] > 75);
  })()`, 'Noir keeps the picture gray and the heart sticker pink.');
  await evaluate(`window.captured=document.querySelector('.flash-view').src; void 0`);
  await click('[data-action=flash-rank]');
  await finishSampleRanking('matcha');
  await check(`document.querySelector('.study-post .personal-photo').src === window.captured &&
    document.querySelector('.study-post .drink-mark .bev-art').alt.includes('matcha')`,
    'Publish the edited picture and keep the matching drink icon.');
  await route('#loop/feed');
  await check(`document.querySelector('.loop-media img').src === window.captured`, 'The same picture appears in Loop.');
  await evaluate('delete window.captured');
  await route('#flash/feed');
  const selectPhoto = async asset => {
    const doc = await command('DOM.getDocument');
    const input = await command('DOM.querySelector', {nodeId:doc.root.nodeId,selector:'[data-input=flash-photo]'});
    await command('DOM.setFileInputFiles', {nodeId:input.nodeId,files:[path.join(root,'assets',asset)]});
  };
  await selectPhoto('Inter-OFL.txt');
  await waitForControl('.flash-status:not([hidden])');
  await check(`document.querySelector('.flash-status').textContent.includes('JPG') &&
    !document.querySelector('.flash-shutter').disabled`, 'Recover after an invalid photo.');
  await selectPhoto('iced-coffee.jpg');
  await waitForControl('.flash-local');
  await check(`!document.querySelector('.flash-sticker, .flash-subject') &&
    document.querySelector('.flash-view').style.filter === 'none'`, 'A new local image starts with no assumed drink or effects.');
  await click('.flash-shutter');
  await waitForControl('.flash-review');
  await click('[data-action=flash-rank]');
  await click('[data-action=rank-select][data-bev=oat]');
  await finishSampleRanking('oat');
  await check(`document.querySelectorAll('.study-post .personal-photo').length === 2 &&
    document.querySelector('.study-post .personal-photo').naturalWidth === 800 &&
    document.querySelector('.study-post .post-photo').dataset.bev === 'oat'`, 'Choose a Bev for an imported photo.');
  await click('[data-action=reset]');
}

// Collection 05 / app fusions. Keep one exercise for each ingredient and
// check that private games never submit a ranking as a side effect.
const mixClick = (action,choice) => click(`[data-action=mix-${action}]${choice===undefined?'':'[data-choice="'+choice+'"]'}`);
const pickSide = side => click(`[data-action=mix-pick][data-side=${side}]`);
const hasText = (selector,part) => `document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(part)})`;
async function checkAppFusions() {
  await route('#gallery/apps');
  await check(`document.querySelectorAll('[data-section=fusions] .direction-card').length===16 &&
    document.querySelectorAll('[data-section=originals] .direction-card').length===8 &&
    document.querySelectorAll('[data-select=jump] option').length===25`,'Everyday Apps groups all 24 designs.');
  await click('.mix-tabs a[href$="/fusions"]');
  await check(`[...document.querySelectorAll('.direction-card')].map(c=>c.dataset.card).join()==='${appMixes.map(pair=>pair[0]).join()}' &&
    [...document.querySelectorAll('[data-app-mix]')].every(c=>c.querySelector('.drink-mark .bev-art + .score') &&
      c.querySelector('.latest-name small').textContent.includes(' × ') && c.querySelectorAll('.source-pair i').length===(c.dataset.card==='gather'?3:2)) &&
    !document.querySelector('[data-action=vote], iframe')`,'All 16 app fusions have labeled sources, icons and scores outside voting.');
  for (const source of appDirections) {
    const expected = appMixes.filter(pair=>pair.slice(1).includes(source)).map(pair=>pair[0]);
    await evaluate(`(() => {const s=document.querySelector('[data-select=source]');s.value='${source}';
      s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await pause(95); await settled();
    await check(`location.hash==='#gallery/apps/fusions/${source}' &&
      [...document.querySelectorAll('.direction-card')].map(c=>c.dataset.card).join()==='${expected.join()}'`,
      source+' filters by either original.');
  }
  await route('#gallery/apps/fusions/echo');
  await click('[data-filter=light]');
  await check(`!!document.querySelector('.mix-empty') && !document.querySelector('.direction-card')`,'An empty light palette offers a reset.');
  await click('.mix-empty button');
  await check(`document.querySelectorAll('.direction-card').length===3`,'Reset keeps the selected source.');
  await route('#gallery/apps/fusions');
  await click('[data-action=compare-open]');
  await check(`location.hash==='#compare/gather,club/feed'`,'Compare opens Gather with Club.');
  for (const [id,a,b] of mixPairs) {
    await route('#'+id+'/feed');
    await check(`document.querySelector('.work-toolbar a').hash==='#gallery/apps/fusions' &&
      [...document.querySelectorAll('.notes-link')].map(link=>link.hash).join('|')==='#compare/${id},${a}/feed|#compare/${id},${b}/feed'`,
      id+' has links to both source designs and the app fusion section.');
    for (const source of [a,b]) {
      await route('#compare/'+id+','+source+'/feed');
      await check(`[...document.querySelectorAll('.live-device')].map(c=>c.dataset.direction).join()==='${id},${source}' &&
        document.querySelectorAll('.mix-page').length===1 && !document.querySelector('[data-action=vote]')`,
        'Compare '+id+' with '+source+'.');
    }
  }
  await click('[data-action=reset]');
  console.log('PASS app fusion filters, links and 30 comparisons with the originals.');
  await checkMixGames();
  await checkMixMaps();
  await checkMixCards();
  await checkMixPhotos();
  await click('[data-action=reset]');
  console.log('PASS all 15 app fusion interactions and local-only photo flows.');
}
async function checkMixGames() {
  await route('#rally/feed');
  await mixClick('guess',1);
  await check(hasText('.rally-quiz','Try again'),'A missed story shows a hint.');
  await mixClick('guess',0);
  await mixClick('story',2); await mixClick('story',0);
  await check(hasText('.rally .mix-head','10 XP'),'A completed story keeps one reward when revisited.');
  for (const correct of [1,0,1]) { await mixClick('next'); await mixClick('guess',correct); }
  await mixClick('next');
  await check(hasText('.rally-prize','40 XP'),'Finish four photo stories.');
  await mixClick('review'); await mixClick('next'); await mixClick('restart');
  await check(`!document.querySelector('.rally-complete')`,'Restart clears completed stories.');

  await route('#bingo/feed');
  await click('[data-action=mix-open][data-page="0"]');
  await click('[data-action=mix-reply][data-bev=topo]');
  await check(hasText('.bingo-sheet [role=status]','Try another'),'A wrong suggestion does not earn a tile.');
  await click('[data-action=mix-reply][data-bev=diet]');
  for (const id of ['oat','matcha']) {
    await click('.bingo-progress button');
    await click('[data-action=mix-reply][data-bev='+id+']');
  }
  await check(`document.querySelectorAll('.bingo-tile.won').length===3 && ${hasText('.bingo-title','1 line complete')}`,
    'Three correct replies earn one line.');
  await mixClick('replies');
  await check(`document.querySelectorAll('.bingo-review').length===3`,'Only answered requests appear in replies.');
  await click('.bingo-review'); await mixClick('board');
  for (const id of ['topo','orange','horchata','poppi','coldBrew']) {
    await click('.bingo-progress button');
    await click('[data-action=mix-reply][data-bev='+id+']');
  }
  await check(hasText('.bingo-title','8 lines complete'),'Full board includes both diagonals and the free space.');
  await mixClick('restart');

  await route('#climb/feed');
  await mixClick('point',0);
  await check(hasText('.climb-task','Try again'),'Incorrect day gives a hint.');
  await evaluate(`document.querySelector('.climb-point').focus()`);
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight'});
  await check(`document.activeElement.dataset.choice==='1'`,'Arrow keys move between stops.');
  for (const id of ['topo','diet','matcha']) {
    await mixClick('drink',id);
    const scores = await evaluate(`[...document.querySelectorAll('.climb-point span')].map(e=>Math.round(Number(e.textContent)*10))`);
    const rises = scores.map((n,i)=>i?n-scores[i-1]:-Infinity);
    for (const day of [scores.lastIndexOf(Math.max(...scores)),scores.indexOf(Math.min(...scores)),rises.lastIndexOf(Math.max(...rises))]) {
      await mixClick('point',day);
    }
    await check(hasText('.climb-task','Summit reached'),id+' awards flags for the visible high, low and biggest rise, including ties.');
  }
  await check(hasText('.climb .mix-head','90 XP'),'Climb keeps separate flags for each drink.');
  await mixClick('restart');
  await check(hasText('.climb .mix-head','60 XP'),'Reset removes only this climb.');
}
async function checkMixMaps() {
  await route('#roam/feed');
  await mixClick('pin','sunday');
  await click('.apps-nav [data-screen=map]');
  await check(hasText('.detour-panel h1','Sunday Coffee'),'Walk tab previews the selected pin.');
  await click('.apps-nav [data-screen=feed]'); await click('.roam-open');
  await check(hasText('.roam-full','Iced oat latte'),'Tapping the coffee pin opens the corresponding story.');
  await mixClick('next');
  await check(hasText('.roam-full','Iced matcha'),'Next shows another photo.');
  await mixClick('walk');
  await check(`location.hash==='#roam/map' && ${hasText('.walk-cue','Head south')}`,'Walk starts at the correct step.');
  await mixWalkFinish('Greenhouse');
  await route('#roam/feed'); await mixClick('back');
  await check(hasText('.roam .mix-head','2/4 seen'),'The photo map remembers seen stories.');

  await route('#passport/feed');
  await mixClick('shop','corner');
  await check(hasText('.passport-clue','green roof'),'Wrong stop gives a clue.');
  for (const key of ['greenhouse','corner','deli','sunday']) await mixClick('shop',key);
  await check(`document.querySelectorAll('.passport-stamps button').length===4`,'Fill the stamp book.');
  await mixClick('visit','deli');
  await check(hasText('[role=dialog]','Lake Deli'),'An earned stamp opens the correct stop.');
  await click('[data-action=close-sheet]'); await mixClick('reset');
  await check(`!document.querySelector('.passport-stamps button')`,'Play another neighborhood hunt.');

  await route('#radar/feed');
  await mixClick('flavor','Fizzy'); await mixClick('limit',3); await mixClick('scan');
  await check(`${hasText('.radar-readout','No fizzy picks')} && !document.querySelector('.in-range')`,'Three minutes excludes both fizzy drinks.');
  await mixClick('widen'); await mixClick('scan');
  await check(`${hasText('.radar-found','Topo Chico')} && !document.querySelector('[data-action=mix-another]')`,'Five minutes finds only one.');
  await mixClick('limit',10); await mixClick('scan'); await mixClick('another');
  await check(hasText('.radar-found','Diet Coke'),'Both fizzy drinks fit in ten minutes.');
  await mixClick('walk','deli');
  await mixWalkFinish('Lake Deli');

  await route('#halfway/feed');
  for (const friend of ['MC','TP','NB','EB']) {
    await mixClick('friend',friend);
    await mixClick('metric','diff');
    const fair = await evaluate(`document.querySelector('.halfway-info h2').textContent`);
    await mixClick('metric','total');
    await check(`document.querySelector('.halfway-info h2').textContent!==${JSON.stringify(fair)}`,friend+' has different fair and short walks.');
  }
  await mixClick('pin','sunday'); await mixClick('keep');
  await check(hasText('[role=dialog]','Sunday Coffee with Eli'),'Plan stores the selected place and friend.');
  await click('[data-action=close-sheet]');
  await mixClick('friend','MC'); await mixClick('plan'); await mixClick('show');
  await check(`document.querySelector('.halfway-pin[aria-pressed=true]').dataset.choice==='sunday' &&
    document.querySelector('.halfway .mix-friends [aria-pressed=true]').dataset.choice==='EB'`,'Reopen a saved plan after switching friends.');
  await mixClick('plan'); await mixClick('remove');
  await check(hasText('.halfway .mix-head','Plan a walk'),'Delete a demo plan.');
}
async function mixWalkFinish(destination) {
  for (let i=0;i<4 && await evaluate(`!!document.querySelector('[data-action=detour-next]')`);i++) await click('[data-action=detour-next]');
  await check(hasText('.walk-cue',destination),'Walk arrives at '+destination+'.');
}
async function checkMixCards() {
  await route('#blend/feed');
  const flavors = ['topo','diet','orange','poppi','coldBrew','oat','matcha','horchata'];
  for (const [i,id] of flavors.entries()) {
    for (const side of i.toString(2).padStart(3,'0')) await pickSide(side==='0'?'left':'right');
    await mixClick('reveal');
    await check(`document.querySelector('.blend-match [data-action=rank-start]').dataset.bev==='${id}'`,'Three choices lead to '+id+'.');
    if (!i) {
      await mixClick('undo');
      await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight'});
      await waitForControl('[data-action=mix-reveal]');
      await mixClick('reveal');
      await check(hasText('.blend-entry','Diet Coke'),'Undo and change the last cue with the keyboard.');
    }
    await mixClick('reset');
  }

  await route('#duet/feed');
  await pickSide('right'); await pickSide('left');
  await check(`${hasText('.duet-split','Iced matcha')} && ${hasText('.duet-split','Iced oat latte')}`,'Winners of each semifinal reach the final.');
  await pickSide('left'); await mixClick('undo'); await pickSide('right');
  await check(hasText('.duet-winner','Iced oat latte'),'Change the winning photo without ranking.');
  await click('.duet .mix-pair [data-action=save]');
  await check(hasText('.duet .mix-pair','Saved'),'The winning drink can be saved.');
  await mixClick('restart');

  await route('#flip/feed');
  for (const [side,score] of [['right','8.8'],['left','7.6'],['right','8.1'],['right','9.2'],['left','8.4']]) {
    await check(`!!document.querySelector('.flip-hidden') && !document.querySelector('.flip-reveal')`,'Score stays hidden until a guess.');
    await pickSide(side);
    await check(`${hasText('.flip-reveal',score)} && ${hasText('.flip','You got it!')} && !!document.querySelector('.flip-card polyline')`,
      'The guess reveals the community score and history.');
    await mixClick('next');
  }
  await check(hasText('.flip-end','5 of 5 correct'),'Five correct guesses complete a perfect round.');
  await mixClick('restart'); await pickSide('left');
  await check(hasText('.flip','Close one!'),'A wrong guess reveals the correct answer.');

  await route('#mutual/feed');
  await pickSide('right');
  await check(hasText('.mutual-status','You both picked Orange juice'),'Maya agrees on orange juice.');
  await mixClick('partner','TP'); await pickSide('right');
  await check(hasText('.mutual-status','Theo passed'),'Theo has his own taste.');
  await mixClick('partner','MC');
  for (const side of ['right','left','left','left','right']) await pickSide(side);
  await check(`document.querySelectorAll('.mutual-result .mutual-row').length===2 && !document.querySelector('.mutual-row [data-bev=diet]')`,
    'Only mutual picks make the list.');
  await mixClick('list');
  await check(`document.querySelectorAll('#sheet-title-mutual').length===1 && document.querySelectorAll('[role=dialog] .mutual-row').length===2`,
    'Review the shared picks in one labeled dialog.');
  await click('[role=dialog] [data-action=save][data-bev=topo]');
  await click('[data-action=close-sheet]');
  await check(`document.querySelector('.mutual-row [data-action=save][data-bev=topo]').getAttribute('aria-pressed')==='true'`,'Save from the shortlist.');
  await mixClick('reset');
  await check(`${hasText('.mutual-card','Orange juice')} && !document.querySelector('.mutual-result')`,'Restart the menu.');
  await route('#mutual/profile'); await click('[data-action=profile-tab][data-tab=activity]');
  await check(`!document.querySelector('.study-post')`,'The games did not add any posts.');
  await click('[data-action=reset]');
}
async function mixPhotoFile(kind,asset) {
  const selector = '[data-input='+kind+'-file]';
  const doc = await command('DOM.getDocument');
  const {nodeId} = await command('DOM.querySelector',{nodeId:doc.root.nodeId,selector});
  await command('DOM.setFileInputFiles',{nodeId,files:[path.join(root,'assets',asset)]});
  // An import re-renders its own device exactly once when decoding finishes.
  for (let i=0;i<50;i++) {
    if (await evaluate(`document.querySelector('${selector}').files.length===0`)) { await settled(); return; }
    await pause(45);
  }
  throw Error('Timed out opening '+asset+' in '+kind);
}
async function checkMixPhotos() {
  await route('#compare/ticker,pulse/feed');
  await mixClick('period','1W');
  await evaluate(`(()=>{const input=document.querySelector('[data-input=ticker-cursor]');input.value=0;
    input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await check(`${hasText('.ticker-line time','Dec 10')} && ${hasText('.ticker-line b','7.8')} &&
    ${hasText('.ticker .score','8.4')} && ${hasText('.pulse-value strong','8.4')}`,'Only the chart reading moves in Ticker.');
  await mixClick('friend','diet'); await mixClick('period','1M');
  await check(`${hasText('.ticker-top','Diet Coke')} && document.querySelector('[data-input=ticker-cursor]').value==='30'`,
    'Changing story and period resets the chart marker.');

  await route('#parcel/feed');
  await mixClick('to','TP'); await mixClick('photo','topo'); await click('.parcel-change');
  const note = 'Try <b>this</b> & see!';
  await evaluate(`(()=>{const input=document.querySelector('[data-input=parcel-note]');input.value=${JSON.stringify(note)};
    input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await click('.parcel-note [data-action=mix-seal]'); await mixClick('write');
  await check(`${hasText('.parcel-detail','For Theo')} && ${hasText('blockquote',note)} &&
    !document.querySelector('blockquote b') && ${hasText('.parcel-detail .parcel-art','Topo Chico')}`,
    'Photo notes keep the chosen friend, picture and literal text.');
  await click('[role=dialog] [data-action=mix-sent]'); await click('.parcel-out');
  await check(hasText('.parcel-detail','First'),'Review the saved sticker and message.');
  await click('[data-action=close-sheet]');

  await route('#booth/feed');
  await mixClick('frame',1); await mixClick('crop'); await mixClick('paper');
  await check(`document.querySelector('.booth-frame[aria-pressed=true] img').style.transform==='scale(2.1)'`,'Only the selected frame zooms.');
  await mixPhotoFile('booth','Inter-OFL.txt');
  await check(hasText('.booth-message','JPG'),'Recover from an invalid strip image.');
  await mixPhotoFile('booth','matcha-on-the-go.jpg');
  await check(`document.querySelector('.booth-frame[aria-pressed=true] img').naturalWidth===650`,'Replace a frame with a local photo.');
  await mixClick('next'); await mixClick('prev');
  await check(`document.querySelector('.booth-frame[data-choice="1"] img').naturalWidth===650`,'Keep custom frames separated by drink.');
  await mixClick('print'); await waitForControl('[data-action=rank-bucket]');
  await finishSampleRanking('matcha');
  await check(`(() => {
    const img=document.querySelector('.study-post .personal-photo'), canvas=document.createElement('canvas');
    if (img.naturalWidth!==576 || img.naturalHeight<1000 || getComputedStyle(img).objectFit!=='contain') return false;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
    const [r,g,b]=ctx.getImageData(4,4,1,1).data;
    return r>248 && g<210 && b<215;
  })()`,'Print all three frames on rose paper as one posted photo.');
  await route('#loop/feed');
  await check(`!!document.querySelector('.loop-media[data-bev=matcha] .loop-print') &&
    getComputedStyle(document.querySelector('.loop-print')).objectFit==='contain'`,'Loop displays the entire Booth strip.');
  await click('[data-action=reset]');

  await route('#lens/feed');
  await mixClick('match');
  await check(hasText('[role=dialog]','Tea green'),'The green wall matches tea.');
  await mixClick('again');
  // Locate red lettering from the rendered size and CSS cover crop.
  const point = await evaluate(`(()=>{
    const frame=document.querySelector('.lens-camera'), img=frame.querySelector('img');
    frame.scrollIntoView({block:'center'});
    const r=frame.getBoundingClientRect(), k=Math.max(r.width/img.naturalWidth,r.height/img.naturalHeight);
    return {x:r.left+.66*img.naturalWidth*k-(img.naturalWidth*k-r.width)*.68,
      y:r.top+.39*img.naturalHeight*k-(img.naturalHeight*k-r.height)*.5};
  })()`);
  for (const type of ['mousePressed','mouseReleased']) await command('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point});
  await mixClick('match');
  await check(hasText('[role=dialog]','Cola red'),'A different pixel patch suggests cola.');
  await click('[role=dialog] [data-action=mix-history]');
  await check(`document.querySelectorAll('.lens-chip').length===2`,'Both matched colors remain in history.');
  await click('[data-action=mix-view][data-page="1"]');
  await check(hasText('[role=dialog]','Iced matcha'),'Reopen a previous swatch.');
  await mixClick('again');
  await mixPhotoFile('lens','Inter-OFL.txt');
  await check(`!!document.querySelector('.lens-error')`,'Invalid images show an error.');
  await mixPhotoFile('lens','iced-orange.jpg');
  await check(`document.querySelector('.lens-camera img').naturalWidth===780 && !document.querySelector('.lens-error')`,
    'Select a local image without retaining an error.');
  await mixClick('reset'); await mixClick('history'); await mixClick('clear');
  await check(`!document.querySelector('.lens-chip')`,'Clear the sample palette.');
  await mixClick('again');
}

async function checkGatherThemes() {
  const palettes = ['matcha', 'blueberry', 'hibiscus', 'ube', 'midnight', 'chai'];
  const option = id => '.gather-option[data-gather-theme=' + id + ']';
  const themed = (id, screen) => `location.hash==='#gather/${screen}/${id}' &&
    document.querySelector('.live-device .theme-gather').dataset.gatherTheme==='${id}' &&
    document.querySelector('.site-actions .gather-themes').dataset.gatherTheme==='${id}' &&
    !document.querySelector('.gather-theme-dialog')`;
  await route('#gather/feed');
  await check(`document.querySelector('.gather-theme-dialog:modal')?.contains(document.activeElement) &&
    [...document.querySelectorAll('.gather-option strong')].map(e=>e.textContent).join()==='Chai,Matcha,Blueberry,Hibiscus,Ube,Midnight' &&
    !document.querySelector('.gather-option[aria-pressed=true]')`, 'The original Gather link starts with six choices.');
  if (screenshots) await screenShot('gather-themes.png', '.gather-theme-dialog');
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
    if (screenshots && id==='matcha') await screenShot('gather-matcha-feed.png', '.live-device');
    await click('.apps-nav [data-screen=lists]');
    await check(`${themed(id,'lists')} &&
      getComputedStyle(document.querySelector('.apps-nav [aria-current]')).color==='${accent}' &&
      getComputedStyle(document.querySelector('.study-segment')).backgroundColor==='${tint}'`, id + ' carries into Shelves.');
    if (screenshots && id==='matcha') await screenShot('gather-matcha-shelves.png', '.live-device');
    await click('.apps-nav [data-screen=profile]');
    await check(`${themed(id,'profile')} &&
      getComputedStyle(document.querySelector('.signal-list [aria-pressed=true]')).backgroundColor==='${tint}' &&
      getComputedStyle(document.querySelector('.signal-list .score')).color==='${accent}' &&
      getComputedStyle(document.querySelector('.signal-chart [aria-pressed=true] .signal-bar')).backgroundColor!=='${tint}'`,
      id + ' uses the same tint and accent on the ranking screen.');
    if (screenshots && id==='matcha') await screenShot('gather-matcha-you.png', '.live-device');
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
  await check(`window.testThemeLink === 'https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#gather/profile/midnight'`,
    'Copy link shares the chosen screen and palette without sample activity.');
  await evaluate('delete navigator.clipboard; delete window.testThemeLink');
  await click('.apps-nav [data-screen=feed]');
  await check(`document.querySelector('.gather-post [data-action=like]').ariaPressed==='true'`, 'Changing theme keeps sample likes.');
  await click('[data-action=reset]');
  await check(themed('midnight','feed'),'Reset only clears demo activity.');
  await route('#gallery');
  await click('.gallery-hero a[href="#gather/themes"]');
  await check(`location.hash==='#gather/themes' && !!document.querySelector('.gather-theme-dialog:modal')`,
    'The gallery picker link always opens the choices.');
  for (const type of ['keyDown','keyUp']) await command('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await settled();
  await check(`${themed('midnight','feed')} && document.activeElement.matches('.gather-themes')`, 'Escape keeps the color and restores focus.');
  await route('#gather/lists/unknown');
  await click('.gather-theme-dialog [data-dismiss]');
  await check(themed('midnight','lists'),'An unknown theme offers a choice and preserves the requested screen.');
  await route('#compare/gather,signal/profile/ube');
  const signalColor = await evaluate("getComputedStyle(document.querySelector('.theme-signal .signal-bar')).backgroundColor");
  await click('.site-actions .gather-themes');
  await click(option('matcha'));
  await check(`location.hash==='#compare/gather,signal/profile/matcha' &&
    !!document.querySelector('.theme-gather[data-gather-theme=matcha]') &&
    getComputedStyle(document.querySelector('.theme-signal .signal-bar')).backgroundColor==='${signalColor}'`,
    'The theme applies only to Gather in a comparison.');
  await route('#signal/feed');
  await check(`!document.querySelector('[data-gather-theme]')`,'Other prototypes keep their own colors and controls.');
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
  console.log('PASS Gather themes: six palettes on five screens, state, links, keyboard and comparisons.');
}

async function checkGather() {
  await route('#gather/feed');
  await click('[data-action=reset]');
  await check(`[...document.querySelectorAll('.apps-nav button span')].map(el=>el.textContent).join() === 'Feed,Shelves,Rank,Map,You' &&
    document.querySelectorAll('.gather-post').length === 8 && !document.querySelector('[data-action=vote]')`,
    'Gather opens a full stream with a dedicated Shelves tab.');
  for (const [id, screen] of [['loop','feed'], ['club','feed'], ['signal','profile']]) {
    await click(`.notes-link[href="#compare/gather,${id}/${screen}/chai"]`);
    await check(`document.querySelectorAll('.live-device').length === 2 &&
      document.querySelectorAll('${id==='signal'?'.signal-chart':'.gather-stream'}').length === ${id==='signal'?2:1}`,
      'Gather compares the relevant view with ' + id);
    await route('#gather/feed');
  }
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
  await route('#loop/lists');
  await click('[data-action=list-tab][data-tab=saved]');
  await check(`!!document.querySelector('.ranked-list [data-bev=guinness]')`,'A new drink travels with the shared bookmark.');
  await route('#gather/feed');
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
  await route('#gallery');
  await check(`document.querySelectorAll('.direction-card').length===60 && [...document.images].every(i=>i.naturalWidth>0)`,
    'Adding a Gather drink keeps the rest of the gallery usable.');
  await route('#gather/lists'); await click('[data-action=reset]');
  await check(`document.querySelectorAll('.gather-shelf').length===4 &&
    ${hasText('.gather-display [data-bev=guinness] small','8.6')}`, 'Reset restores the shelf and ranking fixtures.');
  console.log('PASS Gather: three source comparisons, friend conversations, story navigation, shelves, custom groups and Signal rankings.');
}

async function checkGatherTouch() {
  await touchStudy('[data-card=gather] .preview-link');
  if (!await evaluate("!!document.querySelector('.gather-theme-dialog[open]')")) await touchStudy('.site-actions .gather-themes');
  await check(`[...document.querySelectorAll('.gather-option')].every(e=>{
    const rect=e.getBoundingClientRect();
    return rect.left>=0 && rect.right<=innerWidth && rect.top>=0 && rect.bottom<=innerHeight;
  }) && document.documentElement.scrollWidth<=innerWidth`,'Every theme fits on the phone.');
  await touchStudy('.gather-option[data-gather-theme=matcha]');
  await touchStudy('.gather-friends [data-choice=EB]');
  await check(`document.querySelector('.gather-tag').dataset.bev==='diet'`, 'Tap a friend on a phone.');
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

async function checkAppFusionTouch(width) {
  await route('#gallery/apps/fusions');
  await check(`document.documentElement.scrollWidth<=innerWidth &&
    document.querySelectorAll('[data-app-mix]').length===16 &&
    document.querySelector('.mix-tabs').scrollWidth<=document.querySelector('.mix-tabs').clientWidth+1`,
    'Mobile app fusion navigation fits.');
  await checkGatherTouch();
  await route('#gallery/apps/fusions');
  await touchStudy('[data-card=rally] .preview-link');
  await touchStudy('[data-action=mix-guess][data-choice="0"]');
  await check(hasText('.rally-status','Solved'),'Tap a story answer.');
  await route('#roam/feed'); await touchStudy('.roam-pin[data-choice=corner]');
  await check(hasText('.roam-open','Corner Store'),'Tap a photo pin.');
  await route('#passport/feed'); await touchStudy('[data-action=mix-shop][data-choice=greenhouse]');
  await check(hasText('.passport .mix-head','1 / 4 stamps'),'Stamp a shop on the small map.');
  await route('#radar/feed'); await touchStudy('[data-action=mix-scan]');
  await check(hasText('.radar-found','Iced matcha'),'Scan for the closest pick.');
  await route('#halfway/feed'); await touchStudy('[data-action=mix-metric][data-choice=total]');
  await check(hasText('.halfway-info','Sunday Coffee'),'Switch walking goals.');
  await route('#bingo/feed'); await touchStudy('.bingo-tile[data-page="0"]');
  await touchStudy('[data-action=mix-reply][data-bev=diet]');
  await check(`!!document.querySelector('.bingo-tile.answered')`,'Reply to a request.');
  await route('#climb/feed'); await touchStudy('.climb-point[data-choice="6"]');
  await check(hasText('.climb .mix-head','10 XP'),'Select a high point.');
  await route('#parcel/feed'); await touchStudy('.parcel-change');
  await check(`!!document.querySelector('.parcel-seal svg') && !document.querySelector('.parcel-seal polygon')`,'Tap the sticker.');
  await route('#booth/feed'); await touchStudy('.booth-frame[data-choice="2"]'); await touchStudy('[data-action=mix-crop]');
  await check(`document.querySelector('.booth-frame[aria-pressed=true] img').style.transform==='scale(1)'`,'Reframe one picture.');
  await route('#ticker/feed'); await touchStudy('[data-input=ticker-cursor]',true);
  await check(`document.querySelector('[data-input=ticker-cursor]').valueAsNumber<3`,'Drag along a photo chart.');
  await route('#lens/feed'); await touchStudy('.lens-camera',true);
  await check(`parseFloat(document.querySelector('.lens-ring').style.left)<8`,'Drag the reticle across a photo.');
  for (const [id,result] of [
    ['blend','.blend-entry .filled'],['duet','.duet-bracket .through'],['flip','.flip-reveal'],['mutual','.mutual-card'],
  ]) {
    await route('#'+id+'/feed');
    await touchStudy('[data-swipe]',true);
    await check(`!!document.querySelector('${result}') && !document.querySelector('[role=dialog]')`,
      id+' accepts a left swipe without opening an unrelated control.');
  }
  await check(hasText('.mutual-card','Diet Coke'),'Swipe past exactly one drink.');
  await route('#duet/feed');
  await check(`document.querySelectorAll('.duet-bracket .through').length===1 && ${hasText('.duet-split','Topo Chico')}`,
    'A swipe across two photo buttons advances only once.');
  await touchStudy('.duet-half[data-side=right]');
  await check(`${hasText('.duet-split','Diet Coke')} && ${hasText('.duet-split','Topo Chico')}`,'Tap and swipe combine in one bracket.');
  await touchStudy('[data-action=reset]');
  console.log(`PASS ${width}px: touch interactions for all 16 app fusions.`);
}

async function checkAppsTouch(width) {
  await route('#gallery/apps/originals');
  await check(`document.documentElement.scrollWidth <= innerWidth &&
    document.querySelector('.collection-switch').scrollWidth <= document.querySelector('.collection-switch').clientWidth + 1 &&
    document.querySelectorAll('.direction-card').length === 8`, 'The app gallery fits on a phone.');
  await touchStudy('[data-card=crush] .preview-link');
  const swipe = async dx => {
    const {x,y} = await evaluate(`(() => {
      const hero = document.querySelector('.crush-hero');
      hero.scrollIntoView({block:'center'});
      const rect = hero.getBoundingClientRect();
      return {x:rect.left + rect.width/2,y:rect.top + rect.height/2};
    })()`);
    const send = (type, left) => command('Input.dispatchTouchEvent', {
      type, touchPoints:type === 'touchEnd' ? [] : [{x:left,y}],
    });
    await send('touchStart',x);
    for (let i = 1; i <= 6; i++) await send('touchMove',x+dx*i/6);
    await send('touchEnd');
    await settled();
  };
  await swipe(32);
  await check(`document.querySelector('.crush-card').dataset.bev === 'orange'`, 'A small movement leaves the current drink alone.');
  await swipe(113);
  await check(`document.querySelector('.crush-card').dataset.bev === 'diet'`, 'Swipe right to save.');
  await swipe(-113);
  await check(`document.querySelector('.crush-card').dataset.bev === 'matcha'`, 'Swipe left to pass.');
  await touchStudy('.apps-nav [data-action=study-saved]');
  await check(`!!document.querySelector('.lib-open[data-bev=orange]') && !document.querySelector('.lib-open[data-bev=diet]')`,
    'Touch saves only the right swipe.');
  await route('#loop/feed');
  await touchStudy('.loop-strip [data-id=MC]');
  await touchStudy('.loop-step[data-control=arrow]');
  await check(`document.querySelector('.loop-story').dataset.bev === 'orange'`, 'Tap through stories.');
  await route('#detour/feed');
  await touchStudy('.detour-pin[data-venue=greenhouse]');
  await touchStudy('[data-action=detour-preview]');
  await check(`document.querySelector('.walk-cue h2').textContent.includes('Elm')`, 'Tap a nearby shop to preview the walk.');
  await route('#echo/feed');
  await touchStudy('[data-mood=Bold]');
  await touchStudy('.echo-button');
  await check(`document.querySelector('.echo-result').dataset.bev === 'coldBrew'`, 'Tap the drop after selecting Bold.');
  await route('#pulse/feed');
  await touchStudy('.pulse-plot input',true);
  await check(`document.querySelector('.pulse-plot input').value === '0' &&
    document.querySelector('.pulse-change span').textContent === document.querySelector('.pulse-dates span').textContent`,
    'Scrub to the start of the rating history.');
  await route('#flash/feed');
  const sticker = await evaluate(`(() => {
    const el = document.querySelector('.flash-sticker');
    el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2};
  })()`);
  await command('Input.dispatchTouchEvent',{type:'touchStart', touchPoints:[sticker]});
  await command('Input.dispatchTouchEvent',{type:'touchMove', touchPoints:[{x:sticker.x+60,y:sticker.y+82}]});
  await command('Input.dispatchTouchEvent',{type:'touchEnd', touchPoints:[]});
  await pause(100);
  await check(`(() => {
    const style = document.querySelector('.flash-sticker').style;
    return parseFloat(style.left)>18 && parseFloat(style.left)<30 && parseFloat(style.top)>28;
  })()`, 'Drag the sticker directly without triggering the tap shortcut.');
  await touchStudy('.flash-shutter');
  await waitForControl('.flash-review');
  await touchStudy('[data-action=flash-rank]');
  await check(`document.querySelector('.rank-hero .bev-art').alt.includes('Diet Coke')`, 'Capture and rate a soda on a phone.');
  await route('#rounds/feed');
  await touchStudy('.rounds-shortcuts [data-id=NB]');
  await check(`document.querySelector('[name=recipient]').value === 'NB'`, 'The friend shortcut sets the recipient.');
  await route('#quest/feed');
  await touchStudy('.quest-launch');
  await touchStudy('.quest-answers [data-bev=topo]');
  await touchStudy('[data-action=quest-claim]');
  await check(`document.querySelector('.quest-stone.current').dataset.page === '1'`, 'Play a full lesson by touch.');
  await touchStudy('[data-action=reset]');
  console.log(`PASS ${width}px: touch interactions for all eight app studies.`);
}

// Mobile emulation exercises the native range input with a finger, including
// its competition with the surrounding phone's vertical scrolling.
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
async function checkLatestTouch() {
  await command('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  for (const width of [320, 390, 430]) {
    await command('Emulation.setDeviceMetricsOverride', {
      width, height: width === 320 ? 660 : 844, deviceScaleFactor: 2, mobile: true,
    });
    await route('#gallery/latest');
    await check('document.documentElement.scrollWidth <= innerWidth', 'The touch gallery must fit.');
    await touchStudy('[data-card=roundtable] .preview-link');
    await touchStudy('.round-seat[data-post=nina-topo]');
    await check(`document.querySelector('.round-center').dataset.bev === 'topo'`, 'Tap Nina’s seat.');
    await touchStudy('[data-room=coffee]');
    await check(`document.querySelector('.round-center').dataset.bev === 'coldBrew'`, 'Switch rooms by touch.');
    await route('#dial/feed');
    await touchStudy('.dial input', true);
    await check(`document.querySelector('.dial input').value === '0' &&
      document.querySelector('.dial-sleeve').dataset.bev === 'coldBrew'`, 'Tune the dial with a finger.');
    await route('#pour/feed');
    await touchStudy('.pour-options [data-control=ice][data-choice="0"]');
    await check(`!document.querySelector('.pour-glass rect')`, 'Tap to remove ice.');
    await route('#pour-everyday/feed');
    const fitsPour = `document.querySelector('.app-content').scrollHeight <= document.querySelector('.app-content').clientHeight + 1`;
    await check(fitsPour, 'The entire quick ranking should fit without scrolling.');
    await touchStudy('.everyday-serving [data-choice=fountain]');
    await touchStudy('.everyday-reactions [data-bucket=loved]');
    await check(`!!document.querySelector('.comparison-choice[data-choice=diet]')`, 'Tap a reaction on a fountain soda.');
    await touchStudy('[data-action=close-sheet]');
    await touchStudy('.everyday-shelf [data-bev=oat]');
    await touchStudy('[data-action=everyday-customize]');
    await touchStudy('.everyday [data-control=ice][data-choice="0"]');
    await check(fitsPour + ` && !document.querySelector('.pour-glass rect')`, 'All café controls should fit and work by touch.');
    await touchStudy('.everyday .pour-submit');
    await check(fitsPour + ` && document.querySelector('.everyday-custom span').textContent === 'No ice.'`, 'Return to quick ranking.');
    await route('#junction/feed');
    await touchStudy('.junction-stop[data-bev=poppi]');
    await check(`document.querySelector('.junction-drink [data-action=detail]').dataset.bev === 'poppi'`, 'Tap a transfer station.');
    await route('#bloom/feed');
    await touchStudy('.garden-plant[data-bev=horchata]');
    await check(`document.querySelector('.bloom-pick [data-action=detail]').dataset.bev === 'horchata'`, 'Tap a closed bud.');
    await route('#postcard/feed');
    await touchStudy('.mail-card');
    await check(`document.querySelector('.mail-message').textContent.includes('afternoon ritual')`, 'Tap to flip a postcard.');
    await touchStudy('[data-action=reset]');
    console.log(`PASS ${width}px: touch controls for Collection 04 and Pour Everyday.`);
    await checkAppsTouch(width);
    await checkAppFusionTouch(width);
  }
  await command('Emulation.setTouchEmulationEnabled', { enabled: false });
  await command('Emulation.setDeviceMetricsOverride', { width: 320, height: 844, deviceScaleFactor: 1, mobile: false });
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
  await check(`document.querySelector('.preview-link').href === location.href + '#gather/feed'`,
    'Thumbnails must stay in the preview when HTMLPreview adds a raw GitHub base.');
  await check(`document.querySelectorAll('.direction-card [data-action=vote]').length === 30 &&
    [...document.querySelectorAll('.direction-card')].every(card => ['latest','apps'].includes(card.dataset.batch)
      ? !card.querySelector('[data-action=vote]') : card.querySelector('[data-action=vote]')?.dataset.id === card.dataset.card) &&
    document.querySelector('.gallery-poll').textContent.includes('01–30')`,
    'Only choices on the existing ballot should show a vote action.');
  await check(`!document.querySelector('iframe') && document.querySelector('.gallery-poll').textContent.includes('No sign-in')`,
    'Browsing designs must not contact the poll or require a login.');
  await click('.site-actions [data-action=vote]');
  // The first Web Lock is acquired asynchronously, after the gallery images settle.
  for (let i = 0; i < 40 && !await evaluate("!!document.querySelector('dialog iframe')"); i++) await pause(50);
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

  const cards = await evaluate(`[...document.querySelectorAll('[data-card]:has([data-action=vote])')].map(card => ({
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
  console.log('PASS anonymous voting, all 30 choices, concurrent tabs, results links, fallback and keyboard navigation.');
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
  assert.equal(html.match(/type="radio" name="choice"/g)?.length, 30);
  assert.match(html, /id="peekBtn"/);
  assert.match(html, /id="changeBtn"/);
  await command('Page.removeScriptToEvaluateOnNewDocument', { identifier: stub });
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
  await pause(200); await settled();
  const choices = await evaluate(`[...document.querySelectorAll('[data-card]:has([data-action=vote])')].map(card =>
    card.dataset.number + ' · ' + card.querySelector('h3').textContent).sort()`);
  assert.deepEqual([...html.matchAll(/<span class="poll-opt-text">([^<]+)<\/span>/g)].map(m => m[1]), choices);
  await click('[data-card=quiet] [data-action=vote]');
  for (let i = 0; i < 80 && await evaluate("!!document.querySelector('.ballot-panel [role=status]')"); i++) await pause(200);
  await check(`document.querySelector('.ballot iframe')?.src === '${ballot}' &&
    !document.querySelector('.ballot-panel [role=status]')`, 'The guest poll should finish loading.');
  if (screenshots) await screenShot('voting.png', '.ballot');
  await click('[data-close]');
  assert.deepEqual(errors, []);
  console.log('PASS shared single-choice ballot matches all 30 eligible designs. No votes submitted.');
}
async function screenShot(file, selector) {
  await settled();
  await evaluate(`document.querySelectorAll('#toast,.skip-link').forEach(e => e.style.setProperty('visibility','hidden'))`);
  await pause(280);
  const rect = selector ? await evaluate(`(() => { const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}; })()`) : null;
  const result = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, ...(rect ? { clip: rect } : {}) });
  await writeFile(path.join(previewDir, file), Buffer.from(result.data, 'base64'));
  await evaluate(`document.querySelectorAll('#toast,.skip-link').forEach(e => e.style.removeProperty('visibility'))`);
}
async function makeTriptych(name, files) {
  const shots = await Promise.all(files.map(async name => {
    const data = await readFile(path.join(previewDir, name));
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
async function makeOverview(directions, output = 'overview.png', collection = '01') {
  await command('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
  await pause(100); await settled();
  await route('#gallery');
  const descriptions = await evaluate(`Object.fromEntries([...document.querySelectorAll('.direction-card')].map(c => [c.dataset.card, {number:c.dataset.number,name:c.querySelector('h3').textContent,tagline:c.querySelector('.latest-name small')?.textContent || c.querySelector('.source-pair')?.innerText.replace(/\\s*×\\s*/, ' × ') || c.querySelector('.card-copy p').textContent,color:c.querySelector('.preview-stage').style.getPropertyValue('--stage')}]))`);
  const font = (await readFile(path.join(root, 'assets/inter-latin.woff2'))).toString('base64');
  const cards = [];
  for (const id of directions) {
    const d = descriptions[id];
    const file = `${d.number}-${id}.png`;
    const data = (await readFile(path.join(previewDir, file))).toString('base64');
    cards.push(`<article><div class="picture" style="background:${d.color}"><img src="data:image/png;base64,${data}"></div><h2><span>${d.number}</span>${d.name}</h2><p>${d.tagline}</p></article>`);
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:400 800}*{box-sizing:border-box}body{margin:0;background:#f5f4f0;color:#283126;font-family:Inter,sans-serif;padding:48px;width:1800px}header{display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid #ccd5c4;padding-bottom:26px;margin-bottom:30px}header h1{font-size:42px;font-weight:500;letter-spacing:-1.9px;margin:0}header p{font-size:12px;color:#65755a;line-height:1.8;margin:0}header small{font-size:10px;letter-spacing:2px;display:block;margin-bottom:13px}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:30px 22px}.picture{padding:17px;border-radius:10px;display:flex;justify-content:center}.picture img{width:269px;height:583px;object-fit:contain}h2{font-weight:500;font-size:22px;letter-spacing:-.6px;margin:15px 0 7px;display:flex;align-items:center;gap:12px}h2 span{font-size:11px;letter-spacing:0;color:#7a836f}article p{font-size:10px;color:#626f59;margin:0}footer{font-size:10px;color:#65755a;border-top:1px solid #ccd5c4;margin-top:32px;padding-top:20px;display:flex;justify-content:space-between}</style></head><body><header><div><small>BEVI / UI EXPLORATIONS</small><h1>Ten directions. One good taste.</h1></div><p>10 visual directions · 5 core screens each · Clickable ranking flows<br>Same fictional people and sample content, different ways to feel like Bevi.</p></header><div class="grid">${cards.join('')}</div><footer><span>Open the interactive gallery from the branch README to explore and compare.</span><span>prototype/bevi-ui-explorations · Design studies / 01</span></footer></body></html>`;
  const file = path.join(profile, 'overview.html');
  const edition = collection === '05-fusions'
    ? html.replace('Ten directions. One good taste.', 'Everyday apps, remixed.')
      .replace('10 visual directions', '15 app fusions')
      .replace('Same fictional people and sample content, different ways to feel like Bevi.', 'Each pair takes a different approach to discovering, ranking and sharing drinks.')
      .replace('Design studies / 01', 'Everyday apps / Designs 45–59')
      .replace('font-size:10px;color:#626f59', 'font-size:15px;color:#475440')
      .replace('font-size:11px;letter-spacing:0', 'font-size:14px;letter-spacing:0')
    : collection === '05'
    ? html.replace('Ten directions. One good taste.', 'Eight ways into Bevi.')
      .replace('10 visual directions', '8 app-inspired designs')
      .replace('Same fictional people and sample content, different ways to feel like Bevi.', 'Tap a story, preview a walk or swipe a drink into your list.')
      .replace('Design studies / 01', 'Design studies / 05')
      .replace('width:1800px', 'width:1580px').replace('repeat(5,1fr)', 'repeat(4,1fr)')
      .replace('width:269px;height:583px', 'width:312px;height:676px').replace('font-size:10px;color:#626f59', 'font-size:14px;color:#475440')
    : collection === '04'
    ? html.replace('Ten directions. One good taste.', 'Five originals and a fusion.')
      .replace('10 visual directions', '6 new designs')
      .replace('Same fictional people and sample content, different ways to feel like Bevi.', 'Explore the latest six, including Commons × Orbit at the Roundtable.')
      .replace('Design studies / 01', 'Design studies / 04')
      .replace('width:1800px', 'width:1290px').replace('repeat(5,1fr)', 'repeat(3,1fr)')
      .replace('width:269px;height:583px', 'width:326px;height:707px').replace('font-size:10px;color:#626f59', 'font-size:14px;color:#475440')
    : collection === '03'
    ? html.replace('Ten directions. One good taste.', 'Fusion. Ten new pairings.')
      .replace('10 visual directions', '10 fusions')
      .replace('Same fictional people and sample content, different ways to feel like Bevi.', 'Each combines a visual style and a home interaction. Compare it with either original.')
      .replace('Design studies / 01', 'Design studies / 03')
    : collection === '02' ? html.replace('Ten directions. One good taste.', 'Ten new ways into Bevi.').replace('10 visual directions', '10 interaction studies').replace('Design studies / 01', 'Design studies / 02') : html;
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
  await check('document.querySelectorAll(".direction-card").length === 60 && new Set([...document.querySelectorAll("[data-card]")].map(c=>c.dataset.card)).size === 60', 'Gallery must show each of the 60 directions once.');
  await check('document.querySelector(".direction-card").dataset.card === "gather"', 'The new collection must appear first.');
  await check('[...document.images].every(i => i.complete && i.naturalWidth > 0)', 'Every embedded image should load.');
  if (screenshots) { await mkdir(previewDir, { recursive: true }); await screenShot('gallery.png'); }
  const ballotStub = await checkVoting();
  await checkFusions();
  await checkLatest();
  await checkEveryday();
  await checkApps();
  await checkAppFusions();
  await checkGatherThemes();
  await checkGather();

  const originalDirections = ['quiet', 'field', 'journal', 'index', 'studio', 'afterhours', 'pebble', 'cobalt', 'social', 'focus'];
  const newDirections = ['cabinet', 'orbit', 'daybook', 'flight', 'palette', 'atlas', 'commons', 'dispatch', 'mosaic', 'meter'];
  const directions = [...originalDirections, ...newDirections, ...fusionDirections, ...latestDirections, ...appViews, 'pour-everyday'];
  const screens = ['feed', 'lists', 'discover', 'map', 'profile'];
  for (const [index, id] of directions.entries()) {
    for (const screen of screens) {
      await route(`#${id}/${screen}`);
      await check(`document.querySelector('.live-device')?.dataset.direction === '${id}' && document.querySelector('.app-content').getAttribute('aria-label').endsWith('${screen} screen')`, `${id}/${screen} must render.`);
      await check('document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".app-content")].every(e => e.scrollWidth <= e.clientWidth + 1)', `${id}/${screen} must fit horizontally.`);
      if (screen === 'lists' || screen === 'discover') await check('[...document.querySelectorAll(".category-chips button")].every(e => e.scrollWidth <= e.clientWidth + 1)', `${id}/${screen}: category labels must not overlap.`);
      if (screenshots && screen === 'feed') await screenShot(`${id === 'pour-everyday' ? '31b' : String(index + 1).padStart(2, '0')}-${id}.png`, '.live-device');
      if (screenshots && id === 'gather' && ['lists','profile'].includes(screen)) await screenShot(screen === 'lists' ? 'gather-shelves.png' : 'gather-you.png', '.live-device');
      if (screenshots && id === 'quiet' && screen !== 'feed') await screenShot(`quiet-${screen}.png`, '.live-device');
      if (screenshots && id === 'cabinet' && screen !== 'feed') await screenShot(`cabinet-${screen}.png`, '.live-device');
    }
    await route(`#${id}/feed`);
    if (!originalDirections.includes(id)) {
      await check('!!document.querySelector(".study-nav") && !document.querySelector(".bottom-nav")', `${id}: new studies must have their own navigation.`);
      await click('.live-device [data-action="study-menu"]');
      await check('document.querySelectorAll(".study-menu-item[data-screen]").length === 5 && !!document.activeElement.closest("[role=dialog]")', `${id}: the menu must expose all five screens and receive focus.`);
      await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab' });
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' });
      await check('!!document.activeElement.closest("[role=dialog]") && document.querySelector(".app-content").inert', `${id}: focus must remain in the menu while the background is inert.`);
      await click('.study-menu-item[data-screen="discover"]');
      await check(`location.hash === '#${id}/discover${id === 'gather' ? '/chai' : ''}' && !document.querySelector('[role=dialog]')`, `${id}: menu navigation must open the selected route.`);
      await route(`#${id}/feed`);
    }
    await click('.live-device [data-action="like"]');
    await check('document.querySelector(".live-device [data-action=like]").getAttribute("aria-pressed") === "true"', `${id}: like must toggle.`);
    if (id === 'bloom') await click('.garden-plant[data-bev=matcha]');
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
    if (['quiet', 'cabinet', 'frame', 'postcard'].includes(id)) {
      const doc = await command('DOM.getDocument');
      const input = await command('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-input="photo"]' });
      await command('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [path.join(root, 'assets/iced-coffee.jpg')] });
      await settled();
      await check('!!document.querySelector(".photo-picker > img")', `${id}: a local image file must populate the post photo.`);
    }
    const samplePhoto = id === 'pour-everyday' || appViews.includes(id) ? 'coffeePhoto' : 'matchaPhoto';
    await click(`[data-action="sample-photo"][data-photo="${samplePhoto}"]`);
    if (id === 'quiet') await click('[data-action="sample-photo"][data-photo="coffeePhoto"]');
    await evaluate(`(() => { const e=document.querySelector('[data-input=caption]'); e.value='A new little favorite.'; e.dispatchEvent(new Event('input',{bubbles:true})); })()`);
    if (screenshots && id === 'quiet') await screenShot('ranking-photo.png', '.live-device');
    await click('[data-action="rank-submit"]');
    await check('document.querySelector("[role=dialog]").textContent.includes("Consider it Bev’d")', `${id}: ranking must reach success.`);
    await click('[data-action="rank-done"]');
    await check('document.querySelector(".app-content").textContent.includes("A new little favorite.")', `${id}: ranking must create a post.`);
    await check('!!document.querySelector(".live-device .personal-photo[alt^=Alex]")', `${id}: post must use the selected photo.`);
    if (id === 'gather') {
      await click('.site-actions .gather-themes');
      await click('.gather-option[data-gather-theme=midnight]');
      await check(`location.hash==='#gather/profile/midnight' && !!document.querySelector('.personal-photo[alt^=Alex]') &&
        ${hasText('.app-content','A new little favorite.')}`,'Changing theme keeps the new post, caption and photo.');
    }
    if (fusionDirections.includes(id) || latestViews.includes(id) || appViews.includes(id)) {
      await check(`!!document.querySelector('.study-post .drink-mark .bev-art + .score')`,
        `${id}: the posted photo should keep its illustrated score.`);
      if (['halo', 'frame', 'brief'].includes(id)) {
        await route(`#${id}/feed`);
        await check(`!!document.querySelector('.app-content .personal-photo[alt^=Alex]') &&
          document.querySelector('.caption').textContent === 'A new little favorite.'`,
          `${id}: new posts should appear first on the home screen.`);
      }
    }
    await route(`#${id}/profile`);
    await check(`document.querySelector(".profile-stats strong").textContent === "${id === 'gather' ? 10 : 48}"`, `${id}: re-ranking an existing Bev must not increase the unique Bev count.`);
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
  await check('document.querySelectorAll(".direction-card").length === 16 && ["afterhours", "flight", "commons", "nightcap", "frame", "dial", "roundtable", "echo", "pulse", "flash", "blend", "ticker", "radar", "booth", "flip", "lens"].every(id => document.querySelector(`[data-card="${id}"]`))', 'Gallery dark filter must include all collections.');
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
        if ((screen === 'feed' && fusionDirections.includes(id)) || latestViews.includes(id) || appViews.includes(id)) {
          await check(`[...document.querySelectorAll('.fusion-ui button, .latest-ui button, .apps-ui button')].every(b =>
            b.offsetHeight >= 44 && b.offsetWidth >= 44 && b.getAttribute('aria-label'))`, `${width}px ${id}/${screen}: controls need full tap targets and labels.`);
        }
      }
    }
    await route('#gallery/latest');
    await check(`document.documentElement.scrollWidth <= innerWidth &&
      document.querySelectorAll('.direction-card').length === 6 &&
      document.querySelector('[data-card=pour] .preview-stage').getBoundingClientRect().top < innerHeight * .55 &&
      document.querySelector('.collection-switch').scrollWidth <= document.querySelector('.collection-switch').clientWidth + 1`,
      `${width}px: Collection 04 should show all six filters and start the first preview above the fold.`);
    await click('[data-card=roundtable] .preview-link');
    await click('[data-action=reset]');
    await check(`document.querySelector('.round-compose').getBoundingClientRect().bottom <=
      document.querySelector('.latest-nav').getBoundingClientRect().top &&
      document.querySelectorAll('.round-seat').length === 4`, 'All four seats and reply controls should fit on a phone.');
    if (screenshots && width === 390) await screenShot('mobile-roundtable.png');
    await click('.round-compose');
    const longReply = 'I saved this for next time. '.repeat(8).trim();
    await addSampleReply(longReply);
    await check(`document.querySelector('.round-reply').scrollWidth > document.querySelector('.round-reply').clientWidth &&
      document.querySelector('.round-compose').getBoundingClientRect().bottom <= document.querySelector('.latest-nav').getBoundingClientRect().top`,
      'A long reply should leave the conversation controls visible.');
    await click('.round-compose');
    await check(`document.querySelector('.comment-list').textContent.includes(${JSON.stringify(longReply)})`, 'The thread should show the entire reply.');
    await click('[data-action=close-sheet]');
    await click('.round-seat[data-post=theo-matcha]');
    await check(`document.querySelector('.round-center .score').textContent === '8.8'`,
      'The selected orbiting seat should work at phone widths.');
    await click('[data-action=reset]');
    await route('#gallery/fusion');
    await check(`document.documentElement.scrollWidth <= innerWidth &&
      document.querySelectorAll('.direction-card').length === 11 &&
      document.querySelector('[data-card=roundtable] .preview-stage').getBoundingClientRect().top < innerHeight * .65`,
      `${width}px: the Fusion gallery should show its first design without scrolling.`);
    await click('[data-card=halo] .preview-link');
    await check(`document.querySelector('.halo .post-actions').getBoundingClientRect().bottom <=
      document.querySelector('.fusion-nav').getBoundingClientRect().top`, 'Halo actions should fit on the first phone screen.');
    if (screenshots && width === 390) await screenShot('mobile-fusion.png');
    await route('#compare/orbit,halo/feed');
    await click('.halo-node[data-page="2"]');
    await check(`document.querySelector('.compare-scroll').scrollLeft > 0 &&
      document.querySelector('.compare-column:last-child .live-device').getBoundingClientRect().right <= innerWidth + 1 &&
      document.querySelector('.halo .score').textContent === '8.4'`, 'Keep the right-hand phone visible after changing a comparison.');
    await route('#gallery/new');
    await check('document.documentElement.scrollWidth <= innerWidth && document.querySelectorAll(".direction-card").length === 10', `${width}px: the new gallery must fit.`);
    await click('[data-card=cabinet] [data-action=vote]');
    await check(`document.querySelector('.ballot:modal').scrollWidth <= document.querySelector('.ballot').clientWidth &&
      document.querySelector('#ballot-hint strong').textContent === '11 · Cabinet' &&
      document.querySelector('[data-close]').clientHeight >= 44 && document.querySelector('.ballot iframe').clientHeight >= 300`,
      `${width}px: voting must fit with a full-size action.`);
    await click('[data-close]');
    console.log(`PASS ${width}px: all ${directions.length * screens.length} screen layouts fit.`);
    if (screenshots && width === 390) { await route('#mosaic/feed'); await screenShot('mobile-new.png'); }
  }
  await checkLatestTouch();
  await route('#quiet/feed');
  if (screenshots) await screenShot('mobile.png');
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await click('.nav-rank');
  await check('getComputedStyle(document.querySelector(".app-sheet")).animationName === "none"', 'Reduced-motion preference must disable sheet animation.');
  await route('#postcard/feed');
  await click('.mail-turn');
  await check(`!!document.querySelector('.mail-back') && !document.querySelector('.mail-card').getAnimations().length`,
    'Reduced motion should turn the card over without animation.');
  assert.deepEqual(errors, [], `No browser exceptions expected: ${errors.join('\n')}`);
  assert.deepEqual(requests.filter(url => /^https?:/i.test(url)), [], 'The standalone artifact must make no network requests.');
  if (screenshots) {
    await makeTriptych('pour-everyday', ['31b-pour-everyday.png', 'pour-everyday-ice.png', 'pour-everyday-latte.png']);
    await makeTriptych('gather', ['60-gather.png', 'gather-shelves.png', 'gather-you.png']);
    await makeTriptych('gather-matcha', ['gather-matcha-feed.png', 'gather-matcha-shelves.png', 'gather-matcha-you.png']);
    await makeOverview(originalDirections);
    await makeOverview(newDirections, 'overview-new.png', '02');
    await makeOverview(fusionDirections, 'overview-fusion.png', '03');
    await makeOverview(latestDirections, 'overview-latest.png', '04');
    await makeOverview(appDirections, 'overview-apps.png', '05');
    await makeOverview(mixDirections, 'overview-app-fusions.png', '05-fusions');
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
