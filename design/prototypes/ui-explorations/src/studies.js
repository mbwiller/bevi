// Collection 02 explores different information architectures. These are local
// presentation studies; no taste graph, analytics or ranking model runs here.
const moods = {
  bright: { name: 'Bright', detail: 'A little lift', art: 'orange', items: ['orange', 'poppi'] },
  comfort: { name: 'Comfort', detail: 'Something familiar', art: 'oat', items: ['oat', 'horchata'] },
  crisp: { name: 'Crisp', detail: 'A clean finish', art: 'topo', items: ['topo', 'matcha'] },
  bold: { name: 'Bold', detail: 'A deeper note', art: 'coldBrew', items: ['coldBrew', 'diet'] },
};
const studyWeek = [['14', 'Mon'], ['15', 'Tue'], ['16', 'Wed'], ['17', 'Thu'], ['18', 'Fri'], ['19', 'Sat'], ['20', 'Sun']];
const flights = [['oat', 'matcha'], ['topo', 'diet'], ['horchata', 'coldBrew']];

function studyHeader(d, label = '') {
  return `<header class="study-head">
    ${action('screen', '<span class="wordmark">bevi</span>', 'Go to your home', 'data-screen="feed"', 'study-brand')}
    <span class="study-head-label">${label}</span>
    <div class="study-head-tools">${action('screen', '<span class="avatar sage">AL</span>', 'Open your profile', 'data-screen="profile"', 'study-you')}${iconButton('study-menu', 'menu', 'Open Bevi navigation')}</div>
  </header>`;
}
function studyTitle(kicker, title, text = '') {
  return `<div class="study-title"><p class="tiny-label">${kicker}</p><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</div>`;
}
function studySegment(name, options, selected, attribute) {
  return `<div class="study-segment">${options.map(([id, label]) => action(name, label, `Choose ${label}`, `data-${attribute}="${id}" aria-pressed="${selected === id}"`, selected === id ? 'selected' : '')).join('')}</div>`;
}
function studyNav(d, screen) {
  const v = view(d.id);
  const link = (id, label, symbol = '') => action('screen', `${symbol ? icon(symbol) : ''}<span>${label}</span>`, `Open ${label}`, `data-screen="${id}" ${screen === id ? 'aria-current="page"' : ''}`, `study-nav-link ${screen === id ? 'selected' : ''}`);
  const saved = action('study-saved', `${icon('bookmark')}<span>Saved</span>`, 'Open your saved Bevs', '', 'study-nav-link');
  const rank = (label, symbol = 'plus') => action('rank-start', `${icon(symbol)}${label ? `<span>${label}</span>` : ''}`, 'Rank a Bev', '', 'nav-rank study-add');
  let content;
  if (d.id === 'cabinet') content = `${link('feed', 'Cabinet', 'book')}${saved}${rank('New Bev')}`;
  else if (d.id === 'orbit') content = `${link('discover', 'Find a Bev', 'search')}${rank('Log a Bev')}`;
  else if (d.id === 'daybook') content = `${link('feed', 'Journal', 'calendar')}${link('lists', 'Collection', 'book')}${rank('Record')}`;
  else if (d.id === 'flight') content = `${rank('Start a tasting')}${link('lists', 'Collection', 'list')}`;
  else if (d.id === 'palette') content = `${link('feed', 'Your mood', 'spark')}${saved}${rank('Log')}`;
  else if (d.id === 'atlas') content = `${link('feed', 'Map', 'pin')}${link('lists', 'Collection', 'bookmark')}${link('profile', 'You', 'user')}${rank('')}`;
  else if (d.id === 'commons') content = `${rank('Share a Bev with the table', 'cup')}`;
  else if (d.id === 'dispatch') content = `${action('study-contents', `${icon('list')}<span>Contents</span>`, 'Open this edition’s contents', '', 'study-nav-link')}${v.edition >= 0 && screen === 'feed' ? `${iconButton('study-edition', 'back', 'Previous page', `data-page="${v.edition - 1}"`)}${iconButton('study-edition', 'arrow', 'Next page', `data-page="${Math.min(allPosts().length - 1, v.edition + 1)}" ${v.edition >= allPosts().length - 1 ? 'disabled' : ''}`)}` : link('lists', 'Your shelf', 'book')}${rank('')}`;
  else if (d.id === 'mosaic') content = `${link('feed', 'Your board')}${saved}${rank('New moment')}`;
  else content = `${link('feed', 'Overview', 'chart')}${link('lists', 'History', 'book')}${link('discover', 'Explore', 'search')}${rank('')}`;
  return `<nav class="study-nav study-nav-${d.id}" aria-label="Bevi navigation">${content}</nav><div class="home-indicator" aria-hidden="true"><span></span></div>`;
}

function shelfDrink(item, index = 0) {
  return action('detail', `<span class="shelf-art">${art(item)}</span><strong>${esc(item.name)}</strong><small>${state.ranking[item.id]?.score || item.score} · ${esc(item.category)}</small>`, `Open ${item.name}`, `data-bev="${item.id}"`, 'shelf-drink');
}
function studyMoment(d, post = allPosts()[0], title = 'A moment from your circle') {
  return `<section class="study-moment"><div class="study-section-title"><h2>${title}</h2><span>${esc(postTime(post))}</span></div>
    <article class="study-post">${postPhoto(post, '', true)}${isAppStudy(d) ? '' : postTitle(post, false)}<p class="caption">${esc(post.caption)}</p><div class="study-byline">${avatar(post)}<span>${esc(post.user)}</span></div>${postActions(post)}</article>
  </section>`;
}
function cabinetHome(d) {
  const v = view(d.id);
  const shelves = v.shelf === 'coffee' ? [['Coffee, in every mood', ['oat', 'coldBrew']], ['Something to try next', ['horchata', 'matcha']]]
    : v.shelf === 'saved' ? [['The next good finds', [...state.saved]]]
    : [['The usuals', ['oat', 'matcha', 'diet']], ['For a slow afternoon', ['topo', 'horchata', 'orange']]];
  return `${studyHeader(d, 'YOUR CABINET')}${studyTitle(`${rankedCount()} GOOD FINDS & COUNTING`, 'Good taste.<br>A place to keep it.')}
    ${studySegment('study-shelf', [['favorites', 'Favorites'], ['coffee', 'Coffee corner'], ['saved', 'Want to Try']], v.shelf, 'shelf')}
    <div class="cabinet-shelves">${shelves.map(([name, ids]) => `<section class="cabinet-shelf"><div class="shelf-label"><span>${name}</span><span>${String(ids.length).padStart(2, '0')}</span></div><div class="shelf-objects">${ids.length ? ids.map(id => shelfDrink(bev(id))).join('') : '<p class="shelf-empty">Save a Bev to make room for your next favorite.</p>'}</div><div class="shelf-edge"></div></section>`).join('')}</div>
    <div class="cabinet-footnote"><span>Collected by you.</span>${action('screen', `Open collection ${icon('arrow')}`, 'Open the full collection', 'data-screen="lists"', 'text-link')}</div>${studyMoment(d)}`;
}
function orbitHome(d) {
  const chosen = bev(view(d.id).orbit);
  const nodes = [['matcha', 72, 19], ['topo', 83, 59], ['poppi', 56, 83], ['oat', 19, 64], ['horchata', 24, 24]];
  return `${studyHeader(d, 'YOUR TASTE, CONNECTED')}${studyTitle('LET CURIOSITY LEAD', 'A little closer<br>to your next favorite.')}
    <div class="orbit-canvas" aria-label="Interactive sample taste constellation">
      <svg class="orbit-lines" viewBox="0 0 360 350" aria-hidden="true"><circle cx="180" cy="172" r="106"/><ellipse cx="180" cy="172" rx="154" ry="143"/><path d="m180 172 79-106m-79 106 119 35m-119-35 22 119m-22-119-112 52m112-52L86 84"/></svg>
      <div class="orbit-center"><span>YOUR TASTE</span><strong>you</strong><small>Always evolving</small></div>
      ${nodes.map(([id, x, y]) => action('study-orbit', `${art(bev(id))}<span>${bev(id).name}</span>`, `Explore ${bev(id).name} in your constellation`, `data-bev="${id}" aria-pressed="${chosen.id === id}" style="left:${x}%;top:${y}%"`, `orbit-node ${chosen.id === id ? 'selected' : ''}`)).join('')}
    </div><section class="orbit-inspector" aria-live="polite"><div>${art(chosen)}<span><small>A DIRECTION TO EXPLORE</small><strong>${chosen.name}</strong></span>${iconButton('detail', 'arrow', `Open ${chosen.name}`, `data-bev="${chosen.id}"`)}</div><p>${chosen.reason}</p></section>
    ${studyMoment(d, allPosts()[0], 'A recent point of inspiration')}`;
}
function daybookHome(d) {
  const v = view(d.id), dayName = studyWeek.find(([day]) => day === v.day)?.[1] || 'Tue';
  const entries = v.day === '15' ? allPosts().slice(0, 2) : v.day === '14' ? seedPosts.slice(2) : v.day === '16' ? [seedPosts[1]] : [];
  return `${studyHeader(d, 'YOUR DAYBOOK')}<div class="daybook-date"><strong>${v.day}</strong><div><span>DECEMBER / 2026</span><h1>${dayName},<br>in good taste.</h1></div></div>
    <div class="daybook-week" aria-label="Choose a day">${studyWeek.map(([day, name]) => action('study-day', `<span>${name}</span><strong>${day}</strong><i></i>`, `View ${name} December ${day}`, `data-day="${day}" aria-pressed="${v.day === day}"`, v.day === day ? 'selected' : '')).join('')}</div>
    <div class="daybook-section"><span>${entries.length ? entries.length + ' LITTLE MOMENTS' : 'AN OPEN PAGE'}</span><span>From your circle</span></div>
    <div class="daybook-entries">${entries.length ? entries.map((post, index) => `<article class="daybook-entry"><div class="daybook-time"><span>${index ? '14:32' : '09:14'}</span><i></i></div><div class="daybook-record">${postPhoto(post, '', true)}<h2>${bev(post.bev).name}</h2><p class="caption">${esc(post.caption)}</p><span class="daybook-person">${esc(post.user)}</span>${postActions(post, true)}</div></article>`).join('') : `<div class="empty-state">${icon('calendar')}<h2>Room for a good memory.</h2><p>Give this day a little flavor.</p>${action('rank-start', 'Record a Bev', 'Record a new Bev', '', 'primary-button')}</div>`}</div>`;
}
function flightHome(d) {
  const v = view(d.id), pair = flights[v.flight % flights.length].map(bev);
  return `${studyHeader(d, 'THE TASTING BENCH')}${studyTitle('NO OVERTHINKING REQUIRED', 'Good or great?<br>You decide.')}
    <div class="flight-round"><span>PAIRING ${String(v.flight + 1).padStart(2, '0')}</span><span>${v.flight + 1} / ${flights.length}</span></div>
    <div class="flight-pair">${pair.map(item => action('study-flight-pick', `<span class="flight-corner">${v.flightPick === item.id ? icon('check') : icon('plus')}</span>${art(item)}<strong>${item.name}</strong><small>${item.brand}</small><span class="flight-choice-label">${v.flightPick === item.id ? 'YOUR PICK' : 'PICK THIS ONE'}</span>`, `Choose ${item.name} on the tasting bench`, `data-bev="${item.id}" aria-pressed="${v.flightPick === item.id}"`, `flight-candidate ${v.flightPick === item.id ? 'selected' : ''}`)).join('')}<span class="flight-versus">or</span></div>
    <div class="flight-verdict" aria-live="polite"><p>${v.flightPick ? `You picked <strong>${bev(v.flightPick).name}.</strong>` : 'Two good Bevs. One instinct.'}</p>${action('study-flight-next', `Next pairing ${icon('arrow')}`, 'Try the next drink pairing', '', 'text-link')}</div>
    <div class="flight-progress" aria-label="Pairing ${v.flight + 1} of ${flights.length}"><span style="width:${((v.flight + 1) / flights.length) * 100}%"></span></div>
    ${action('screen', `<span>Your collection is taking shape.<br><strong>See where everything stands.</strong></span>${icon('arrow')}`, 'Open your collection', 'data-screen="lists"', 'flight-collection-link')}${studyMoment(d, allPosts()[0], 'From someone with good taste')}`;
}
function paletteHome(d) {
  const v = view(d.id), mood = moods[v.mood];
  return `${studyHeader(d, 'A LITTLE INSPIRATION')}${studyTitle('START WHERE YOU ARE', 'What sounds<br>good today?')}
    <div class="mood-grid">${Object.entries(moods).map(([id, value]) => action('study-mood', `<small>${value.detail}</small><strong>${value.name}<span>.</span></strong>${art(bev(value.art))}<span class="mood-selection">${v.mood === id ? icon('check') : icon('arrow')}</span>`, `Choose the ${value.name.toLowerCase()} mood`, `data-mood="${id}" aria-pressed="${v.mood === id}"`, `mood-tile mood-${id} ${v.mood === id ? 'selected' : ''}`)).join('')}</div>
    <section class="mood-results" aria-live="polite"><div class="study-section-title"><h2>For a little ${mood.name.toLowerCase()}</h2><span>2 good starts</span></div><div class="mood-picks">${mood.items.map(id => action('detail', `${art(bev(id))}<span><strong>${bev(id).name}</strong><small>${bev(id).category}</small></span>${icon('chevron')}`, `Explore ${bev(id).name}`, `data-bev="${id}"`, 'mood-pick')).join('')}</div></section>${studyMoment(d, allPosts()[0], 'Somebody else’s good mood')}`;
}

function neighborhood() {
  return `<svg class="atlas-terrain" viewBox="0 0 393 670" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="393" height="670" fill="var(--map-bg)"/><path d="M319-20q-61 92-32 154t-14 132-8 108-44 125 3 200h190V-20" fill="var(--map-water)"/><g fill="var(--map-block)">${[0, 1, 2, 3, 4, 5].flatMap(row => [0, 1, 2].map(col => `<rect x="${22 + col * 81}" y="${23 + row * 107}" width="59" height="84" rx="9"/>`)).join('')}</g><path d="m-30 157 420 195M-20 420l365-234" fill="none" stroke="var(--surface)" stroke-width="14"/><rect x="105" y="130" width="57" height="70" rx="12" fill="var(--map-park)"/><rect x="23" y="344" width="59" height="80" rx="12" fill="var(--map-park)"/><path d="m122 213 149 47-102 59" fill="none" stroke="var(--accent)" stroke-opacity=".5" stroke-width="2" stroke-dasharray="5 7"/><text x="326" y="248" fill="var(--muted)" font-family="sans-serif" font-size="10" transform="rotate(86 326 248)" letter-spacing="3">THE RIVER</text></svg>`;
}
function atlasSurface(d) {
  const selected = venues.find(place => place.id === view(d.id).venue) || venues[0];
  const index = venues.indexOf(selected), item = bev(selected.bev), post = usesDrinkMarks(d) ? friendPost(selected.bev) : seedPosts.find(p => p.bev === selected.bev) || seedPosts[0];
  return `<div class="atlas-scene">${neighborhood()}${studyHeader(d, 'YOUR NEIGHBORHOOD')}
    <div class="atlas-title"><span>TAKE THE SCENIC SIP</span><h1>A good<br>afternoon.</h1></div>
    ${venues.map((place, i) => action('venue', `<span>${i + 1}</span>${icon('cup')}`, `Explore ${place.name}`, `data-venue="${place.id}" style="left:${place.x}%;top:${14 + place.y * .48}%" aria-pressed="${place.id === selected.id}"`, `atlas-pin ${place.id === selected.id ? 'selected' : ''}`)).join('')}
    <section class="atlas-inspector" aria-live="polite"><div class="atlas-stop"><span>STOP 0${index + 1} / A GOOD AFTERNOON</span><span>${selected.kind}</span></div><div class="atlas-place-heading"><h2>${selected.name}</h2>${icon('arrow')}</div><p>${selected.detail}</p><div class="atlas-drink">${postPhoto(post, '', true)}<div><strong>${item.name}</strong><small>${item.category}</small>${action('detail', 'Take a closer look', `View ${item.name}`, `data-bev="${item.id}"`, 'text-link')}</div></div><div class="atlas-stops">${venues.map((place, i) => action('venue', String(i + 1).padStart(2, '0'), `Select stop ${i + 1}: ${place.name}`, `data-venue="${place.id}" aria-pressed="${place.id === selected.id}"`, place.id === selected.id ? 'selected' : '')).join('')}<span>Three little discoveries.</span></div></section>
  </div>`;
}
function atlasHome(d) { return `${atlasSurface(d)}${studyMoment(d, allPosts()[0], 'A moment along the way')}`; }
function commonsHome(d) {
  const v = view(d.id), post = v.room === 'tea' ? seedPosts[1] : v.room === 'all' ? seedPosts[2] : seedPosts[0];
  return `${studyHeader(d, 'A TABLE FOR YOUR PEOPLE')}${studyTitle('COME AS YOU ARE', 'Good company.<br>Better Bevs.')}
    ${studySegment('study-room', [['coffee', 'Coffee corner'], ['tea', 'Tea time'], ['all', 'Open table']], v.room, 'room')}
    <div class="commons-table"><div class="table-ring"></div><div class="table-drinks">${art(bev(post.bev))}${art(bev(v.room === 'tea' ? 'horchata' : 'matcha'))}</div><div class="table-title"><strong>${v.room === 'tea' ? 'Tea time' : v.room === 'all' ? 'Open table' : 'Afternoon club'}</strong><span>4 AT THE TABLE</span></div>${seedPosts.map((person, i) => action('person', `${avatar(person)}<span>${person.user.split(' ')[0]}</span>`, `Visit ${person.user}`, `data-post="${person.id}"`, `table-person table-person-${i}`)).join('')}</div>
    <div class="commons-conversation" aria-live="polite"><div class="room-message">${avatar(post)}<div><span>${post.user.split(' ')[0]} · just sharing</span><p>${esc(post.caption)}</p><div class="room-drink">${art(bev(post.bev))}<strong>${bev(post.bev).name}</strong>${score(post.score)}</div></div></div>${action('comments', `${icon('comment')} Join the conversation ${icon('arrow')}`, 'Join this room’s sample conversation', `data-post="${post.id}"`, 'room-reply')}</div>${studyMoment(d, allPosts()[0], 'From around the table')}`;
}
function dispatchHome(d) {
  const v = view(d.id), posts = allPosts(), page = Math.min(v.edition, posts.length - 1);
  if (page < 0) return `${studyHeader(d, 'VOL. 01 / ISSUE 015')}<div class="dispatch-cover"><p class="dispatch-dateline">A SMALL EDITION OF GOOD TASTE</p><h1>THE<br>DAILY<br><em>POUR.</em></h1><div class="dispatch-cover-art">${art(bev('oat'))}${art(bev('matcha'))}${art(bev('topo'))}<span>${posts.length === 4 ? 'Four' : posts.length} small discoveries.<br>One very good day.</span></div><div class="dispatch-cover-rule"><span>YOUR PEOPLE. THEIR GOOD FINDS.</span><span>${String(posts.length).padStart(2, '0')} STORIES</span></div>${action('study-edition', `<span>Open today’s edition</span>${icon('arrow')}`, 'Read the first story in this edition', 'data-page="0"', 'dispatch-open')}<div class="dispatch-bottom"><span>Read slowly.<br>Try something new.</span><span class="dispatch-barcode" aria-hidden="true"></span></div></div>${studyMoment(d, posts[0], 'A preview from the edition')}`;
  const post = posts[page];
  return `${studyHeader(d, `STORY ${String(page + 1).padStart(2, '0')} / ${String(posts.length).padStart(2, '0')}`)}<article class="dispatch-story"><div class="dispatch-story-kicker"><span>${bev(post.bev).category.toUpperCase()}</span><span>FROM ${esc(post.user.split(' ')[0].toUpperCase())}’S NOTES</span></div><h1>${bev(post.bev).name}.<br><em>Worth a moment.</em></h1>${postPhoto(post, '', true)}<blockquote>“${esc(post.caption)}”</blockquote>${personLine(post, true)}${postActions(post)}<p class="dispatch-endnote">${page === posts.length - 1 ? 'You’re all caught up. Go find a little good taste of your own.' : 'Turn the page. There’s another good find waiting.'}</p></article>`;
}
function mosaicHome(d) {
  const v = view(d.id), posts = allPosts();
  return `${studyHeader(d, 'YOUR LITTLE COLLECTION')}${studyTitle('KEEP WHAT FEELS GOOD', 'A little life,<br>well sipped.')}
    <div class="mosaic-toolbar"><span>December board · little moments</span>${action('study-arrange', `${icon('shuffle')} Rearrange`, 'Rearrange the scrapbook layout', '', 'text-link')}</div>
    <div class="mosaic-canvas layout-${v.arrangement}" aria-label="Photo scrapbook board">${posts.slice(0, 2).map((post, i) => `<article class="memory memory-${i}"><span class="paper-tape" aria-hidden="true"></span>${postPhoto(post, '', true)}<div class="memory-note"><span><strong>${bev(post.bev).name}</strong><small>${esc(post.user.split(' ')[0])}’s little find</small></span>${iconButton('save', 'bookmark', `${state.saved.has(post.bev) ? 'Remove' : 'Save'} ${bev(post.bev).name}`, `data-bev="${post.bev}" aria-pressed="${state.saved.has(post.bev)}"`, state.saved.has(post.bev) ? 'is-on' : '')}</div></article>`).join('')}<div class="memory-cutout">${action('detail', `${art(bev('topo'))}<span>extra<br>bubbles.</span>`, 'Open Topo Chico', 'data-bev="topo"', 'cutout-button')}</div><div class="memory-scribble"><span>small things,<br>good days.</span>${icon('spark')}</div></div>${studyMoment(d, posts[0], 'The note behind the picture')}`;
}
function meterHome(d) {
  const v = view(d.id), mix = [['Coffee', 17, 92], ['Tea', 12, 65], ['Sparkling water', 9, 49], ['Soda', 6, 33]], bars = [25, 58, 38, 76, 43, 92, 32];
  return `${studyHeader(d, 'YOUR TASTE, AT A GLANCE')}<div class="meter-summary"><p class="tiny-label">A LITTLE SELF-DISCOVERY</p><div class="meter-total"><strong>${rankedCount()}</strong><h1>Bevs.<br>A taste<br>of you.</h1></div><div class="meter-facts"><span><strong>6</strong> categories explored</span><span><strong>4</strong> this week</span></div></div>
    <section class="meter-category"><div class="study-section-title"><h2>Your leading categories</h2><span>Bevs tried</span></div>${mix.map(([category, count, width]) => action('study-category', `<span class="meter-bar-label"><strong>${category}</strong><span>${count}</span></span><span class="meter-bar-track"><i style="width:${width}%"></i></span>`, `Explore your ${category} collection`, `data-category="${category}"`, 'meter-bar')).join('')}</section>
    <section class="meter-rhythm"><div class="study-section-title"><h2>A little daily ritual</h2><span>Your week</span></div><div class="meter-week">${studyWeek.map(([day, name], i) => action('study-day', `<span class="rhythm-column"><i style="height:${bars[i]}%"></i></span><small>${name}</small>`, `See the moment for ${name}`, `data-day="${day}" aria-pressed="${v.day === day}"`, v.day === day ? 'selected' : '')).join('')}</div></section>
    ${action('study-explore', `<span>Give your taste<br><strong>a new direction.</strong></span>${icon('arrow')}`, 'Explore another beverage category', 'data-category="Milk"', 'meter-explore')}${studyMoment(d, allPosts()[(Number(v.day) - 14) % allPosts().length], 'A moment in the pattern')}`;
}
function studyHome(d) {
  if (isLatest(d)) return latestHome(d);
  if (isFusion(d)) return fusionHome(d);
  const homes = { cabinet: cabinetHome, orbit: orbitHome, daybook: daybookHome, flight: flightHome, palette: paletteHome, atlas: atlasHome, commons: commonsHome, dispatch: dispatchHome, mosaic: mosaicHome, meter: meterHome };
  return homes[d.id](d);
}

function collectionCard(item, index, saved = false, d) {
  if (isLatest(d)) return latestCollectionCard(d, item, index, saved);
  const value = state.ranking[item.id]?.score || item.score;
  return `<article class="collection-card"><span class="collection-position">${saved ? 'TO TRY' : String(index + 1).padStart(2, '0')}</span>${action('detail', `${art(item)}<span><strong>${item.name}</strong><small>${item.category}</small></span>`, `Explore ${item.name}`, `data-bev="${item.id}"`, 'collection-card-main')}<div class="collection-card-footer">${saved ? '<span>A good find for later.</span>' : isFusion(d) ? drinkMark({ bev: item.id, score: value }) : score(value)}${iconButton('save', 'bookmark', `${state.saved.has(item.id) ? 'Remove' : 'Save'} ${item.name}`, `data-bev="${item.id}" aria-pressed="${state.saved.has(item.id)}"`, state.saved.has(item.id) ? 'is-on' : '')}</div></article>`;
}
function studyCollection(d) {
  const v = view(d.id), saved = v.list === 'saved';
  const items = (saved ? savedBevs() : rankedBevs()).filter(item => v.category === 'All' || item.category === v.category);
  return `${studyHeader(d, isLatest(d) ? latestTitles[d.id].brand : 'A COLLECTION OF YOU')}<div class="study-collection-title"><h1>${isLatest(d) ? latestTitles[d.id][saved ? 'saved' : 'list'] : saved ? 'The next<br>good things.' : 'Your taste,<br>collected.'}</h1><span>${saved ? String(state.saved.size).padStart(2, '0') : rankedCount()}<small>${saved ? 'SAVED' : 'BEV’D'}</small></span></div>
    <div class="list-tabs">${action('list-tab', 'Bev’d', 'Show your ranked collection', `data-tab="bevd" aria-pressed="${!saved}"`, !saved ? 'selected' : '')}${action('list-tab', 'Want to Try', 'Show your saved collection', `data-tab="saved" aria-pressed="${saved}"`, saved ? 'selected' : '')}</div>${categoryChips(d)}
    <div class="ranked-list study-collection-grid">${items.length ? items.map((item, index) => collectionCard(item, index, saved, d)).join('') : `<div class="empty-state">${icon('book')}<h2>A little room to explore.</h2><p>Try another category or find your next Bev.</p>${action('screen', 'Explore Bevs', 'Open discovery', 'data-screen="discover"', 'primary-button')}</div>`}</div>`;
}
function studyDiscover(d) {
  const v = view(d.id), query = v.query.trim().toLowerCase();
  const items = bevs.filter(item => (v.category === 'All' || item.category === v.category) && (!query || `${item.name} ${item.brand} ${item.category}`.toLowerCase().includes(query)));
  return `${studyHeader(d, isLatest(d) ? latestTitles[d.id].brand : 'SOMETHING GOOD IS OUT THERE')}${isLatest(d) ? studyTitle('FIND A BEV', latestTitles[d.id].find) : studyTitle('FOLLOW A LITTLE CURIOSITY', 'What will you<br>find today?')}<label class="search-field">${icon('search')}<input type="search" data-input="search" placeholder="A Bev, a brand, a feeling…" aria-label="Search Bevs or brands" value="${esc(v.query)}" autocomplete="off">${query ? iconButton('clear-search', 'close', 'Clear search') : ''}</label>${categoryChips(d)}<div class="study-section-title study-results-title"><h2>${query ? 'Your finds' : v.category === 'All' ? 'A few good directions' : v.category}</h2><span>${items.length} Bevs</span></div><div class="discovery-grid study-discovery-grid">${items.map(item => `<article class="discovery-card study-find-card">${action('detail', `<span class="study-find-art" style="--bev-bg:${item.color}">${art(item)}</span><span class="study-find-copy"><small>${item.brand}</small><strong>${item.name}</strong><span>${item.reason}</span></span>`, `Explore ${item.name}`, `data-bev="${item.id}"`, 'study-find-main')}<div class="study-find-footer"><span>${item.category}</span>${iconButton('save', 'bookmark', `${state.saved.has(item.id) ? 'Remove' : 'Save'} ${item.name}`, `data-bev="${item.id}" aria-pressed="${state.saved.has(item.id)}"`, state.saved.has(item.id) ? 'is-on' : '')}</div></article>`).join('')}</div>${items.length ? '' : `<div class="empty-state"><h2>No finds just yet.</h2><p>Try another name or category.</p>${action('clear-filters', 'Clear filters', 'Clear all search filters', '', 'secondary-button')}</div>`}`;
}
function studyProfile(d) {
  const activity = view(d.id).profile === 'activity';
  return `${studyHeader(d, isLatest(d) ? latestTitles[d.id].brand : 'YOUR TASTE PASSPORT')}<section class="taste-passport"><div class="passport-top"><span>BEVI / A PERSONAL RECORD</span>${icon('globe')}</div><div class="passport-person"><span class="avatar sage">AL</span><div><small>@ALEX</small><h1>Alex<br>Lane.</h1></div><span class="passport-stamp">COFFEE<br>CURIOUS</span></div><p>Just here for a good Bev.</p><div class="profile-stats"><span><strong>${rankedCount()}</strong>Bev’d</span><span><strong>32</strong>Followers</span><span><strong>24</strong>Following</span></div></section>${action('taste-profile', `<span>${icon('chart')} A taste of your patterns</span>${icon('arrow')}`, 'Explore your taste profile', '', 'passport-taste-link')}<div class="list-tabs">${action('profile-tab', 'Your collection', 'Show your top Bevs', `data-tab="top" aria-pressed="${!activity}"`, !activity ? 'selected' : '')}${action('profile-tab', 'Your moments', 'Show your recent ranking posts', `data-tab="activity" aria-pressed="${activity}"`, activity ? 'selected' : '')}</div>${activity ? `<div class="study-profile-moments">${state.posts.length ? state.posts.map(post => studyMoment(d, post, 'A good moment, kept')).join('') : `<div class="empty-state">${icon('camera')}<h2>Make a little memory.</h2><p>Your next ranking can have a photo and a story.</p>${action('rank-start', 'Record a Bev', 'Start a ranking', '', 'primary-button')}</div>`}</div>` : `<div class="study-collection-grid passport-collection">${rankedBevs().slice(0, 4).map((item, i) => collectionCard(item, i, false, d)).join('')}</div>`}`;
}
function studyScreen(d, screen) {
  const renderers = { feed: studyHome, lists: studyCollection, discover: studyDiscover, map: atlasHome, profile: studyProfile };
  return (renderers[screen] || studyHome)(d);
}
function studySheet(d, s) {
  if (s.kind === 'study-contents') return { title: 'Inside this edition', cls: 'study-contents-sheet', body: `<p class="eyebrow">THE DAILY POUR / ISSUE 015</p><h2 id="sheet-title-${d.id}">Inside this edition.</h2>${action('study-edition', '<span>00</span><strong>The cover</strong>' + icon('arrow'), 'Return to the edition cover', 'data-page="-1"', 'contents-row')}${allPosts().map((post, i) => action('study-edition', `<span>${String(i + 1).padStart(2, '0')}</span><strong>${bev(post.bev).name}<small>${esc(post.user)}’s notes</small></strong>${icon('arrow')}`, `Read the story about ${bev(post.bev).name}`, `data-page="${i}"`, 'contents-row')).join('')}` };
  return { title: 'Make yourself at home', cls: 'study-menu-sheet', body: `<p class="eyebrow">BEVI / ${d.name.toUpperCase()}</p><h2 id="sheet-title-${d.id}">Make yourself<br>at home.</h2><div class="study-menu-grid">${[['feed', 'Your home', 'home'], ['lists', d.id === 'gather' ? 'Shelves' : 'Your collection', d.id === 'gather' ? 'shelves' : 'book'], ['discover', 'Discover', 'search'], ['map', 'Your places', 'pin'], ['profile', 'Your profile', 'user']].map(([id, label, symbol]) => action('screen', `${icon(symbol)}<span>${label}</span>${icon('arrow')}`, `Open ${label}`, `data-screen="${id}"`, 'study-menu-item')).join('')}${action('rank-start', `${icon('plus')}<span>Rank a Bev</span>${icon('arrow')}`, 'Start a new ranking', '', 'study-menu-item')}</div>` };
}
function studyAction(name, button, dir) {
  if (!name.startsWith('study-')) return false;
  const v = view(dir), data = button.dataset;
  if (name === 'study-menu') openSheet(dir, 'study-menu');
  else if (name === 'study-contents') openSheet(dir, 'study-contents');
  else if (name === 'study-saved') { v.list = 'saved'; v.category = 'All'; setScreen('lists'); }
  else if (name === 'study-shelf') { v.shelf = data.shelf; render(); }
  else if (name === 'study-orbit') { v.orbit = data.bev; render(); }
  else if (name === 'study-day') { v.day = data.day; render(); }
  else if (name === 'study-flight-pick') { v.flightPick = data.bev; render(); }
  else if (name === 'study-flight-next') { v.flight = (v.flight + 1) % flights.length; v.flightPick = null; render(); }
  else if (name === 'study-mood') { v.mood = data.mood; render(); }
  else if (name === 'study-room') { v.room = data.room; render(); }
  else if (name === 'study-edition') { v.edition = Math.max(-1, Math.min(allPosts().length - 1, Number(data.page))); state.sheet = null; setScreen('feed'); }
  else if (name === 'study-arrange') { v.arrangement = (v.arrangement + 1) % 3; render(); }
  else if (name === 'study-category') { v.category = data.category; v.list = 'bevd'; setScreen('lists'); }
  else if (name === 'study-explore') { v.category = data.category; v.query = ''; setScreen('discover'); }
  return true;
}
