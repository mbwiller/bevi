// Review controls live outside the phone. Only the screen and palette are shareable.
const previewURL = 'https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/gather/design/prototypes/gather/index.html';
const galleryURL = 'https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html#gallery';
const handoffURL = 'https://github.com/mbwiller/bevi/tree/prototype/gather/design/prototypes/gather#agent-handoff';
const root = document.getElementById('root');
document.querySelector('base[href^="https://raw.githubusercontent.com/"]')?.remove();
let postSequence = 0;

function routeHash(route) {
  return '#gather/' + route.screen + '/' + gatherPalette().id;
}
function setScreen(screen) {
  state.sheet = null;
  state.focusReturn = null;
  const hash = routeHash({screen});
  if (location.hash === hash) render({preserveScroll:false});
  else location.hash = hash;
}
function showRoute() {
  document.querySelector('.gather-theme-dialog')?.remove();
  state.sheet = null;
  state.focusReturn = null;
  const [id, requested, themeId] = location.hash.slice(1).split('/');
  const screen = id === 'gather' && screens.some(s => s.id === requested) ? requested : 'feed';
  state.route = {screen};
  const theme = id === 'gather' && gatherThemes.find(option => option.id === themeId);
  if (theme) chosenGatherTheme = theme;
  render({preserveScroll:false});
  if (!theme || requested === 'themes') openGatherThemes();
}
function workbench() {
  const {screen} = state.route;
  const active = gatherPalette();
  return `<div class="review" data-gather-theme="${active.id}">
    <header class="site-header">
      <a href="#gather/themes" aria-label="Choose a Gather theme" class="gather-kicker"><b>bevi</b> Gather</a>
      <div class="site-actions">
        ${gatherThemeButton()}
        ${action('reset','Reset','Reset sample activity','','site-button subtle')}
        ${action('copy-link',icon('copy')+' Copy link','Copy the link to this screen and theme','','site-button')}
      </div>
    </header>
    <main id="main-content" tabindex="-1">
      <aside class="review-notes" aria-label="Prototype controls">
        <div class="eyebrow">Interactive prototype</div>
        <h1>Gather</h1>
        <p>See what friends are drinking, arrange your shelves and compare your favorites.</p>
        <nav aria-label="Preview screens">
          ${screens.map(s => action('screen',icon(s.icon)+s.label+icon('chevron'),'Show '+s.label,
            `data-screen="${s.id}" aria-pressed="${s.id===screen}"`,'review-tab')).join('')}
        </nav>
        <div class="eyebrow">Color theme</div>
        ${gatherThemeButton(true)}
        <p class="review-fine">Sample drinks and scores. Photos and posts stay in this tab and clear when you reload.</p>
      </aside>
      <div class="stage">${device(screen)}</div>
    </main>
    <footer><span>Bevi · Design 60</span>
      <a href="${handoffURL}" target="_blank" rel="noopener noreferrer">Handoff ${icon('arrow')}</a>
      <a href="${galleryURL}" target="_blank" rel="noopener noreferrer">All designs ${icon('arrow')}</a>
    </footer>
  </div>`;
}

function focusDescriptor(element = document.activeElement) {
  if (!element || element === document.body) return null;
  const direction = element.closest('[data-direction]')?.dataset.direction;
  const fields = ['action', 'input', 'select', 'bev', 'post', 'screen', 'tab', 'category', 'choice', 'bucket', 'photo', 'id', 'side', 'shelf', 'day', 'mood', 'room', 'page', 'venue', 'choiceId', 'control'];
  const attrs = fields.filter(key => element.dataset?.[key] !== undefined).map(key => `[data-${key}="${CSS.escape(element.dataset[key])}"]`).join('');
  return attrs ? { direction, selector: attrs, start: element.selectionStart, end: element.selectionEnd } : null;
}
function restoreFocus(descriptor) {
  if (!descriptor) return;
  const scope = descriptor.direction ? root.querySelector(`.live-device[data-direction="${descriptor.direction}"]`) : root;
  const element = scope?.querySelector(descriptor.selector);
  if (!element || element.closest('[inert]')) return;
  element.focus({ preventScroll: true });
  if (typeof descriptor.start === 'number' && element.setSelectionRange) {
    try { element.setSelectionRange(descriptor.start, descriptor.end); } catch { /* Not all input types have selections. */ }
  }
}
function isolateDialog() {
  document.querySelectorAll('[data-dialog-inert]').forEach(el => { el.inert = false; delete el.dataset.dialogInert; });
  const dialog = root.querySelector('[role="dialog"]');
  if (!dialog) return;
  let child = dialog;
  while (child.parentElement && child.parentElement !== document.body) {
    for (const sibling of child.parentElement.children) {
      if (sibling !== child && !sibling.inert && sibling.tagName !== 'SCRIPT' && sibling.tagName !== 'STYLE') { sibling.inert = true; sibling.dataset.dialogInert = ''; }
    }
    child = child.parentElement;
  }
}
function render({preserveScroll=true, focusSheet=false, focus=null}={}) {
  const current = focus || focusDescriptor();
  const top = root.querySelector('.app-content')?.scrollTop || 0;
  const sheetTop = root.querySelector('.sheet-body')?.scrollTop || 0;
  const pageScroll = window.scrollY;
  root.innerHTML = workbench();
  const screen = screens.find(s => s.id === state.route.screen);
  document.title = `Gather · ${screen.label} · ${gatherPalette().name} — Bevi`;
  if (preserveScroll) root.querySelector('.app-content').scrollTop = top;
  isolateDialog();
  if (focusSheet) root.querySelector('[role="dialog"]')?.focus({preventScroll:true});
  else restoreFocus(current);
  const body = root.querySelector('.sheet-body');
  if (body && !focusSheet) body.scrollTop = sheetTop;
  window.scrollTo(0, preserveScroll ? pageScroll : 0);
}
function toast(message) {
  const node = document.getElementById('toast');
  node.textContent = message;
  node.classList.add('visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => node.classList.remove('visible'), 2800);
}
function openSheet(direction, kind, props = {}) {
  if (!state.sheet) state.focusReturn = focusDescriptor();
  state.sheet = { direction, kind, ...props };
  render({ focusSheet: true });
}
function closeSheet() {
  state.sheet = null;
  render({ focus: state.focusReturn });
  state.focusReturn = null;
}
function stepTo(step, props = {}) {
  Object.assign(state.sheet, { step, ...props });
  render({ focusSheet: true });
}
function resetDemo() {
  state.saved = new Set(['poppi', 'horchata']); state.likes.clear(); state.posts = [];
  state.comments = {}; state.ranking = {}; state.views = {}; state.sheet = null;
  render({ preserveScroll: false });
  toast('Sample activity reset. A fresh start.');
}
async function copyViewLink() {
  const link = previewURL + routeHash(state.route);
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(link);
    else throw new Error('Clipboard API unavailable');
    toast('View link copied. Ready to share.');
  } catch {
    const input = document.createElement('textarea'); input.value = link;
    input.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(input); input.focus(); input.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Browsers may deny clipboard access. */ }
    input.remove();
    toast(copied ? 'View link copied. Ready to share.' : 'Use the address bar to copy this view’s link.');
  }
}

root.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled || button.closest('[inert]')) return;
  if (button.dataset.action === 'sheet-background' && event.target !== button) return;
  const dir = 'gather', v = view(dir);
  const {action:name, bev:bevId, post:postId, screen, tab, category} = button.dataset;
  if (name === 'gather-themes') return openGatherThemes(button);
  if (name === 'loop-story') {
    if (!(v.seen ||= []).includes(postId)) v.seen.push(postId);
    return openSheet(dir, 'app-story', {post:postId});
  }
  if (name.startsWith('detour-')) return detourAction(name, button, v, dir);
  if (name.startsWith('mix-')) return gatherAction(name.slice(4), button, v);
  if (name === 'screen' && screen === 'profile') v.profile = 'top';
  if (name === 'study-menu') openSheet(dir, 'study-menu');
  else if (name === 'copy-link') void copyViewLink();
  else if (name === 'reset') resetDemo();
  else if (name === 'screen') setScreen(screen);
  else if (name === 'detail') openSheet(dir, 'detail', { bev: bevId });
  else if (name === 'person') openSheet(dir, 'person', { post: postId });
  else if (name === 'notifications') openSheet(dir, 'notifications');
  else if (name === 'comments') openSheet(dir, 'comments', { post: postId });
  else if (name === 'close-sheet' || name === 'sheet-background') closeSheet();
  else if (name === 'like') { state.likes.has(postId) ? state.likes.delete(postId) : state.likes.add(postId); render(); }
  else if (name === 'save') {
    state.saved.has(bevId) ? state.saved.delete(bevId) : state.saved.add(bevId);
    render(); toast(state.saved.has(bevId) ? `${bev(bevId).name} added to Want to Try.` : `${bev(bevId).name} removed from Want to Try.`);
  } else if (name === 'list-tab') { v.list = tab; v.category = 'All'; render(); }
  else if (name === 'profile-tab') { v.profile = tab; render(); }
  else if (name === 'category') { v.category = category; render(); }
  else if (name === 'clear-search') { v.query = ''; render(); }
  else if (name === 'clear-filters') { v.query = ''; v.category = 'All'; render(); }
  else if (name === 'rank-start') openSheet(dir, 'rank', { step: bevId ? 'gut' : 'select', bev: bevId || 'oat', caption: '', photo: null });
  else if (name === 'rank-select') stepTo('gut', { bev: bevId });
  else if (name === 'rank-bucket') stepTo('compare', { bucket: button.dataset.bucket });
  else if (name === 'rank-compare') {
    // Illustrative outcome fixtures only. The real app uses @bevi/ranking.
    const samples = { loved: ['9.2', '8.7', '8.8'], okay: ['6.4', '6.0', '6.2'], not: ['3.4', '2.8', '3.1'] };
    const which = button.dataset.choice === 'tie' ? 2 : button.dataset.choice === state.sheet.bev ? 0 : 1;
    stepTo('note', { score: samples[state.sheet.bucket][which] });
  } else if (name === 'sample-photo') { state.sheet.photo = assets[button.dataset.photo]; state.sheet.error = ''; render(); }
  else if (name === 'remove-photo') { state.sheet.photo = null; render(); }
  else if (name === 'rank-submit') {
    const s = state.sheet, item = bev(s.bev);
    state.posts.unshift({ id: `alex-${++postSequence}`, bev: item.id, user: 'Alex Lane', initials: 'AL', time: 'Just now', place: item.brand, score: s.score, caption: (s.caption || '').trim(), photo: s.photo || null, likes: 0, comments: 0, avatar: 'sage' });
    state.ranking[item.id] = { score: s.score };
    state.saved.delete(item.id);
    gatherPostAdded(item.id);
    stepTo('success');
  } else if (name === 'rank-done') { v.profile = 'activity'; setScreen('profile'); }
});
root.addEventListener('input', event => {
  const input = event.target;
  const direction = input.closest('[data-direction]')?.dataset.direction;
  if (input.dataset.input === 'search' && direction) { view(direction).query = input.value; render(); }
  else if (input.dataset.input === 'caption' && state.sheet) state.sheet.caption = input.value;
  else if (input.name === 'comment') input.setCustomValidity('');
});
root.addEventListener('change', event => {
  const input = event.target;
  if (input.dataset.select === 'gather-group') { filterGatherRankings(input.value); render(); }
  else if (input.dataset.input === 'photo' && input.files?.[0] && state.sheet?.kind === 'rank') {
    const file = input.files[0], pendingSheet = state.sheet;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      pendingSheet.error = 'Choose a JPG, PNG, WebP, GIF or AVIF photo under 10 MB.'; render(); return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (state.sheet !== pendingSheet) return;
      pendingSheet.photo = reader.result; pendingSheet.error = ''; render();
    };
    reader.onerror = () => { if (state.sheet === pendingSheet) { pendingSheet.error = 'This photo could not be opened. Try another image.'; render(); } };
    reader.readAsDataURL(file);
  }
});
root.addEventListener('submit', event => {
  if (event.target.dataset.form === 'gather-shelf') return submitGatherShelf(event);
  if (event.target.dataset.form !== 'comment') return;
  event.preventDefault();
  const input = event.target.querySelector('[name="comment"]'), message = input.value.trim();
  if (!message) { input.setCustomValidity('Write a comment first.'); input.reportValidity(); return; }
  (state.comments[state.sheet.post] ||= []).push(message.slice(0, 240));
  render({ focusSheet: true });
  toast('Comment added to the demo.');
});
document.addEventListener('keydown', event => {
  if (!state.sheet) return;
  if (event.key === 'Escape') { event.preventDefault(); closeSheet(); return; }
  if (event.key !== 'Tab') return;
  const dialog = root.querySelector('[role="dialog"]');
  const elements = [...dialog.querySelectorAll('button:not([disabled]), input, textarea, select, a[href]')].filter(el => el.getClientRects().length && !el.closest('[inert]'));
  if (!elements.length) { event.preventDefault(); dialog.focus(); return; }
  const first = elements[0], last = elements[elements.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog)) { event.preventDefault(); first.focus(); }
});
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault(); root.querySelector('#main-content')?.focus();
});
window.addEventListener('hashchange', showRoute);
showRoute();
