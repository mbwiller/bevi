// 60 · Gather. The feed, shelves and rankings use the same demo posts and
// bookmarks. A shelf stores drink IDs, so a re-rank updates every shelf at once.
const gatherDefaults = [
  { id: 'alcohol', name: 'Alcohol', drinks: ['margarita', 'guinness', 'martini'] },
  { id: 'soda', name: 'Soda', drinks: ['diet', 'sprite', 'poppi'] },
  { id: 'cafe', name: 'Café', drinks: ['oat', 'matcha', 'coldBrew'] },
  { id: 'more', name: 'More drinks', drinks: ['topo', 'orange', 'horchata'] },
];
function gatherScore(id) {
  return state.ranking[id]?.score ||
    (initiallyRanked.has(id) || gatherExtras.includes(bev(id)) ? bev(id).score : null);
}
function gatherRanked(shelf) {
  return gatherCatalog.filter(item => gatherScore(item.id) && (!shelf || shelf.drinks.includes(item.id)))
    .sort((a, b) => Number(gatherScore(b.id)) - Number(gatherScore(a.id)));
}
function gatherGroups(v) {
  return [...(v.customShelves || []), ...gatherDefaults.map(shelf => ({
    ...shelf, drinks: shelf.drinks.filter(id => gatherScore(id) || state.saved.has(id)),
  }))];
}
function gatherPostAdded(id) {
  const v = view('gather');
  v.friend = 'all';
  v.bar = id;
  v.rankingShelf = 'all';
  v.list = 'bevd';
}
function gatherHeader(title = '', extra = '') {
  return `<header class="gather-header">
    ${title ? `<h1>${title}</h1>` : appBrand()}
    ${extra}${iconButton('screen', 'search', 'Find a Bev', 'data-screen="discover"')}
    ${title ? '' : iconButton('notifications', 'bell', 'Open activity') }${appMenu()}
  </header>`;
}

mixHomes.gather = v => {
  const active = v.friend || 'all';
  const people = [{user:'Everyone', initials:'all'}, ...loopPeople().slice(1)];
  const posts = loopFeed().filter(post => active === 'all' || post.initials === active);
  return `<div class="mix-page gather-feed">
    ${gatherHeader()}
    <nav class="gather-friends" aria-label="Filter the feed by friend">
      ${people.map(person => {
        const all = person.initials === 'all';
        const seen = !all && person.posts.every(post => v.seen?.includes(post.id));
        return mixButton('friend',
          `<span class="loop-ring">${all ? icon('users') : portrait(person)}</span>${person.user.split(' ')[0]}`,
          all ? 'Show all posts' : 'See tastings by ' + person.user, mixChoice(person.initials, active), seen ? 'caught-up' : '');
      }).join('')}
    </nav>
    <section aria-label="Tastings" class="gather-stream">
      ${posts.map(gatherPost).join('')}
    </section>
    ${active !== 'all' ? mixButton('friend', 'Back to everyone', 'Show all posts', 'data-choice="all"', 'gather-all') : ''}
  </div>`;
};
function gatherPost(post) {
  const own = post.initials === demoMe.initials;
  const name = own ? 'your post' : post.user.split(' ')[0];
  const reply = state.comments[post.id]?.at(-1);
  return `<article class="gather-post" data-entry="${post.id}">
    <div class="gather-bubble">
      <div class="gather-byline">${loopByline(post)}
        ${action('loop-story', `${icon('picture')} Story`, 'Open story by ' + post.user, `data-post="${post.id}" data-control="story"`)}
      </div>
      ${post.caption ? `<p class="caption">${esc(post.caption)}</p>` : ''}
      <div class="gather-photo">
        ${action('loop-story', loopMedia(post), 'View ' + appLabel(post.bev) + ' story',
          `data-post="${post.id}" data-bev="${post.bev}"`, 'loop-media')}
        ${mixDetail(post.bev, `<strong>${appLabel(post.bev)}</strong>${drinkMark(post)}`, 'gather-tag')}
      </div>
      ${postActions(post)}
    </div>
    ${reply ? `<p class="gather-reply"><strong>You</strong> ${esc(reply)}</p>` : ''}
    ${action('comments', `<span>${own ? 'Add a comment' : 'Reply to ' + name}…</span>${icon('send')}`,
      'Reply to ' + name, `data-control="reply" data-post="${post.id}"`, 'gather-compose')}
  </article>`;
}

function gatherPersonalScore(id) {
  const value = gatherScore(id);
  return value ? mixButton('rankings', `${icon('chart')} Your score · ${value} ${icon('arrow')}`,
    'See ' + appLabel(id) + ' in your rankings', `data-shelf="all" data-bev="${id}"`, 'gather-see-ranks') : '';
}

function gatherShelves(d) {
  const v = view(d.id), saved = savedBevs();
  return `${gatherHeader('Shelves', mixButton('edit', `${icon('plus')} New`, 'Create a shelf', '', 'gather-new'))}
    ${studySegment('list-tab', [['bevd','My shelves'], ['saved', 'Want to Try · ' + saved.length]], v.list, 'tab')}
    ${v.list === 'saved' ? saved.length
      ? `<div class="ranked-list app-library-items">${saved.map(item => appLibraryCard(d, item, 'saved')).join('')}</div>`
      : `<div class="empty-state">${icon('bookmark')}<h2>No saved drinks yet</h2>
        ${action('screen', 'Find a drink', 'Open discovery', 'data-screen="discover"', 'primary-button')}</div>`
      : `<div class="gather-shelves">${gatherGroups(v).map(gatherShelf).join('')}</div>`}`;
}
function gatherShelf(shelf) {
  const {id, name, drinks} = shelf;
  return `<section class="gather-shelf" data-shelf="${id}">
    ${mixButton('open', `<strong>${esc(name)}</strong><small>${drinks.length} ${drinks.length === 1 ? 'Bev' : 'Bevs'}</small>${icon('chevron')}`,
      'Open ' + name + ' shelf', `data-shelf="${id}"`, 'gather-shelf-label')}
    <div class="gather-display">
      ${drinks.slice(0,3).map(id => {
        const item = bev(id), value = gatherScore(id);
        const status = value ? 'Your score ' + value : state.saved.has(id) ? 'Want to Try' : 'Unranked';
        return action('detail', `<span>${art(item)}</span>
          <strong>${item.name}</strong><small>${value || (state.saved.has(id) ? icon('bookmark') : '–')}</small>`,
          item.name + ', ' + status, `data-bev="${id}"`);
      }).join('')}
    </div>
  </section>`;
}
function gatherShelfSheet(shelf) {
  const { id, name, drinks, custom } = shelf;
  const ranks = gatherRanked(shelf);
  return {
    title: name + ' shelf', cls: 'gather-shelf-sheet',
    body: `<div class="gather-shelf-head"><h2 id="sheet-title-gather">${esc(name)}</h2>
      ${custom ? mixButton('edit', 'Edit', 'Edit this shelf', `data-shelf="${id}"`) : ''}</div>
      <p>${ranks.length} ranked · ${drinks.filter(id => state.saved.has(id)).length} on Want to Try</p>
      ${ranks.length ? mixButton('rankings', `${icon('chart')} See rankings in You ${icon('arrow')}`,
        'Show rankings for ' + name, `data-shelf="${id}"`, 'gather-see-ranks') : ''}
      ${drinks.map(key => {
        const item = bev(key), value = gatherScore(key);
        return `<div class="gather-item">
          ${mixDetail(key, `${art(item)}<span><strong>${item.name}</strong><small>${value ? 'Your score · ' + value : 'Unranked'}</small></span>`)}
          ${appRank(key, value ? 'Re-rank' : 'Rank', 'lib-rank') }${appBookmark(key)}
        </div>`;
      }).join('')}`,
  };
}
function gatherEditor(shelf) {
  const title = shelf ? 'Edit shelf' : 'New shelf';
  return {
    title, cls: 'gather-editor',
    body: `<h2 id="sheet-title-gather">${title}</h2>
      <form data-form="gather-shelf">
        <label>Shelf name<input type="text" autocomplete="off" name="title" maxlength="32" required
          value="${esc(shelf?.name)}" placeholder="Weekend favorites"></label>
        <fieldset><legend>Choose drinks</legend>
          ${gatherCatalog.map(item => `<label>${art(item)}<span>${item.name}</span>
            <input type="checkbox" name="drink" value="${item.id}" ${shelf?.drinks.includes(item.id) ? 'checked' : ''}></label>`).join('')}
        </fieldset>
        <p class="gather-error" role="alert"></p>
        <button type="submit" class="primary-button wide">${shelf ? 'Save changes' : 'Create shelf'}</button>
        ${shelf ? mixButton('remove', 'Delete shelf', 'Delete this shelf', `data-shelf="${shelf.id}"`, 'text-link wide') : ''}
      </form>`,
  };
}
function submitGatherShelf(event) {
  event.preventDefault();
  const v = view('gather'), form = event.target, data = new FormData(form);
  const name = data.get('title').trim().replace(/\s+/g, ' '), drinks = data.getAll('drink');
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const id = state.sheet.shelf;
  const duplicate = gatherGroups(v).some(s => s.id !== id && normalize(s.name) === normalize(name));
  if (!name || duplicate || !drinks.length) {
    const error = form.querySelector('.gather-error');
    error.textContent = !name ? 'Name your shelf first.' : duplicate ? 'You already have a shelf with this name.' :
      'Choose at least one drink.';
    form.querySelector('fieldset').before(error);
    form.querySelector(!name || duplicate ? '[name="title"]' : '[name="drink"]').focus({preventScroll:true});
    error.scrollIntoView({block:'center'});
    return;
  }
  const shelves = v.customShelves ||= [];
  const current = shelves.find(s => s.id === id);
  if (current) Object.assign(current, {name, drinks});
  else {
    v.nextShelf = (v.nextShelf || 0) + 1;
    shelves.unshift({id: 'mine-' + v.nextShelf, name, drinks, custom:true});
  }
  v.list = 'bevd';
  closeSheet();
  const key = id || 'mine-' + v.nextShelf;
  const row = root.querySelector(`.live-device .gather-shelf-label[data-shelf="${key}"]`);
  row?.focus({preventScroll:true});
  row?.scrollIntoView({block:'nearest'});
  toast(current ? 'Shelf updated.' : 'Shelf created in this demo.');
}
mixSheets.gather = (v, s) => {
  const shelf = gatherGroups(v).find(group => group.id === s.shelf);
  if (s.mode === 'edit') return gatherEditor(shelf);
  if (s.mode === 'remove') return {
    title: 'Delete shelf',
    body: `<h2 id="sheet-title-gather">Delete “${esc(shelf.name)}”?</h2>
      <p>Your drinks, rankings and posts stay where they are.</p>
      <div class="sheet-button-row">
        ${mixButton('edit','Cancel','Keep this shelf',`data-shelf="${shelf.id}"`,'secondary-button')}
        ${mixButton('delete','Delete shelf','Confirm delete shelf',`data-shelf="${shelf.id}"`,'primary-button')}
      </div>`,
  };
  return gatherShelfSheet(shelf);
};


function gatherProfile(d) {
  const v = view(d.id), ranks = gatherRanked();
  const groups = gatherGroups(v);
  const group = groups.find(shelf => shelf.id === v.rankingShelf);
  const items = group ? gatherRanked(group) : ranks;
  const selected = items.find(item => item.id === v.bar) || items[0];
  // The ranked list can be longer than the handset-wide chart. Keep the
  // selected drink in view and preserve its actual position in the ranking.
  const start = selected ? Math.floor(items.indexOf(selected) / 6) * 6 : 0;
  const count = Math.min(6, items.length - start);
  const heading = start ? `Ranks ${start + 1}–${start + count}` : count === 6 ? 'Top six.' : `Top ${count}.`;
  const activity = v.profile === 'activity';
  return `<header class="gather-you">
    ${portrait(demoMe)}
    <div><h1>${demoMe.user}</h1><span>@alex</span></div>
    <div class="profile-stats"><span><strong>${ranks.length}</strong>ranked</span>
      <span><strong>${state.posts.length}</strong>${state.posts.length === 1 ? 'post' : 'posts'}</span></div>
    ${appMenu()}
  </header>
  ${studySegment('profile-tab', [['top','Rankings'], ['activity','My posts']], v.profile, 'tab')}
  ${activity ? `<div class="study-profile-moments">${state.posts.length
    ? state.posts.map(post => studyMoment(d, post, appLabel(post.bev))).join('')
    : `<div class="empty-state">${icon('camera')}<h2>No posts yet</h2>
        ${action('rank-start','Rank a Bev','Start a ranking','','primary-button')}</div>`}</div>`
    : `<section class="signal" aria-label="Your rankings">
      <div class="gather-filter">
        <label>${icon('shelves')}<select data-select="gather-group" aria-label="Filter rankings by shelf">
          <option value="all">All shelves</option>
          ${groups.map(s => `<option value="${s.id}" ${group === s ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
        </select>${icon('down')}</label>
        <span>Score / 10</span>
      </div>
      ${items.length ? `<div class="signal-lead"><h2>${heading}</h2>
        ${start ? mixButton('bar', 'Back to top', 'Show your six highest scores', `data-bev="${items[0].id}" data-control="top"`) : ''}
      </div>
      <div class="gather-scores" style="--bars:${count}">
        ${signalScores(items, selected, item => gatherScore(item.id), start, 'mix-bar')}
      </div>`
      : `<div class="empty-state">${icon('chart')}<h2>No scores yet</h2>
        <p>Rank a drink from this shelf to see it here.</p>
        ${mixButton('open', 'Open shelf', 'Open this shelf', `data-shelf="${group.id}"`, 'primary-button')}</div>`}
    </section>`}`;
}
function filterGatherRankings(group) {
  const v = view('gather');
  v.rankingShelf = group;
  v.bar = null;
  v.profile = 'top';
}
mixActions.gather = (name, button, v) => {
  const { choice, shelf, bev: id, control } = button.dataset;
  if (name === 'friend') {
    v.friend = choice;
    mixRender('gather', `.gather-friends [data-choice="${choice}"]`, '.gather-post');
    root.querySelector('.live-device .gather-feed').parentElement.scrollTop = 0;
  } else if (name === 'bar') {
    v.bar = id;
    mixRender('gather', `.signal-chart [data-bev="${id}"]`, '.signal-readout');
    if (control) {
      root.querySelector('.live-device .theme-gather .app-content').scrollTop = 0;
    }
  } else if (name === 'rankings') {
    filterGatherRankings(shelf);
    v.bar = id;
    setScreen('profile');
  } else if (name === 'delete') {
    v.customShelves = v.customShelves.filter(s => s.id !== shelf);
    if (v.rankingShelf === shelf) filterGatherRankings('all');
    state.focusReturn = {direction: 'gather', selector: '.gather-new'};
    closeSheet();
    toast('Shelf deleted. Your rankings are unchanged.');
  } else {
    openSheet('gather', 'app-mix', {mode:name, shelf});
  }
};
