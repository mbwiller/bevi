const gather = {id: 'gather', name: 'Gather'};
const tabs = [
    ['feed','Feed','home'], ['lists','Shelves','shelves'], ['rank','Rank','plus'], ['map','Map','pin'], ['profile','You','user'],
];

function appsNav(screen) {
  return `<nav class="study-nav apps-nav" aria-label="Bevi navigation">
    ${tabs.map(([key, label, symbol]) => {
      const rank = key === 'rank', active = screen === key;
      return action(rank ? 'rank-start' : 'screen',
        `${key === 'profile' ? portrait(demoMe) : icon(symbol)}<span>${label}</span>`, rank ? 'Rank a Bev' : 'Open ' + label,
        `${rank ? '' : `data-screen="${key}"`} ${active ? 'aria-current="page"' : ''}`,
        rank ? 'nav-rank' : '');
    }).join('')}
  </nav><div class="home-indicator" aria-hidden="true"><span></span></div>`;
}

function device(screen) {
  const d = gather;
  const renderScreen = {feed: () => gatherFeed(view('gather')), lists: gatherShelves, discover, map: detourHome, profile: gatherProfile};
  const content = renderScreen[screen](d);
  const navigation = appsNav(screen);
  const theme = ' mix-ui mix-light mix-photo apps-ui study-ui';
  return `<div class="device live-device" data-direction="${d.id}"><div class="app theme-${d.id}${theme}" data-gather-theme="${gatherPalette().id}"><div class="status-bar" aria-hidden="true"><span>9:41</span><span class="status-symbols"><svg width="16" height="12" viewBox="0 0 16 12"><path d="M1 11V8h2v3zm4 0V6h2v5zm4 0V3h2v8zm4 0V0h2v11z" fill="currentColor"/></svg><svg width="16" height="12" viewBox="0 0 18 14"><path d="M2 4q7-6 14 0M5 7q4-3 8 0" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="9" cy="11" r="1.5" fill="currentColor"/></svg><span class="battery"></span></span></div><div class="app-content" tabindex="0" role="region" aria-label="${d.name} ${screen} screen">${content}</div>${navigation}${sheet(d)}</div></div>`;
}
