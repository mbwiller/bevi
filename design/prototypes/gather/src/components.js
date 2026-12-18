const iconPaths = {
  shelves: '<path d="M3 10h18M3 20h18M5 10V4h4v6m4 0V2h5v8M7 20v-6h5v6m3 0v-5h4v5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Zm-11 11L22 2"/>',
  rewind: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  walk: '<circle cx="14" cy="4" r="2"/><path d="m4 13 3-4 5-1 4 5 4 1M12 8l-2 7 5 3 1 4M9 15l-1 4-4 3"/>',
  locate: '<path d="M12 1v4m0 14v4M1 12h4m14 0h4"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/>',
  route: '<path d="m2 5 7-2 6 2 7-2v16l-7 2-6-2-7 2ZM9 3v16m6-14v16"/>',
  cards: '<rect x="7" y="5" width="14" height="16" rx="3"/><path d="M16 2H6a3 3 0 0 0-3 3v11"/>',
  drop: '<path d="M12 2C10 5 4.5 10 4.5 14a7.5 7.5 0 1 0 15 0C19.5 10 14 5 12 2Z"/><path d="M8 14a4 4 0 0 0 4 4"/>',
  wave: '<path d="M2 7v13h20M3 14l5-5 4 4 8-9m-5 0h5v5"/>',
  picture: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 19 5-5 3 3 5-6 4 4"/>',
  sticker: '<path d="M6 3h12a3 3 0 0 1 3 3v8l-7 7H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM14 21v-4a3 3 0 0 1 3-3h4M8 9h.1m5.9 0h.1m-6 3q2 3 5 1"/>',
  filter: '<circle cx="8" cy="14" r="6"/><circle cx="16" cy="14" r="6"/><circle cx="12" cy="7" r="6"/>',
  trophy: '<path d="M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-5 0h10"/>',
  star: '<path d="m12 2 3.1 6.4 7 1-5 5 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5-5 7-1Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  sliders: '<path d="M4 4v6m0 4v6M12 4v11m0 4v1M20 4v2m0 4v10M2 10h4v4H2zM10 15h4v4h-4zM18 6h4v4h-4z"/>',
  dial: '<path d="M2 17a10 10 0 1 1 20 0M12 4v3M5 7l2 2M19 7l-2 2M12 16l3-6"/><circle cx="12" cy="16" r="2"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M3 6l9 7 9-7"/>',
  flip: '<path d="m8 4-4 4 4 4M4 8h12a5 5 0 0 1 5 5M16 20l4-4-4-4m4 4H8a5 5 0 0 1-5-5"/>',
  junction: '<circle cx="5" cy="18" r="2.3"/><circle cx="19" cy="6" r="2.3"/><circle cx="19" cy="18" r="2.3"/><path d="M7.5 18H17M9 18l4-9q1-3 4-3"/>',
  flower: '<path d="M12 5a3 3 0 1 1 5 3 3 3 0 1 1 0 6 3 3 0 1 1-5 4 3 3 0 1 1-5-4 3 3 0 1 1 0-6 3 3 0 1 1 5-3Z"/><circle cx="12" cy="11.5" r="3"/>',
  vote: '<path d="m6 5 4 4 8-7M5 11l-3 5v5h20v-5l-3-5M2 16h20M8 13h8"/>',
  external: '<path d="M14 3h7v7m-1-6L9 15M10 5H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01" stroke-width="3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="m12 21-8.4-8.5a5.5 5.5 0 0 1 7.8-7.8l.6.7.6-.7a5.5 5.5 0 0 1 7.8 7.8Z"/>',
  comment: '<path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-4.5a9 9 0 1 1 16.6-5Z"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6 6-6-6 6-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  compare: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  cup: '<path d="M5 8h12v8a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5ZM17 9h2a3 3 0 0 1 0 6h-2M8 2v2m6-2v2"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 21h4"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  book: '<path d="M3 4h6a4 4 0 0 1 3 2 4 4 0 0 1 3-2h6v16h-6a4 4 0 0 0-3 2 4 4 0 0 0-3-2H3ZM12 6v16"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18M8 15h2m4 0h2m-8 3h2"/>',
  shuffle: '<path d="M3 7h3c4 0 8 10 12 10h3m-4-4 4 4-4 4M3 17h3c1 0 3-2 4-4m4-2c1-2 3-4 4-4h3m-4-4 4 4-4 4"/>',
  chart: '<path d="M4 3v18h17M8 16V9m5 7V5m5 11v-4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m3 3a5 5 0 0 1 3 4v2"/>',
};

function icon(name, className = '') { return `<svg class="icon ${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] || iconPaths.cup}</svg>`; }
function art(item, className = '', src = assets[item.icon]) {
  if (!src) return icon('cup', 'bev-art ' + className);
  return `<img class="bev-art ${className}" src="${src}" alt="${esc(item.name)} icon" draggable="false">`;
}
function avatar(post, big = false) { return `<span class="avatar ${post.avatar || 'sage'} ${big ? 'avatar-big' : ''}" aria-hidden="true">${esc(post.initials)}</span>`; }
function score(value, className = '') { return `<span class="score ${className}" aria-label="Score ${esc(value)} out of 10">${esc(value)}</span>`; }
function action(name, content, label, attrs = '', cls = '') { return `<button type="button" class="${cls}" data-action="${name}" aria-label="${esc(label)}" ${attrs}>${content}</button>`; }
function iconButton(name, symbol, label, attrs = '', cls = '') { return action(name, icon(symbol), label, attrs, `icon-button ${cls}`); }
function portrait(post) {
  const [skin, hair, shirt, paper] = {
    MC: ['#f7c097','#452633','#7c9954','#dce7c7'],
    TP: ['#d8956a','#252438','#a74436','#f5c286'],
    NB: ['#98573b','#332031','#ece6d3','#cdb8ed'],
    EB: ['#f6c097','#8b4828','#56648e','#d4e5e6'],
    AL: ['#e4a885','#402d29','#365850','#e9d6a9'],
  }[post.initials];
  const styles = {
    MC: '<path d="M8 41Q1 9 24 7T46 41Z"/>',
    TP: '<path d="M11 26Q1 8 17 8Q27 -1 37 9Q46 13 39 27Z"/>',
    NB: '<circle cx="15" cy="19" r="12"/><circle cx="33" cy="19" r="12"/><circle cx="24" cy="11" r="10"/><circle cx="11" cy="32" r="9"/><circle cx="37" cy="32" r="9"/>',
    EB: '<path d="M10 23Q9 13 14 11L9 8L22 9Q28 2 37 9L34 11Q39 13 38 24Z"/>',
    AL: '<ellipse cx="24" cy="19" rx="15" ry="13"/>',
  };
  return `<svg viewBox="0 0 48 48" aria-hidden="true" class="round-portrait">
    <circle cx="24" cy="24" r="24" fill="${paper}"/>
    <g fill="${hair}">${styles[post.initials]}</g>
    <path d="M5 49Q6 36 24 36T43 49" fill="${shirt}"/>
    <g fill="${skin}"><rect x="20" y="29" width="8" height="11" rx="4"/>
      <circle cx="12" cy="25" r="3.2"/><circle cx="36" cy="25" r="3.2"/>
      <rect x="12" y="11" width="24" height="24" rx="11"/>
    </g>
    <path fill="${hair}" d="${post.initials === 'MC' || post.initials === 'NB'
      ? 'M11 24Q10 6 24 9 Q39 7 37 24Q28 22 25 11Q21 21 11 24Z'
      : 'M10 24Q7 8 26 8Q40 8 37 23L32 15Q25 19 14 17Z'}"/>
    <g fill="#312128"><circle cx="19" cy="23" r="1.2"/><circle cx="29" cy="23" r="1.2"/></g>
    <path d="M21 29q3 3 6 0" stroke="#612e30" stroke-width="1.3" stroke-linecap="round" fill="none"/>
    ${post.initials === 'TP' || post.initials === 'AL' ? '<g fill="none" stroke="#392338" stroke-width="1.25"><circle cx="18.5" cy="23.5" r="4.3"/><circle cx="29.5" cy="23.5" r="4.3"/><path d="M23 23h2"/></g>' : ''}
  </svg>`;
}
function postActions(post, compact = false) {
  const liked = state.likes.has(post.id), saved = state.saved.has(post.bev);
  const count = post.comments + (state.comments[post.id]?.length || 0);
  return `<div class="post-actions"><div>${action('like', `${icon('heart')}<span>${post.likes + Number(liked)}</span>`, `${liked ? 'Unlike' : 'Like'} ${post.user}’s post`, `data-post="${post.id}" aria-pressed="${liked}"`, `social-action ${liked ? 'is-on' : ''}`)}${action('comments', `${icon('comment')}<span>${count}</span>`, `View ${count} comments`, `data-post="${post.id}"`, 'social-action')}</div><div>${compact ? '' : action('rank-start', `${icon('plus')}<span>Rank</span>`, `Rank ${bev(post.bev).name}`, `data-bev="${post.bev}"`, 'social-action')}${iconButton('save', 'bookmark', `${saved ? 'Remove' : 'Save'} ${bev(post.bev).name} ${saved ? 'from' : 'to'} Want to Try`, `data-bev="${post.bev}" aria-pressed="${saved}"`, saved ? 'is-on' : '')}</div></div>`;
}
function postArt(post) {
  const item = bev(post.bev);
  return art(post.icon ? { ...item, icon: post.icon } : item);
}
function drinkMark(post, cls = '') {
  return `<span class="drink-mark ${cls}">${postArt(post)}${score(post.score)}</span>`;
}
function postPhoto(post, cls = '', withMark = false) {
  const item = bev(post.bev);
  return action('detail', `${post.photo ? `<img class="personal-photo" src="${post.photo}" alt="${esc(post.user)}’s photo of ${esc(item.name)}">` : `<span class="no-photo-art" style="--bev-bg:${item.color}">${art(item)}</span>`}${withMark ? drinkMark(post, 'on-photo') : ''}`, `View ${item.name}`, `data-bev="${item.id}"`, `post-photo ${cls} ${post.photo ? '' : 'without-photo'}`);
}
function compactRow(item, index, mode = 'ranked') {
  const saved = state.saved.has(item.id);
  const value = state.ranking[item.id]?.score || item.score;
  return `<div class="bev-row">${mode === 'ranked' ? `<span class="row-number">${String(index + 1).padStart(2, '0')}</span>` : ''}${action('detail', `${art(item)}<span class="row-copy"><strong>${esc(item.name)}</strong><span>${esc(item.brand)} · ${esc(item.category)}</span></span>`, `View ${item.name}`, `data-bev="${item.id}"`, 'row-main')}${mode === 'ranked' ? action('detail', score(value), `View ${item.name}, score ${value}`, `data-bev="${item.id}"`, 'score-button') : iconButton('save', 'bookmark', `${saved ? 'Remove' : 'Save'} ${item.name} ${saved ? 'from' : 'to'} Want to Try`, `data-bev="${item.id}" aria-pressed="${saved}"`, saved ? 'is-on' : '')}</div>`;
}
function categoryChips(d) {
  return `<div class="category-chips" aria-label="Filter by category">${['All', 'Coffee', 'Tea', 'Soda', 'Alcohol', 'Sparkling water', 'Juice', 'Milk'].map(category => action('category', category, `Filter ${category}`, `data-category="${category}" aria-pressed="${view(d.id).category === category}"`, view(d.id).category === category ? 'selected' : '')).join('')}</div>`;
}
function studySegment(name, options, selected, attribute) {
  return `<div class="study-segment">${options.map(([id, label]) => action(name, label, `Choose ${label}`, `data-${attribute}="${id}" aria-pressed="${selected === id}"`, selected === id ? 'selected' : '')).join('')}</div>`;
}
function studyMoment(d, post = allPosts()[0], title = 'A moment from your circle') {
  return `<section class="study-moment"><div class="study-section-title"><h2>${title}</h2><span>${esc(postTime(post))}</span></div>
    <article class="study-post">${postPhoto(post, '', true)}<p class="caption">${esc(post.caption)}</p><div class="study-byline">${avatar(post)}<span>${esc(post.user)}</span></div>${postActions(post)}</article>
  </section>`;
}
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
function appMotion(selector, frames, duration = 220) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.querySelector(selector)?.animate(frames, { duration, easing: 'ease-out' });
  }
}
function mixButton(name, text, label, attrs = '', cls = '') {
  return action('mix-'+name,text,label,attrs,cls);
}
function mixChoice(value, selected) {
  return `data-choice="${value}" aria-pressed="${value === selected}"`;
}
function mixDetail(id, content, cls = '') {
  return action('detail',content,'View '+appLabel(id),`data-bev="${id}"`,cls);
}
function mixRender(id, selector, animate) {
  render({focus:selector ? {direction:id,selector} : null});
  if (animate) appMotion(`.live-device[data-direction="${id}"] ${animate}`,
    [{opacity:.55,transform:'scale(.96)'},{opacity:1,transform:'none'}]);
}
function signalScores(items, selected, value, start = 0, select = 'mix-bar') {
  const bars = items.slice(start, start + 6);
  const rankMark = item => drinkMark({ bev: item.id, score: value(item) });
  return `<div class="signal-chart" role="group" aria-label="Choose a drink to inspect its score">
        ${bars.map((item, i) => action(select, `<span class="signal-bar" style="height:${Number(value(item)) * 10}%">${rankMark(item)}</span><small>${twoDigits(start + i + 1)}</small>`,
          `Inspect ${item.name}, ${value(item)}`, `data-bev="${item.id}" aria-pressed="${selected === item}"`)).join('')}
      </div>
      <div class="signal-readout" aria-live="polite">
        ${action('detail', `${rankMark(selected)}<span><strong>${selected.name}</strong><small>${selected.brand} · ${selected.category}</small></span>${icon('arrow')}`,
          `View ${selected.name}`, `data-bev="${selected.id}"`)}
      </div>
      <div class="signal-list">
        ${items.map((item, index) => action(select, `<small>${twoDigits(index + 1)}</small><strong>${item.name}</strong>${rankMark(item)}`,
          `Select number ${index + 1}, ${item.name}`, `data-control="row" data-bev="${item.id}" aria-pressed="${item === selected}"`)).join('')}
      </div>`;
}
