// Collection 05. These are self-contained studies of common app interactions.
// Only the demo's posts, likes, comments, rankings and bookmarks cross designs.
const appHomes = {
  loop: loopHome, detour: detourHome, crush: crushHome, echo: echoHome,
  pulse: pulseHome, flash: flashHome, rounds: roundsHome, quest: questHome,
};
const appNavigation = {
  loop:   [['feed','Feed','home'], ['discover','Find','search'], ['rank','Post','plus'], ['lists','Lists','bookmark'], ['profile','You','user']],
  detour: [['feed','Nearby','route'], ['discover','Explore','search'], ['rank','Rank','plus'], ['lists','Saved','bookmark'], ['profile','You','user']],
  crush:  [['feed','Deck','cards'], ['lists','Saved','bookmark'], ['rank','Rank','plus'], ['discover','Find','search'], ['profile','You','user']],
  echo:   [['feed','Match','drop'], ['discover','Search','search'], ['lists','Library','book'], ['rank','Rank','plus']],
  pulse:  [['feed','Trends','wave'], ['lists','My scores','chart'], ['discover','Search','search'], ['profile','Profile','user'], ['rank','Rank','plus']],
  flash:  [['map','Places','pin'], ['lists','Lists','bookmark'], ['feed','Camera','camera'], ['rank','Rank','plus'], ['profile','You','user']],
  rounds: [['feed','Friends','users'], ['discover','Search','search'], ['rank','Rank','plus'], ['lists','Lists','list'], ['profile','Me','user']],
  quest:  [['feed','Path','route'], ['lists','Shelf','book'], ['rank','Rank','plus'], ['discover','Discover','search'], ['profile','You','user']],
};
const appPhotos = { oat: 'pairPhoto', matcha: 'teaPhoto', diet: 'sodaPhoto', topo: 'bottlePhoto', orange: 'orangePhoto' };
const demoMe = { user: 'Alex Lane', initials: 'AL' };
function appFriend(id) {
  const post = friendPost(id);
  return appPhotos[id] ? { ...post, icon: bev(id).icon, photo: assets[appPhotos[id]] } : post;
}
function appLabel(id) { return bev(id).name; }
function appMenu() { return iconButton('study-menu', 'menu', 'Open Bevi navigation'); }
function appProfile() {
  return action('screen', portrait(demoMe), 'Open your profile', 'data-screen="profile"', 'app-profile-button');
}
function appBrand() {
  return action('screen', '<span class="wordmark">bevi</span>', 'Return home', 'data-screen="feed"', 'app-logo');
}
function appBookmark(id, cls = '') {
  const on = state.saved.has(id);
  return iconButton('save', 'bookmark', on ? `Remove ${appLabel(id)} from Want to Try` : `Save ${appLabel(id)} to Want to Try`,
    `data-bev="${id}" aria-pressed="${on}"`, cls + (on ? ' is-on' : ''));
}
function appRank(id, label = 'Rank this Bev', cls = 'primary-button') {
  return action('rank-start', label, 'Rank ' + appLabel(id), `data-bev="${id}"`, cls);
}
function appFooter(post, title = '') {
  return `<div class="app-friend-row">
    ${action('person', `${portrait(post)}<span>${title || post.user.split(' ')[0] + '’s pick'}</span>`,
      'Open ' + post.user, `data-post="${post.id}"`, 'app-friend-name')}
    ${drinkMark(post)}${postActions(post, true)}
  </div>`;
}
function appsNav(d, screen) {
  return `<nav class="study-nav apps-nav" aria-label="Bevi navigation">
    ${(isAppFusion(d) ? mixNavigation(d) : appNavigation[d.id]).map(([key, label, symbol]) => {
      const rank = key === 'rank', saved = label === 'Saved';
      const active = screen === key || (screen === 'map' && d.id === 'detour' && key === 'feed');
      const avatarTab = key === 'profile' && ['loop','rounds','gather'].includes(d.id);
      return action(rank ? 'rank-start' : saved ? 'study-saved' : 'screen',
        `${avatarTab ? portrait(demoMe) : icon(symbol)}<span>${label}</span>`, rank ? 'Rank a Bev' : 'Open ' + label,
        `${rank ? '' : `data-screen="${key}"`} ${active ? 'aria-current="page"' : ''}`,
        rank ? 'nav-rank' : '');
    }).join('')}
  </nav><div class="home-indicator" aria-hidden="true"><span></span></div>`;
}
function appSubhead(title) {
  return `<header class="app-subhead">${appBrand()}<span>${title}</span>${appMenu()}</header>`;
}
function appVisual(id, photo) {
  return photo && appPhotos[id]
    ? `<img class="app-thumb" src="${assets[appPhotos[id]]}" alt="">` : art(bev(id));
}
function appLibraryCard(d, item, mode) {
  const { id, name, brand, color } = item;
  const picture = ['loop', 'flash'].some(id => d.id === id || d.mix?.includes(id));
  const ranked = mode === 'ranked';
  const value = ranked ? state.ranking[id]?.score || item.score : item.score;
  const main = `<span class="lib-art">${appVisual(id, picture)}</span>
    <span class="lib-copy"><strong>${name}</strong><small>${brand}</small></span>`;
  return `<article class="lib-item" style="--drink:${color}">
    ${action('detail', main, 'View ' + name, `data-bev="${id}"`, 'lib-open')}
    <div class="lib-info">
      ${mode === 'saved' ? appRank(id, 'Rank', 'lib-rank') : drinkMark({ bev: id, score: value })}
      ${appBookmark(id)}
    </div>
  </article>`;
}
function appsLibrary(d, search = false) {
  const v = view(d.id), saved = v.list === 'saved';
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
  const query = search ? normalize(v.query) : '';
  const mode = search ? 'discover' : saved ? 'saved' : 'ranked';
  const pool = search ? catalog(d) : saved ? savedBevs() : rankedBevs();
  const items = pool.filter(item => (v.category === 'All' || item.category === v.category)
    && normalize([item.name, item.brand, item.category].join(' ')).includes(query));
  const titles = { loop: 'Your collection', detour: 'Next stops', crush: 'Your picks', echo: 'Library',
    pulse: 'My scores', flash: 'Your shelf', rounds: 'Your list', quest: 'My shelf' };
  const count = saved ? state.saved.size : rankedCount();
  return `${appSubhead(search ? 'Discover' : 'Collection')}
    <section class="app-library">
      <h1>${search ? 'Find a Bev' : titles[d.id] || 'Your shelf'}${search ? '' : `<small>${count} ${saved ? 'saved' : 'Bev’d'}</small>`}</h1>
      ${search ? `<label class="search-field">${icon('search')}
          <input type="search" data-input="search" placeholder="Drink, brand or category" aria-label="Search Bevs" value="${esc(v.query)}" autocomplete="off">
          ${v.query ? iconButton('clear-search', 'close', 'Clear search') : ''}</label>`
        : studySegment('list-tab', [['bevd','Bev’d'],['saved','Want to Try']], v.list, 'tab')}
      ${categoryChips(d)}
      ${search && items.length ? `<div class="lib-label">Community ratings <span>${items.length} ${items.length === 1 ? 'drink' : 'drinks'}</span></div>` : ''}
      ${items.length ? `<div class="${search ? 'discovery-grid' : 'ranked-list'} app-library-items">
        ${items.map(item => appLibraryCard(d, item, mode)).join('')}</div>`
        : `<div class="empty-state">${icon('bookmark')}<h2>${saved && !search && !pool.length ? 'No saved drinks yet' : 'No matches here'}</h2>
          ${query || v.category !== 'All' ? action('clear-filters', 'Clear filters', 'Clear all filters', '', 'secondary-button') :
            action('screen', 'Find a drink', 'Open discovery', 'data-screen="discover"', 'primary-button')}</div>`}
    </section>`;
}
function appsProfile(d) {
  const v = view(d.id), activity = v.profile === 'activity';
  return `${appSubhead('Profile')}
    <section class="apps-person">
      ${portrait(demoMe)}<div><h1>Alex Lane</h1><p>@alex · Coffee curious</p></div>
      ${iconButton('taste-profile', 'chart', 'View your taste profile')}
      <div class="profile-stats"><span><strong>${rankedCount()}</strong>Bev’d</span><span><strong>32</strong>Followers</span><span><strong>24</strong>Following</span></div>
    </section>
    ${studySegment('profile-tab', [['top','Top Bevs'], ['activity','My posts']], v.profile, 'tab')}
    ${activity ? `<div class="study-profile-moments">${state.posts.length
      ? state.posts.map(post => studyMoment(d, post, appLabel(post.bev))).join('')
      : `<div class="empty-state">${icon('camera')}<h2>No posts yet</h2>
        ${action('rank-start','Rank a Bev','Start a ranking','','primary-button')}</div>`}</div>`
      : `<div class="app-library-items">${rankedBevs().slice(0, 4).map(item => appLibraryCard(d, item, 'ranked')).join('')}</div>`}`;
}
function appsScreen(d, screen) {
  if (d.id === 'gather' && screen === 'lists') return gatherShelves(d);
  if (d.id === 'gather' && screen === 'profile') return gatherProfile(d);
  if (screen === 'lists' || screen === 'discover') return appsLibrary(d, screen === 'discover');
  if (screen === 'map') return detourHome(d);
  if (screen === 'profile') return appsProfile(d);
  if (isAppFusion(d)) return mixHomes[d.id](view(d.id), d);
  return appHomes[d.id](d);
}
const appSheets = {
  'app-story': loopStory, 'app-stops': detourStops, 'app-history': echoHistory,
  'app-recommendation': roundsComposer, 'app-quiz': questLesson,
};
const appHandlers = {
  loop: loopAction, crush: crushAction, echo: echoAction, pulse: pulseAction,
  flash: flashAction, rounds: roundsAction, quest: questAction,
};
function appsSheet(d, s) {
  if (s.kind === 'app-mix') return mixSheets[d.id](view(d.id), s);
  return appSheets[s.kind](d, s);
}
function appsAction(name, button, dir) {
  if (dir === 'gather' && name === 'screen' && button.dataset.screen === 'profile') {
    view(dir).profile = 'top';
  }
  if (name==='screen' && button.dataset.screen==='map' && state.route.screen==='feed' && mixHomes[dir]) {
    selectMixWalk(dir,view(dir));
  }
  if (dir === 'gather' && name === 'loop-story') {
    loopAction(name, button, view(dir), dir);
    return true;
  }
  if (name.startsWith('mix-')) {
    mixActions[dir](name.slice(4), button, view(dir));
    return true;
  }
  if (dir === 'crush' && name === 'save' && button.dataset.control === 'deck') {
    crushDecide(true);
    return true;
  }
  if (name.startsWith('detour-')) return detourAction(name, button, view(dir), dir);
  if (!appHandlers[dir] || !name.startsWith(dir + '-')) return false;
  appHandlers[dir](name, button, view(dir));
  return true;
}
function installAppGestures() {
  installMixGestures();
  installCrushDrag();
  installFlashDrag();
  root.addEventListener('input', e => {
    if (e.target.dataset.input === 'pulse-cursor') showPulsePoint(e.target);
  });
  root.addEventListener('change', e => {
    if (e.target.dataset.input === 'flash-photo') void flashImport(e.target);
  });
}
function appMotion(selector, frames, duration = 220) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.querySelector(selector)?.animate(frames, { duration, easing: 'ease-out' });
  }
}
