// Each fusion borrows its palette from the first source and reinterprets the
// second source's interaction. Sample activity still belongs to the whole demo.
const fusionNotes = [
  { id: 'maya-orange', bev: 'orange', user: 'Maya Chen', initials: 'MC', avatar: 'sage', time: '1d', place: 'Corner Store', score: '7.6', caption: 'I came for coffee. The oranges won.', photo: assets.orangePhoto, likes: 11, comments: 1 },
  { id: 'eli-cold', bev: 'coldBrew', user: 'Eli Brooks', initials: 'EB', avatar: 'sand', time: '2d', place: 'Sunday Coffee', score: '8.0', caption: 'Over ice, no milk. All I need.', likes: 4, comments: 0 },
  { id: 'theo-horchata', bev: 'horchata', user: 'Theo Park', initials: 'TP', avatar: 'clay', time: '3d', place: 'Greenhouse', score: '8.3', caption: 'The cinnamon at the bottom is the best bit.', likes: 8, comments: 2 },
  { id: 'nina-poppi', bev: 'poppi', user: 'Nina Blake', initials: 'NB', avatar: 'lavender', time: '4d', place: 'Corner Store', score: '7.9', caption: 'Tart enough for a second sip.', likes: 9, comments: 1 },
];
const fusionPosts = [...seedPosts, ...fusionNotes].map(post =>
  post.bev === 'topo' ? { ...post, photo: assets.topoPhoto, icon: 'topoLime' } : post);
function friendPost(id) {
  return fusionPosts.find(post => post.bev === id);
}
function twoDigits(value) { return String(value).padStart(2, '0'); }
function fusionNav(d, screen) {
  const labels = {
    halo: ['Orbit', 'Lists', 'Rank', 'Places', 'You'],
    folio: ['Journal', 'Archive', 'Record', 'Places', 'You'],
    nightcap: ['Flight', 'Lists', 'Rank', 'Discover', 'You'],
    trail: ['Walk', 'Lists', 'Log', 'Map', 'You'],
    tint: ['Mood', 'Saved', 'Log', 'Discover', 'You'],
    signal: ['Scores', 'Lists', 'Rank', 'Discover', 'You'],
    crate: ['Shelves', 'Lists', 'Add', 'Discover', 'You'],
    frame: ['Roll', 'Lists', 'Post', 'Places', 'You'],
    club: ['Table', 'Lists', 'Share', 'Places', 'You'],
    brief: ['Today', 'Lists', 'Rank', 'Discover', 'You'],
  }[d.id];
  const homeIcon = { folio: 'calendar', nightcap: 'compare', trail: 'pin', tint: 'spark', signal: 'chart', crate: 'grid', frame: 'camera', club: 'users', brief: 'book' };
  const fourth = labels[3] === 'Discover' ? ['discover', 'search'] : ['map', 'pin'];
  const links = [['feed', homeIcon[d.id] || 'home'], ['lists', 'list'], ['rank', 'plus'], fourth, ['profile', 'user']];
  return `<nav class="study-nav fusion-nav" aria-label="Bevi navigation">${links.map(([id, symbol], i) => {
    const rank = id === 'rank', saved = labels[i] === 'Saved';
    return action(rank ? 'rank-start' : saved ? 'study-saved' : 'screen',
      `${icon(saved ? 'bookmark' : symbol)}<span>${labels[i]}</span>`, rank ? 'Rank a Bev' : `Open ${labels[i]}`,
      `${rank ? '' : `data-screen="${id}"`} ${id === screen ? 'aria-current="page"' : ''}`,
      rank ? 'nav-rank fusion-add' : 'fusion-link');
  }).join('')}</nav><div class="home-indicator" aria-hidden="true"><span></span></div>`;
}

// In both photo viewers a new sample post can take the first slot. Keep
// separate posts separate even when a drink has been ranked more than once.
function viewerPosts(d) {
  const order = d.id === 'halo' ? ['oat', 'matcha', 'topo', 'orange'] : ['topo', 'orange', 'matcha', 'oat', 'diet'];
  const posts = [...state.posts, ...order.map(friendPost)];
  return posts.slice(0, order.length);
}
function viewerControls(index, length) {
  return `<div class="viewer-controls">
    ${iconButton('fusion-page', 'back', 'Previous post', `data-control="previous" data-page="${(index + length - 1) % length}"`)}
    <span>${twoDigits(index + 1)} / ${twoDigits(length)}</span>
    ${iconButton('fusion-page', 'arrow', 'Next post', `data-control="next" data-page="${(index + 1) % length}"`)}
  </div>`;
}
function haloHome(d) {
  const posts = viewerPosts(d), index = view(d.id).focus, post = posts[index];
  const points = [[12, 28], [74, 11], [88, 72], [26, 89]];
  return `${studyHeader(d, '')}
    <article class="halo">
      <div class="fusion-line"><span>IN YOUR ORBIT</span>${viewerControls(index, posts.length)}</div>
      <h1 aria-live="polite">${bev(post.bev).name}.</h1>
      <div class="halo-orbit">
        <svg viewBox="0 0 340 308" aria-hidden="true" class="halo-sky">
          <ellipse cx="170" cy="154" rx="148" ry="139" transform="rotate(14 170 154)"/>
          <ellipse cx="170" cy="154" rx="169" ry="115" transform="rotate(-29 170 154)" stroke-dasharray="3 5"/>
          <ellipse cx="170" cy="154" rx="110" ry="110"/>
          <path d="M56 193h14m-7-7v14m218-96h16m-8-8v16"/>
        </svg>
        <div class="halo-center">${postPhoto(post)}${drinkMark(post, 'on-photo')}</div>
        ${posts.map((entry, i) => action('fusion-page', postArt(entry),
          `Show ${entry.user}’s ${bev(entry.bev).name}`,
          `data-page="${i}" data-post="${entry.id}" aria-pressed="${i === index}" style="left:${points[i][0]}%;top:${points[i][1]}%"`,
          'halo-node')).join('')}
      </div>
      ${personLine(post, true)}<p class="caption">${esc(post.caption)}</p>${postActions(post)}
    </article>`;
}

const folioWeek = [
  ['Wed', '09', 'coldBrew', 'Coffee, straight up.'],
  ['Thu', '10', 'horchata', 'Cinnamon at the bottom.'],
  ['Fri', '11', 'diet', 'The perfect fizz.'],
  ['Sat', '12', 'topo', 'A quiet spot outside.'],
  ['Sun', '13', 'matcha', 'Sunday in green.'],
  ['Mon', '14', 'oat', 'Back to the usual.'],
  ['Tue', '15', 'orange', 'A glass of sunshine.'],
];
function folioHome(d) {
  const day = view(d.id).day;
  const [, , id, headline] = folioWeek.find(([, date]) => date === day);
  const post = friendPost(id);
  return `${studyHeader(d, 'THE TASTING JOURNAL')}
    <div class="folio-date fusion-line"><span>DECEMBER 2026</span><span>VOL. 01 / NO. ${day}</span></div>
    <div class="folio-week" aria-label="Choose a journal date">
      ${folioWeek.map(([label, date]) => action('study-day', `<span>${label}</span><b>${date}</b>`, `Read ${label}, December ${date}`,
        `data-day="${date}" aria-pressed="${date === day}"`)).join('')}
    </div>
    <article class="folio-page">
      <h1 aria-live="polite">${headline}</h1>${postPhoto(post, '', true)}
      <div class="folio-credit"><strong>${bev(id).name}</strong><span>${post.user} · ${post.place}</span></div>
      <p class="caption">“${esc(post.caption)}”</p>${postActions(post)}
    </article>`;
}

const nightcapOrder = ['oat', 'matcha', 'topo', 'orange'];
function nightcapHome(d) {
  const v = view(d.id), total = nightcapOrder.length - 1;
  const winner = v.champion || nightcapOrder[0], opponent = nightcapOrder[v.flight + 1];
  const finished = v.flight === total;
  const current = friendPost(v.flightPick || winner);
  return `${studyHeader(d, 'AFTER HOURS')}
    <div class="nightcap">
      <div class="fusion-line"><span>${finished ? 'YOUR FINAL PICK' : `ROUND ${twoDigits(v.flight + 1)} OF ${twoDigits(total)}`}</span>
        <span class="night-track">${nightcapOrder.slice(1).map((_, i) => `<i class="${i <= v.flight ? 'lit' : ''}"></i>`).join('')}</span>
      </div>
      <h1>${finished ? `${bev(winner).name}<em>.</em>` : 'Which would you<br>order again<em>?</em>'}</h1>
      ${finished ? `<div class="night-winner">${postPhoto(current, '', true)}
        ${action('rank-start', `Rank ${bev(winner).name} ${icon('plus')}`, 'Rank your final pick', `data-bev="${winner}"`, 'primary-button wide')}
        ${action('fusion-restart', 'Play again', 'Start over with the first pairing', '', 'text-link wide')}</div>` :
        `<div class="night-pair">${[winner, opponent].map(id => {
          const post = friendPost(id);
          return action('fusion-pick', `<img class="personal-photo" src="${post.photo}" alt="">${drinkMark(post, 'on-photo')}
            <span class="night-choice">${v.flightPick === id ? icon('check') : ''}${bev(id).name}</span>`,
            `Pick ${bev(id).name}, score ${post.score}`, `data-bev="${id}" aria-pressed="${v.flightPick === id}"`, 'night-option');
        }).join('')}</div>
        <div class="night-next"><p aria-live="polite">${v.flightPick ? `Keeping ${bev(v.flightPick).name.toLowerCase()}` : 'Your pick stays in.'}</p>
          ${action('fusion-next', `${v.flight + 1 === total ? 'Finish' : 'Next round'} ${icon('arrow')}`, 'Continue with your pick', v.flightPick ? '' : 'disabled', 'primary-button')}
        </div>`}
      <div class="night-note">${personLine(current, true)}<p class="caption">${esc(current.caption)}</p>${postActions(current)}</div>
    </div>`;
}

function trailHome(d) {
  const selected = venues.findIndex(p => p.id === view(d.id).venue);
  const site = venues[selected], post = friendPost(site.bev);
  const stops = [[19, 70], [48, 29], [80, 53]];
  const next = venues[(selected + 1) % venues.length];
  return `${studyHeader(d, 'FIELD NOTES')}
    <div class="trail">
      <div class="fusion-line"><span>RIVERSIDE / 3 STOPS</span>${icon('pin')}</div>
      <h1>A walk for two.</h1>
      <div class="trail-map" aria-label="Three stops on the Riverside walk">
        <svg viewBox="0 0 350 200" preserveAspectRatio="none" aria-hidden="true">
          <rect width="350" height="200" fill="#efeede"/>
          <g fill="#dedfca">${[0, 1, 2, 3].map(row => [0, 1, 2, 3, 4, 5].map(col =>
            `<rect x="${col * 65 - 7}" y="${row * 55 - 8}" width="53" height="43" rx="6"/>`).join('')).join('')}</g>
          <path fill="#c3d8b4" d="M123 103h54v42h-54zM188 -9h54v44h-54zM-4 48h49v42H-4z"/>
          <path d="M-14 14 330 222M0 195 295 -14" stroke="#fffdf2" stroke-width="9"/>
          <path d="M-8 178C104 129 177 247 278 147Q319 111 361 140V224H-7Z" fill="#a8cfc9"/>
          <path d="M67 140L100 119 100 95 168 58 208 83 250 83 280 106" stroke="#46613e" stroke-width="2.5" stroke-dasharray="4 5" fill="none" stroke-linecap="round"/>
          <text x="9" y="28">OLD TOWN</text><text x="134" y="128">PARK</text>
          <text x="201" y="182" transform="rotate(-12 201 182)">RIVER</text>
          <path d="M314 40l7-21 7 21-7-5z" fill="#46613e"/>
        </svg>
        ${venues.map((place, i) => action('venue', `<span>${i + 1}</span>`, `Stop ${i + 1}, ${place.name}`,
          `data-venue="${place.id}" aria-pressed="${i === selected}" style="left:${stops[i][0]}%;top:${stops[i][1]}%"`, 'trail-stop')).join('')}
      </div>
      <div class="trail-timeline">${venues.map((place, i) => action('venue', `<i></i>${place.name}`, `Visit ${place.name}`,
        `data-control="timeline" data-venue="${place.id}" aria-pressed="${i === selected}"`)).join('')}</div>
      <article class="trail-log">
        ${postPhoto(post, '', true)}
        <div><span class="tiny-label">STOP ${twoDigits(selected + 1)} / 03</span><h2 aria-live="polite">${site.name}</h2>
          <strong>${bev(site.bev).name}</strong><p class="caption">${esc(post.caption)}</p><small>${post.user}</small>
        </div>
      </article>
      ${postActions(post)}
      <div class="trail-controls">
        ${action('screen', `${icon('pin')} Open Places`, 'Open the selected stop in Places', 'data-screen="map"', 'text-link')}
        ${action('venue', `${selected === 2 ? 'Start over' : 'Next stop'} ${icon('arrow')}`, `Go to ${next.name}`, `data-control="advance" data-venue="${next.id}"`, 'text-link')}
      </div>
    </div>`;
}

function tintHome(d) {
  const v = view(d.id), mood = moods[v.mood], item = bev(mood.items[v.companion || 0]);
  const post = friendPost(item.id);
  return `${studyHeader(d, 'PICK A MOOD')}
    <div class="tint">
      <h1>What feels right?</h1>
      <div class="tint-swatches">${Object.entries(moods).map(([id, value]) =>
        action('fusion-mood', `<i>${v.mood === id ? icon('check') : ''}</i>${value.name}`, `Choose ${value.name} drinks`,
          `data-mood="${id}" aria-pressed="${id === v.mood}"`, `tint-${id}`)).join('')}</div>
      <article class="tint-feature tint-${v.mood}">
        <div class="fusion-line"><span>${mood.detail.toUpperCase()}</span><span>0${(v.companion || 0) + 1} / 02</span></div>
        ${action('detail', `<span class="tint-halo"></span>${postArt(post)}`, `Open ${item.name}`, `data-bev="${item.id}"`, 'tint-drink')}
        <div class="tint-name"><h2 aria-live="polite">${item.name}</h2>${drinkMark(post)}</div>
        <p>${esc(item.note)}</p>
        ${action('fusion-swap', `${icon('shuffle')} Try ${bev(mood.items[v.companion ? 0 : 1]).name}`, 'Swap the two drinks for this mood', '', 'tint-swap')}
      </article>
      <div class="tint-reaction">${avatar(post)}<span>${post.user}</span><p class="caption">${esc(post.caption)}</p></div>${postActions(post)}
    </div>`;
}

// Signal’s chart and linked rows also appear in Gather’s You tab.
function signalScores(items, selected, value, start = 0, select = 'fusion-bar') {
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

function signalHome(d) {
  const items = rankedBevs().slice(0, 6), selected = items.find(item => item.id === view(d.id).bar) || items[0];
  const post = state.posts.find(entry => entry.bev === selected.id) || friendPost(selected.id);
  const value = item => state.ranking[item.id]?.score || item.score;
  return `${studyHeader(d, 'TASTE INDEX')}
    <div class="signal">
      <div class="fusion-line"><span>YOUR COLLECTION</span><span>${rankedCount()} BEVS</span></div>
      <div class="signal-lead"><h1>Top six.</h1><span>SCORE / 10</span></div>
      ${signalScores(items, selected, value)}
    </div>${studyMoment(d, post, 'A note on this Bev')}`;
}

function crateHome(d) {
  const shelf = view(d.id).shelf;
  const items = shelf === 'saved' ? savedBevs() :
    shelf === 'coffee' ? bevs.filter(item => item.category === 'Coffee') : rankedBevs().slice(0, 4);
  return `${studyHeader(d, 'YOUR CABINET')}
    <div class="crate-title"><h1>Top shelf.</h1><span>${twoDigits(items.length)} BEVS</span></div>
    ${studySegment('study-shelf', [['favorites', 'Favorites'], ['coffee', 'Coffee'], ['saved', 'Saved']], shelf, 'shelf')}
    <div class="crate-grid" aria-label="Numbered drink shelves">
      ${items.length ? items.map((item, i) => {
        const saved = state.saved.has(item.id);
        const value = state.ranking[item.id]?.score || item.score;
        return `<article class="crate-cell"><span class="crate-number">${twoDigits(i + 1)}</span>
          ${iconButton('save', 'bookmark', `${saved ? 'Remove' : 'Save'} ${item.name}`, `data-bev="${item.id}" aria-pressed="${saved}"`, saved ? 'is-on' : '')}
          ${action('detail', `<span class="crate-bottle">${art(item)}</span><strong>${item.name}</strong>
            <span class="crate-rating">${drinkMark({ bev: item.id, score: value })}<small>${item.category}</small></span>`,
            `Open ${item.name}, ${value}`, `data-bev="${item.id}"`, 'crate-open')}
        </article>`;
      }).join('') : `<div class="empty-state"><p>Save a Bev to put it on this shelf.</p>
          ${action('screen', 'Browse drinks', 'Discover drinks to save', 'data-screen="discover"', 'primary-button')}</div>`}
    </div>
    ${studyMoment(d, state.posts[0] || friendPost('matcha'), state.posts.length ? 'Your latest tasting' : 'From a friend’s shelf')}`;
}

function frameHome(d) {
  const posts = viewerPosts(d), index = view(d.id).focus, post = posts[index];
  return `${studyHeader(d, 'CONTACT SHEET')}
    <article class="frame">
      <div class="frame-top"><h1 aria-live="polite">${bev(post.bev).name}</h1>${viewerControls(index, posts.length)}</div>
      <div class="frame-print">${postPhoto(post, '', true)}</div>
      <div class="frame-strip" aria-label="Choose a frame">
        ${posts.map((item, i) => action('fusion-page', `<span>${item.photo ? `<img class="personal-photo" src="${item.photo}" alt="">` : art(bev(item.bev))}</span>
          <small>${twoDigits(i + 1)}</small>`, `Show frame ${i + 1}, ${bev(item.bev).name}`,
          `data-page="${i}" data-post="${item.id}" aria-pressed="${index === i}"`)).join('')}
      </div>
      ${personLine(post, true)}<p class="caption">${esc(post.caption)}</p>${postActions(post)}
    </article>`;
}

function clubHome(d) {
  const seats = ['matcha', 'oat', 'topo', 'diet'].map(friendPost);
  const post = seats.find(item => item.id === view(d.id).seat) || seats[0];
  const replies = state.comments[post.id] || [];
  return `${studyHeader(d, 'YOUR PEOPLE')}
    <div class="club">
      <h1>At the table.</h1>
      <div class="club-seats" aria-label="Choose a friend’s seat">${seats.map(item => action('fusion-seat',
        `${avatar(item)}<span>${item.user.split(' ')[0]}</span>`, `See what ${item.user} is drinking`,
        `data-post="${item.id}" aria-pressed="${item === post}"`)).join('')}</div>
      <article class="club-bubble">
        <div class="club-byline">${action('person', post.user, `Visit ${post.user}`, `data-post="${post.id}"`)}
          <span>${postTime(post)} · ${post.place}</span></div>
        <p class="caption" aria-live="polite">${esc(post.caption)}</p>
        ${postPhoto(post, '', true)}
        <div class="club-actions"><h2>${bev(post.bev).name}</h2>${postActions(post, true)}</div>
      </article>
      ${replies.length ? `<p class="club-reply">${esc(replies.at(-1))}</p>` : ''}
      ${action('comments', `<span>Reply to ${post.user.split(' ')[0]}…</span>${icon('arrow')}`,
        `Reply to ${post.user}`, `data-control="reply" data-post="${post.id}"`, 'club-compose')}
    </div>`;
}

function briefPosts() {
  return [...state.posts, ...fusionPosts.slice(0, seedPosts.length)];
}
function briefHome(d) {
  const v = view(d.id), posts = briefPosts();
  const read = v.read || new Set();
  const active = v.story === undefined ? posts[0].id : v.story;
  return `${studyHeader(d, '')}
    <section class="brief">
      <div class="fusion-line"><span>THE DAILY EDITION</span><span>${read.size} OF ${posts.length} READ</span></div>
      <h1>${read.size === posts.length ? 'All caught up.' : 'Today’s pour.'}</h1>
      <div class="brief-progress">${posts.map(post => `<i class="${read.has(post.id) ? 'read' : ''}"></i>`).join('')}</div>
      ${posts.map((post, i) => {
        const open = active === post.id;
        return `<article class="brief-entry">
          ${action('fusion-story', `<span class="brief-num">${read.has(post.id) ? icon('check') : twoDigits(i + 1)}</span>
            <span class="brief-title"><strong>${bev(post.bev).name}</strong><small>${esc(post.user)} · ${postTime(post)}</small></span>
            ${drinkMark(post)}${icon(open ? 'down' : 'chevron')}`, `${open ? 'Close' : 'Open'} ${bev(post.bev).name} by ${post.user}${read.has(post.id) ? ', read' : ''}`,
            `data-post="${post.id}" aria-expanded="${open}"`, 'brief-row')}
          ${open ? `<div class="brief-body">${postPhoto(post)}<p class="caption">${esc(post.caption)}</p>${postActions(post)}
            ${action('fusion-read', `${read.has(post.id) ? 'Next story' : 'Mark as read'} ${icon('arrow')}`,
              'Continue to the next unread story', `data-post="${post.id}"`, 'text-link')}</div>` : ''}
        </article>`;
      }).join('')}
      ${read.size === posts.length ? action('fusion-replay', 'Read again', 'Start the edition again', '', 'secondary-button wide') : ''}
    </section>`;
}

function fusionHome(d) {
  const homes = {
    halo: haloHome, folio: folioHome, nightcap: nightcapHome, trail: trailHome, tint: tintHome,
    signal: signalHome, crate: crateHome, frame: frameHome, club: clubHome, brief: briefHome,
  };
  return homes[d.id](d);
}
function fusionAction(name, button, dir) {
  if (!name.startsWith('fusion-')) return false;
  const v = view(dir), { page, bev: bevId, mood, post } = button.dataset;
  let focus;
  if (name === 'fusion-page') {
    v.focus = Number(page);
    if (button.dataset.control) focus = { direction: dir, selector: `[data-control="${button.dataset.control}"]` };
  } else if (name === 'fusion-pick') v.flightPick = bevId;
  else if (name === 'fusion-next') {
    v.champion = v.flightPick;
    v.flightPick = null;
    v.flight++;
    focus = { direction: dir, selector: v.flight === nightcapOrder.length - 1 ? '.night-winner button' : '.night-option' };
  } else if (name === 'fusion-restart') {
    v.flight = 0;
    v.champion = v.flightPick = null;
    focus = { direction: dir, selector: '.night-option' };
  } else if (name === 'fusion-mood') {
    v.mood = mood;
    v.companion = 0;
  } else if (name === 'fusion-swap') v.companion = v.companion ? 0 : 1;
  else if (name === 'fusion-bar') v.bar = bevId;
  else if (name === 'fusion-seat') v.seat = post;
  else if (name === 'fusion-story') {
    v.story = button.getAttribute('aria-expanded') === 'true' ? null : post;
  } else if (name === 'fusion-read') {
    (v.read ||= new Set()).add(post);
    v.story = briefPosts().find(item => !v.read.has(item.id))?.id || null;
    focus = { direction: dir, selector: v.story ? '.brief-row[aria-expanded=true]' : '[data-action=fusion-replay]' };
  } else if (name === 'fusion-replay') {
    v.read = new Set();
    v.story = undefined;
    focus = { direction: dir, selector: '.brief-row[aria-expanded=true]' };
  }
  render({ focus });
  if (name === 'fusion-read' || name === 'fusion-story' || name === 'fusion-replay') {
    const pane = root.querySelector(`.live-device[data-direction="${dir}"] .app-content`);
    const row = pane.querySelector('.brief-row[aria-expanded=true]');
    if (row) pane.scrollTop += row.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8;
    else if (name === 'fusion-read') pane.scrollTop = 0;
  }
  return true;
}
