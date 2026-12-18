const repository = 'https://github.com/mbwiller/bevi/tree/prototype/bevi-ui-explorations/design/prototypes/ui-explorations';
const previewURL = 'https://htmlpreview.github.io/?https://github.com/mbwiller/bevi/blob/prototype/bevi-ui-explorations/design/prototypes/ui-explorations/index.html';
const root = document.getElementById('root');
// HTMLPreview inserts a raw GitHub base. Keep gallery links inside the viewer
// when moving between designs to choose a favorite. All assets are embedded.
document.querySelector('base[href^="https://raw.githubusercontent.com/"]')?.remove();
let galleryFilter = 'all';
let postSequence = 0;

function routeFromHash() {
  const parts = location.hash.replace(/^#/, '').split('/');
  if (parts[0] === 'compare') {
    const ids = (parts[1] || 'quiet,journal').split(',').filter(id => directions.some(d => d.id === id));
    const left = ids[0] || 'quiet';
    const right = ids[1] && ids[1] !== left ? ids[1] : directions.find(d => d.id !== left).id;
    return { mode: 'compare', ids: [left, right], screen: screens.some(s => s.id === parts[2]) ? parts[2] : 'feed' };
  }
  if (directions.some(d => d.id === parts[0])) return { mode: 'single', ids: [parts[0]], screen: screens.some(s => s.id === parts[1]) ? parts[1] : 'feed' };
  if (parts[0] === 'gallery' && parts[1] === 'apps') {
    const section = ['fusions','originals'].includes(parts[2]) ? parts[2] : '';
    const source = section === 'fusions' && appSources.some(d=>d.id === parts[3]) ? parts[3] : '';
    return {mode:'gallery', ids:[], screen:'feed', collection:'apps', section, source};
  }
  return { mode: 'gallery', ids: [], screen: 'feed', collection: collections.some(group => group.id === parts[1]) ? parts[1] : 'all' };
}
function routeHash(route) {
  if (route.collection === 'apps') return ['#gallery/apps',route.section,route.source].filter(Boolean).join('/');
  if (route.mode === 'gallery') return route.collection && route.collection !== 'all' ? `#gallery/${route.collection}` : '#gallery';
  const hash = route.mode === 'compare' ? `#compare/${route.ids.join(',')}/${route.screen}` : `#${route.ids[0]}/${route.screen}`;
  return withGatherTheme(hash, route.ids);
}
function go(hash) {
  state.sheet = null;
  if (location.hash === hash) { state.route = routeFromHash(); render({ preserveScroll: false }); }
  else location.hash = hash;
}
function setScreen(screen) {
  go(routeHash({ ...state.route, screen }));
}
function siteHeader(gallery) {
  const previewOnly = ['apps', 'latest'].includes(state.route.collection) ||
    state.route.ids.some(id => directions.find(d => d.id === id)?.batch >= 4);
  const current = state.route.mode === 'single' ? directions.find(d => d.id === state.route.ids[0]) : null;
  return `<header class="site-header">
    <a href="#gallery" class="site-brand control" aria-label="Bevi design studies home"><span class="site-wordmark">bevi</span><span class="site-brand-divider"></span><small>Design studies / 01 – 05</small></a>
    <div class="site-actions">
      ${state.route.ids.includes('gather') ? gatherThemeButton() : ''}
      <a class="site-button source-link control" href="${repository}" target="_blank" rel="noopener noreferrer">View branch ${icon('arrow')}</a>
      ${gallery && previewOnly ? action('copy-link', `${icon('copy')} Copy link`, 'Copy a link to this collection', '', 'site-button') : ''}
      ${gallery
        ? action('compare-open', `${icon('compare')} Compare two`, 'Compare two directions', '', 'site-button')
        : action('reset', state.route.ids.includes('gather') ? 'Reset' : 'Reset demo', 'Reset sample likes, saved Bevs, comments and rankings', '', 'site-button subtle') +
          action('copy-link', `${icon('copy')} Copy link`, 'Copy a shareable link to this view', '', 'site-button')}
      ${previewOnly ? '' : voteButton(current, 'site-button solid')}
    </div>
  </header>`;
}
const appSources = directions.filter(d => isAppStudy(d) && !isAppFusion(d));
const collections = [
  { id: 'apps', number: '05', label: 'Apps', title: 'Inspired by everyday apps', description: 'Explore Gather, 15 app pairings and eight solo studies.' },
  { id: 'latest', number: '04', label: 'Originals', title: 'Five originals and a fusion', description: 'Build a drink, tune the dial, flip a postcard, change lines or grow a garden. Then bring Commons and Orbit together at the Roundtable.' },
  { id: 'fusion', number: '03', label: 'Fusion', title: 'Fusion', description: 'Open a pairing to compare it with either original. Roundtable, the newest fusion, is in Collection 04.' },
  { id: 'new', number: '02', label: 'Interaction', title: 'Beyond the feed', description: 'Ten starting points, from a shelf and a constellation to a tasting room and a daily edition.' },
  { id: 'original', number: '01', label: 'Visual', title: 'The first explorations', description: 'Ten ways to style a familiar feed, from quiet minimalism to a photo-led layout.' },
];
function collectionId(d) {
  return isAppStudy(d) ? 'apps' : isLatest(d) ? 'latest' : isFusion(d) ? 'fusion' : isStudy(d) ? 'new' : 'original';
}
function collectionItems(id) {
  if (id === 'all') return galleryDirections;
  if (id === 'apps') return [...directions.filter(isAppFusion), ...appSources];
  // Roundtable appears in Originals and Fusion, but only once in All.
  // The app pairings stay in Everyday Apps with their source designs.
  if (id === 'fusion') return [...directions.filter(d => isLatest(d) && isFusion(d)), ...directions.filter(d => d.batch === 3)];
  return galleryDirections.filter(d => collectionId(d) === id);
}
function fusionSources(d) {
  return d.mix.map(id => directions.find(source => source.id === id));
}
function sourcePair(d) {
  return `<span class="source-pair">${fusionSources(d).map(source => `<span><i style="background:${source.accent}"></i>${source.name}</span>`).join('<b>×</b>')}</span>`;
}
function appGalleryIntro(section,source) {
  const inspiration = appSources.find(d=>d.id===source)?.inspiration;
  if (section==='originals') return {
    range:'Collection 05 / Designs 37–44', title:'Eight ways <em>into Bevi.</em>',
    hint:'Try the eight original studies or explore the <a href="#gallery/apps/fusions">16 fusions</a>.',
  };
  if (section==='fusions') return {
    range:'Everyday apps / Designs 45–60', title:'App <em>fusions.</em>',
    hint:inspiration
      ? `Each fusion includes ${inspiration}. <a href="#gallery/apps/fusions">See all 16 fusions</a>.`
      : 'Pick one of <a href="#gather/themes">six themes for Gather</a>, then try <a href="#gather/lists">Shelves</a> and <a href="#gather/profile">You</a>.',
  };
  return {
    range:'Collection 05 / Designs 37–60', title:'Everyday <em>apps.</em>',
    hint:'Try <a href="#gather/themes">Gather in six themes</a>, or explore all <a href="#gallery/apps/fusions">16 fusions</a> and <a href="#gallery/apps/originals">eight solo studies</a>.',
  };
}
function appSectionTabs() {
  const tabs = [['','All apps',appSources.length+appFusions.length], ['fusions','App fusions',appFusions.length], ['originals','Solo studies',appSources.length]];
  return `<nav class="mix-tabs" aria-label="Everyday app designs">
    ${tabs.map(([section,title,count]) => `<a class="control" href="#gallery/apps${section ? '/'+section : ''}"
      ${state.route.section === section ? 'aria-current="page"' : ''}>${title} <span>${count}</span></a>`).join('')}
  </nav>`;
}
function appGalleryMenu(shown) {
  if (state.route.section === 'fusions') return `<label class="apps-jump">
    <select data-select="source" aria-label="Show fusions by inspiration">
      <option value="">All apps</option>
      ${appSources.map(d => `<option value="${d.id}" ${state.route.source === d.id ? 'selected' : ''}>${d.inspiration}</option>`).join('')}
    </select>
  </label>`;
  return `<label class="apps-jump"><select data-select="jump" aria-label="Open a design by inspiration">
    <option value="">Jump to an app</option>${shown.map(d => `<option value="${d.id}">${d.inspiration} · ${d.name}</option>`).join('')}
  </select></label>`;
}
function galleryCards(group) {
  if (group.id !== 'apps') return `<div class="direction-grid">${group.items.map(directionCard).join('')}</div>`;
  return ['fusions','originals'].map(section => {
    const mixes = section === 'fusions', subset = group.items.filter(d => isAppFusion(d) === mixes);
    if (!subset.length) return '';
    // Feature Gather first, preserving the original numbers and comparison order.
    if (mixes) subset.sort((a, b) => Number(b.id === 'gather') - Number(a.id === 'gather'));
    const heading = mixes ? 'App fusions' : 'Original app studies';
    return `<div class="mix-section" data-section="${section}">
      ${state.route.section ? '' : `<div class="mix-section-head"><h3>${heading}</h3>
        <a class="control" href="#gallery/apps/${section}">View ${mixes ? 'fusions' : 'originals'} ${icon('arrow')}</a></div>`}
      <div class="direction-grid">${subset.map(directionCard).join('')}</div>
    </div>`;
  }).join('');
}
function directionCard(d) {
  const selected = state.shortlist.includes(d.id);
  const variant = directions.find(item => item.variantOf === d.id);
  return `<article class="direction-card" data-card="${d.id}" data-number="${d.number}" data-batch="${collectionId(d)}"${isAppFusion(d) ? ' data-app-mix' : ''}>
    <div class="card-topline">
      <span class="card-number">${d.number} / ${galleryDirections.length}${d.batch >= 4 ? `<a href="#${d.id}/feed" class="latest-name">${d.name}${d.inspiration ? ` <small>${d.inspiration}</small>` : ''}</a>` : ''}${isFusion(d) && !isAppFusion(d) ? '<span class="new-label">FUSION</span>' : ''}</span>
      ${action('shortlist', `<span class="choice-box">${selected ? icon('check') : ''}</span> Compare`, `${selected ? 'Remove' : 'Select'} ${d.name} for comparison`, `data-id="${d.id}" aria-pressed="${selected}"`, 'compare-choice')}
      ${voteButton(d)}
    </div>
    <div class="preview-stage" style="--stage:${d.color}"><div class="preview-window" inert aria-hidden="true">${device(d, 'feed', true)}</div><a class="preview-link" href="#${d.id}/feed" aria-label="Explore ${d.name}: ${d.label}"></a></div>
    <div class="card-copy">
      <a class="card-title control" href="#${d.id}/feed"><h3>${d.name}</h3>${icon('arrow')}</a>
      <p>${d.label}</p>
      ${variant ? `<a class="control iteration-link" href="#${variant.id}/feed">Try ${variant.name} ${icon('arrow')}</a>`
        : isFusion(d) ? sourcePair(d) : `<div class="card-tags">${d.tags.map(tag => `<span>${tag}</span>`).join('')}</div>`}
    </div>
  </article>`;
}
function gallery() {
  const collection = state.route.collection || 'all';
  const fusion = collection === 'fusion', latest = collection === 'latest', apps = collection === 'apps';
  const {section,source} = state.route;
  const intro = apps && appGalleryIntro(section,source);
  const items = collectionItems(collection).filter(d => !section ||
    (section === 'originals' ? !isAppFusion(d) : isAppFusion(d) && (!source || d.mix.includes(source))));
  const shown = items.filter(d => galleryFilter === 'all' || d.tone === galleryFilter);
  const groups = collection === 'all'
    ? collections.map(group => ({ ...group, items: shown.filter(d => collectionId(d) === group.id) }))
    : [{ ...collections.find(group => group.id === collection), items: shown }];
  const tabs = [{ id: 'all', label: 'All' }, ...collections];
  return `${siteHeader(true)}
    <main class="gallery-main${fusion || latest || apps ? ' fusion-gallery' : ''}${latest || apps ? ' latest-gallery' : ''}${apps ? ' apps-gallery' : ''}" id="main-content" tabindex="-1">
      <section class="gallery-hero">
        <div>
          <p class="overline">${apps ? intro.range : latest ? 'Collection 04 / Designs 31–36' : fusion ? 'Fusion / ' + items.length + ' pairings' : 'Five collections. One Bevi.'}</p>
          <h1>${apps ? intro.title : latest ? 'Six <em>directions.</em>' : fusion ? 'Fusion<em>.</em>' : 'A wider world<br><em>of good taste.</em>'}</h1>
        </div>
        <div class="hero-aside">
          <p>${apps ? intro.hint : latest ? 'Try five original ways to use Bevi, then take a seat at <a href="#roundtable/feed">Roundtable</a>, a fusion of Commons and Orbit.' : fusion ? 'Try Commons with Orbit’s constellation or Journal with Daybook’s calendar. Compare each mix with its originals.' : 'Try <a href="#gather/themes">Gather in six themes</a> or explore all <a href="#gallery/apps/fusions">16 app fusions</a>. Compare any two of the 60 designs.'}</p>
          <div class="hero-stats">
            <div><strong>${galleryDirections.length}</strong><span>Distinct directions</span></div>
            <div><strong>${twoDigits(collections.length)}</strong><span>Collections</span></div>
            <div><strong>${directions.length * screens.length}</strong><span>Core screens</span></div>
          </div>
        </div>
      </section>
      ${latest || apps ? '' : `<div class="gallery-poll">
        <div><h2>Vote on designs 01–30</h2><p>One vote per person. No sign-in needed. Designs 31–60 are open for preview only.</p></div>
        ${fusion ? '<span class="fusion-poll-line">Vote on designs 01–30</span>' : ''}
        <div class="gallery-poll-actions">
          ${action('results', `${icon('chart')} View results`, 'View voting results', 'aria-haspopup="dialog"', 'site-button subtle')}
          ${action('vote', 'Vote for a design', 'Vote for a design', 'aria-haspopup="dialog"', 'site-button solid')}
        </div>
      </div>`}
      <nav class="collection-switch" aria-label="Prototype collections">
        ${tabs.map(({ id, label }) => `<a class="control ${collection === id ? 'selected' : ''}" href="#gallery${id === 'all' ? '' : '/' + id}" ${collection === id ? 'aria-current="page"' : ''}>${label}<span>${collectionItems(id).length}</span></a>`).join('')}
      </nav>
      ${apps ? appSectionTabs() : ''}
      <div class="gallery-toolbar">
        ${apps ? appGalleryMenu(shown) : `<h2>Find a direction <span>/ ${shown.length}</span></h2>`}
        <p>Open a design to try it. Choose two to compare.</p>
        <div class="gallery-filters" aria-label="Filter visual directions">${[['all', 'All palettes'], ['light', 'Light'], ['dark', 'Dark']].map(([id, label]) =>
          action('gallery-filter', label, `Show ${label.toLowerCase()} directions`, `data-filter="${id}" aria-pressed="${galleryFilter === id}"`, galleryFilter === id ? 'selected' : '')).join('')}</div>
      </div>
      ${!shown.length ? `<p class="mix-empty">No fusions in this palette. ${action('gallery-filter','Show all palettes','Show all palettes','data-filter="all"','site-button')}</p>` : ''}
      ${groups.filter(group => group.items.length).map(group => `<section class="gallery-group" aria-labelledby="group-${group.id}">
        <header class="gallery-group-head"><div>
          <span>COLLECTION ${group.number} / ${group.id === 'fusion' ? 'PAIRINGS' : group.id === 'apps' ? 'NEW' : group.label.toUpperCase() + ' STUDIES'}</span>
          <h2 id="group-${group.id}">${group.title}</h2>
        </div><p>${group.description}</p></header>
        ${galleryCards(group)}
      </section>`).join('')}
      <footer class="gallery-footer">
        <div><h2>Explore a different way into Bevi.</h2><p>Each direction has five core screens and a ranking flow with photos. Use the toolbar to compare the same screen side by side.</p></div>
        <div><h2>A shared starting point.</h2><p>Every direction uses fictional people and sample content. Scores, recommendations, counts and locations are illustrative. Sample activity stays in this tab and resets on reload. Photos stay on your device. The <a href="https://bitibybit.com/privacy/" target="_blank" rel="noopener noreferrer">biti by bit</a> poll shares totals without voter names. <a href="${repository}#credits" target="_blank" rel="noopener noreferrer">Credits &amp; build notes</a></p></div>
      </footer>
    </main>${selectionBar()}`;
}
function selectionBar() {
  if (!state.shortlist.length) return '';
  return `<aside class="selection-bar" aria-label="Comparison selection"><p>${state.shortlist.map(id => directions.find(d => d.id === id).name).join(' + ')}${state.shortlist.length < 2 ? ' — choose one more' : ''}</p>${action('compare-selected', `Compare ${icon('arrow')}`, 'Open selected directions side by side', state.shortlist.length < 2 ? 'disabled' : '', 'site-button')}${iconButton('clear-shortlist', 'close', 'Clear comparison selection')}</aside>`;
}
function screenTabs() {
  const study = state.route.ids.some(id => isStudy(directions.find(d => d.id === id)));
  const labels = state.route.mode === 'single' && state.route.ids[0] === 'gather'
    ? { lists: 'Shelves', profile: 'You' } : study ? { feed: 'Home', lists: 'Collection', discover: 'Discover', map: 'Places', profile: 'You' } : {};
  return `<nav class="screen-tabs" aria-label="Prototype screens">${screens.map(s => action('screen', `${icon(s.icon)}${labels[s.id] || s.label}`, `View ${labels[s.id] || s.label} ${state.route.mode === 'compare' ? 'in both directions' : 'screen'}`, `data-screen="${s.id}" aria-pressed="${state.route.screen === s.id}"`, state.route.screen === s.id ? 'selected' : '')).join('')}</nav>`;
}
function directionOptions(selected) {
  return directions.map(d => `<option value="${d.id}" ${d.id === selected ? 'selected' : ''}>${d.number} — ${d.name}</option>`).join('');
}
function workToolbar() {
  const selected = state.route.ids.map(id => directions.find(d => d.id === id));
  const mixes = selected.some(isAppFusion);
  const apps = selected.some(isAppStudy), latest = selected.some(isLatest), fusion = selected.some(isFusion);
  return `<div class="work-toolbar"><div class="work-toolbar-start"><a class="site-button subtle control" href="#gallery${mixes ? '/apps/fusions' : apps ? '/apps' : latest ? '/latest' : fusion ? '/fusion' : ''}">${icon('back')} ${mixes ? 'App fusions' : apps ? 'App studies' : latest ? 'Originals' : fusion ? 'All fusions' : 'All directions'}</a>${state.route.mode === 'single' ? `<label class="mobile-variant-select"><select data-select="direction" aria-label="Choose a visual direction">${directionOptions(state.route.ids[0])}</select></label>` : ''}<span class="work-toolbar-label">A LOOK AT THE POSSIBILITIES</span></div>${screenTabs()}${state.route.mode === 'single' ? action('compare-open', `${icon('compare')} Compare`, 'Compare this direction with another', '', 'site-button') : ''}</div>`;
}
function pairedDirection(d) {
  return d.pair || d.variantOf || directions.find(other => other.variantOf === d.id)?.id;
}
function directionNotes(d) {
  const alternative = pairedDirection(d) || (isLatest(d) ? (d.id === 'dial' ? 'pour' : 'dial') : (d.id === 'quiet' ? 'journal' : 'quiet'));
  const originals = isFusion(d) ? fusionSources(d) : [directions.find(o => o.id === alternative)];
  const compare = originals.map(o => {
    const screen = d.id === 'gather' ? (o.id === 'signal' ? 'profile' : 'feed') : state.route.screen;
    const hash = routeHash({mode: 'compare', ids: [d.id, o.id], screen});
    return `<a class="site-button notes-link control" href="${hash}">${icon('compare')} Compare with ${o.name}</a>`;
  }).join('');
  const palette = d.id === 'gather' ? gatherThemeButton(true) :
    `<span class="color-swatches"><span style="background:${d.color}"></span><span style="background:${d.ink}"></span><span style="background:${d.accent}"></span></span>${d.tags[0]}`;
  return `<aside class="direction-notes"><span class="direction-id">DIRECTION ${d.number} / ${galleryDirections.length}</span><h1>${d.name}</h1>${d.inspiration && d.id !== 'gather' ? `<p class="inspired-by">Inspired by ${d.inspiration}</p>` : ''}${isFusion(d) ? sourcePair(d) : ''}<p class="direction-tagline">${d.label}</p><p class="description">${d.description}</p><dl class="design-specs"><div class="spec"><dt>Palette</dt><dd>${palette}</dd></div><div class="spec"><dt>Typography</dt><dd>${d.font}<br>${d.size} px · headline / body direction</dd></div><div class="spec"><dt>Layout</dt><dd>${d.structure}</dd></div><div class="spec"><dt>What to weigh</dt><dd>${d.tradeoff}</dd></div></dl><div class="review-prompt"><strong>${isStudy(d) ? 'Try this interaction.' : 'Take it for a small spin.'}</strong><p>${d.interaction || 'Save a Bev. Open your lists. Tap + and rank something. Try a photo. Then compare the same screen in a second direction.'}</p></div>${compare}</aside>`;
}
function workbench() {
  const d = directions.find(d => d.id === state.route.ids[0]);
  return `${siteHeader(false)}${workToolbar()}<main class="workspace" id="main-content" tabindex="-1"><aside class="variant-nav"><p class="aside-label">The directions</p><nav aria-label="Visual directions">${directions.map(item => `<a class="variant-item control ${item.id === d.id ? 'selected' : ''}" href="#${item.id}/${state.route.screen}" ${item.id === d.id ? 'aria-current="page"' : ''}><span class="variant-number">${item.number}</span>${item.name}<span class="variant-color" style="background:${item.accent}"></span></a>`).join('')}</nav><p class="nav-sample-note">Fictional sample data.<br>Scores and recommendations are illustrative. Likes, saves and posts stay in this tab. No sign-in needed.</p></aside><div class="stage">${device(d, state.route.screen)}<div class="stage-caption"><span><span class="status-dot"></span>Click and scroll to explore</span><span>${icon('cup')} A Bevi design study</span></div></div>${directionNotes(d)}</main>`;
}
function comparison() {
  const pair = state.route.ids.map(id => directions.find(d => d.id === id));
  const fusion = pair.some(isFusion);
  // Compare the two ranking views even though they live under different tabs.
  const compareRankings = state.route.screen === 'profile' && state.route.ids.includes('gather') && state.route.ids.includes('signal');
  return `${siteHeader(false)}${workToolbar()}<main class="compare-workspace${fusion ? ' fusion-compare' : ''}" id="main-content" tabindex="-1">
    <div class="compare-intro"><h1>${fusion ? pair.map(d => d.name).join(' + ') : 'Same Bevi. A different point of view.'}</h1><p>${compareRankings ? 'Gather puts rankings in You. Signal opens on them.' : 'Switch screens above to compare the same content.'} ${pair.some(d => d.batch >= 4) ? 'Designs 31–60 are open for preview only.' : 'Vote on designs 01–30.'}</p></div>
    <p class="compare-mobile-hint">Swipe across to see both directions.</p>
    <div class="compare-scroll"><div class="compare-grid">${pair.map((d, i) => `
      <section class="compare-column">
        <div class="compare-select"><span>${i === 0 ? 'A' : 'B'}</span><select data-select="compare" data-side="${i}" aria-label="Choose direction ${i === 0 ? 'A' : 'B'}">${directionOptions(d.id)}</select>${voteButton(d)}</div>
        ${device(d, compareRankings && d.id === 'signal' ? 'feed' : state.route.screen)}
        <div class="compare-footer"><h2>${d.number} / ${d.name}</h2><p>${d.signature}</p>${isFusion(d) ? sourcePair(d) : ''}<p>${d.tradeoff}</p></div>
      </section>`).join('')}</div></div>
  </main>`;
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
function render({ preserveScroll = true, focusSheet = false, focus = null } = {}) {
  const current = focus || focusDescriptor();
  const scrolls = {};
  if (preserveScroll) root.querySelectorAll('.live-device').forEach(el => { scrolls[el.dataset.direction] = el.querySelector('.app-content').scrollTop; });
  const comparisonScroll = root.querySelector('.compare-scroll')?.scrollLeft || 0;
  const sheetScroll = preserveScroll ? root.querySelector('.sheet-body')?.scrollTop || 0 : 0;
  const pageScroll = window.scrollY;
  root.innerHTML = state.route.mode === 'gallery' ? gallery() : state.route.mode === 'compare' ? comparison() : workbench();
  const variantNav = root.querySelector('.variant-nav > nav');
  const activeVariant = variantNav?.querySelector('[aria-current="page"]');
  if (activeVariant) {
    const offset = activeVariant.getBoundingClientRect().top - variantNav.getBoundingClientRect().top;
    variantNav.scrollTop = Math.max(0, offset - variantNav.clientHeight / 2 + activeVariant.clientHeight / 2);
  }
  document.title = state.route.mode === 'gallery' ? `Bevi — ${galleryDirections.length} UI directions` : `${state.route.ids.map(id => directions.find(d => d.id === id).name).join(' + ')} / ${state.route.screen} — Bevi studies`;
  for (const [id, scrollTop] of Object.entries(scrolls)) {
    const content = root.querySelector(`.live-device[data-direction="${id}"] .app-content`);
    if (content) content.scrollTop = scrollTop;
  }
  const comparisonPane = root.querySelector('.compare-scroll');
  if (comparisonPane && comparisonScroll) comparisonPane.scrollLeft = comparisonScroll;
  isolateDialog();
  if (focusSheet) (root.querySelector('.everyday-picker input') || root.querySelector('[role="dialog"]'))?.focus({ preventScroll: true });
  else restoreFocus(current);
  const sheetBody = root.querySelector('.sheet-body');
  if (sheetBody && !focusSheet) sheetBody.scrollTop = sheetScroll;
  if (preserveScroll) window.scrollTo(0, pageScroll);
  else window.scrollTo(0, 0);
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
  const dir = button.closest('[data-direction]')?.dataset.direction || state.route.ids[0];
  const { action: name, bev: bevId, post: postId, screen, tab, category } = button.dataset;
  if (name === 'gather-themes') return openGatherThemes(button);
  if (name === 'vote') return openBallot(button.dataset.id);
  if (name === 'results') return openBallot(null, true);
  const v = dir ? view(dir) : null;
  if (appsAction(name, button, dir) || latestAction(name, button, dir) || fusionAction(name, button, dir) || studyAction(name, button, dir)) return;
  if (name === 'gallery-filter') { galleryFilter = button.dataset.filter; render(); }
  else if (name === 'shortlist') {
    const id = button.dataset.id;
    if (state.shortlist.includes(id)) state.shortlist = state.shortlist.filter(x => x !== id);
    else if (state.shortlist.length < 2) state.shortlist.push(id);
    else { toast('Two selected. Deselect one to choose another.'); return; }
    render();
  } else if (name === 'clear-shortlist') { state.shortlist = []; render(); }
  else if (name === 'compare-selected') go(routeHash({mode:'compare', ids:state.shortlist, screen:'feed'}));
  else if (name === 'compare-open') {
    const defaults = {
      apps:root.querySelector('[data-batch=apps]')?.dataset.card || 'rally',
      latest:'pour', fusion:'roundtable',
    };
    const left = state.route.ids[0] || state.shortlist[0] || defaults[state.route.collection] || 'quiet';
    const primary = directions.find(d => d.id === left);
    const right = state.shortlist.find(id => id !== left) || (left === 'gather' && state.route.screen === 'profile' ? 'signal' : primary.mix?.[1]) || primary.pair || (state.route.mode === 'single' && pairedDirection(primary)) || (isLatest(primary) ? (left === 'dial' ? 'pour' : 'dial') : left === 'journal' ? 'quiet' : 'journal');
    go(routeHash({mode:'compare', ids:[left, right], screen:state.route.screen}));
  } else if (name === 'copy-link') void copyViewLink();
  else if (name === 'reset') resetDemo();
  else if (name === 'screen') setScreen(screen);
  else if (name === 'feed-filter') { v.feed = button.dataset.filter; render(); }
  else if (name === 'detail') openSheet(dir, 'detail', { bev: bevId });
  else if (name === 'person') openSheet(dir, 'person', { post: postId });
  else if (name === 'notifications') openSheet(dir, 'notifications');
  else if (name === 'taste-profile') openSheet(dir, 'taste');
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
  else if (name === 'focus-next' || name === 'focus-prev') {
    v.focus = Math.max(0, Math.min(allPosts().length - 1, v.focus + (name === 'focus-next' ? 1 : -1))); render();
    root.querySelector(`[data-direction="${dir}"] .app-content`)?.scrollTo({ top: 0, behavior: 'instant' });
  } else if (name === 'venue') { v.venue = button.dataset.venue; render(); }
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
    if (s.stripPhoto && s.stripPhoto === s.photo) state.posts[0].photoStrip = true;
    if (s.servedImage) {
      state.posts[0].servedImage = s.servedImage;
      if (v.servings) delete v.servings[item.id];
    }
    state.ranking[item.id] = { score: s.score };
    state.saved.delete(item.id);
    for (const item of directions) { view(item.id).feed = 'following'; if (item.id !== 'pour') view(item.id).focus = 0; }
    view('brief').story = state.posts[0].id;
    latestPostAdded(state.posts[0]);
    if (dir === 'flash') v.shot = null;
    gatherPostAdded(item.id);
    stepTo('success');
  } else if (name === 'rank-done') { state.sheet = null; if (isStudy(directions.find(d => d.id === dir))) { view(dir).profile = 'activity'; setScreen('profile'); } else setScreen('feed'); }
});

root.addEventListener('input', event => {
  const input = event.target;
  const direction = input.closest('[data-direction]')?.dataset.direction;
  if (input.dataset.input === 'tuner' && direction === 'dial') tuneDial(input);
  else if (input.dataset.input === 'everyday-find') filterEverydayPicker(input);
  else if (input.dataset.input === 'search' && direction) { view(direction).query = input.value; render(); }
  else if (input.dataset.input === 'caption' && state.sheet) state.sheet.caption = input.value;
  else if (input.name === 'comment') input.setCustomValidity('');
});
root.addEventListener('change', event => {
  const input = event.target;
  if (input.dataset.select === 'source') go('#gallery/apps/fusions' + (input.value ? '/'+input.value : ''));
  else if (input.dataset.select === 'gather-group') { filterGatherRankings(input.value); render(); }
  else if (input.dataset.select === 'jump' && input.value) go(`#${input.value}/feed`);
  else if (input.dataset.select === 'direction') go(`#${input.value}/${state.route.screen}`);
  else if (input.dataset.select === 'compare') {
    const side = Number(input.dataset.side), ids = [...state.route.ids], previous = ids[side];
    ids[side] = input.value;
    if (ids[1 - side] === input.value) ids[1 - side] = previous;
    go(routeHash({ ...state.route, ids }));
  } else if (input.dataset.input === 'photo' && input.files?.[0] && state.sheet?.kind === 'rank') {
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
  if (event.target.dataset.form === 'recommendation') return submitRecommendation(event);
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
function showRoute() {
  document.querySelector('.gather-theme-dialog')?.remove();
  document.querySelector('.ballot[open]')?.close();
  state.sheet = null;
  const previous = state.route;
  state.route = routeFromHash();
  const pickTheme = readGatherTheme();
  if (state.route.collection === 'apps' && previous?.mode === 'gallery') galleryFilter = 'all';
  render({ preserveScroll: false });
  if (pickTheme) openGatherThemes();
  if (location.hash === '#vote' || location.hash === '#results') {
    openBallot(null, location.hash === '#results');
  }
}
installAppGestures();
window.addEventListener('hashchange', showRoute);
showRoute();
