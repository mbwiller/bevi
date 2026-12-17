// 40 · Echo. Deterministic sample picks with a reason for each pairing.
const echoPicks = {
  Fizzy: [
    ['topo','Tight bubbles and a mineral finish, with no sweetness.'],
    ['poppi','A tart strawberry soda with a little lemon at the end.'],
    ['diet','Bubbles with a sharper finish. Eli likes it straight from the fridge.'],
  ],
  Creamy: [
    ['horchata','A silky rice drink with a hint of cinnamon.'],
    ['oat','A soft layer of oat milk smooths out the espresso.'],
    ['matcha','An earthy tea with a creamy finish.'],
  ],
  Bright: [
    ['orange','Cold citrus with a bright, clean finish.'],
    ['poppi','A punch of lemon lifts the strawberry.'],
    ['topo','Crisp mineral water with a quick bite of fizz.'],
  ],
  Bold: [
    ['coldBrew','A full roast served black, with a long finish.'],
    ['diet','A brisk cola bite and plenty of bubbles.'],
    ['matcha','A strong green tea with a pleasantly bitter edge.'],
  ],
};
function echoDrop() {
  return `<svg viewBox="0 0 120 120" class="echo-drop" aria-hidden="true">
    <path d="M56 9Q60 4 64 9C83 33 102 53 102 71A42 42 0 0 1 18 71C18 53 37 33 56 9Z" fill="currentColor"/>
    <g fill="none" stroke="#097dea" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M37 63c19-26 27 22 46-4M37 79c19-26 27 22 46-4"/>
    </g>
  </svg>`;
}
function echoWaves() {
  return `<svg class="echo-waves" viewBox="0 0 400 400" aria-hidden="true">
    <g fill="none" stroke="currentColor">
      ${[102,119,148,161,187,213].map((r,i)=>`<circle cx="200" cy="200" r="${r}" opacity="${[.71,.55,.3,.23,.18,.13][i]}" stroke-width="${i%2 ? 1 : 1.5}"/>`).join('')}
      <circle cx="200" cy="200" r="132" stroke-width="3" stroke-dasharray="1 7" opacity=".6"/>
    </g>
    <g fill="currentColor">
      ${Array.from({length:45},(_,i)=>`<circle cx="200" cy="${8+i*13%91}" r="${.6+i%4/2}" transform="rotate(${i*132.62} 200 200)" opacity="${.12+(i%6)*.13}"/>`).join('')}
      <path d="M89 67q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10M338 217q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11M134 320q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8"/>
    </g>
  </svg>`;
}
function echoHome(d) {
  const v = view(d.id), mood = v.craving || 'Fizzy', found = v.match;
  const [id, reason] = found ? echoPicks[found.mood][found.index] : ['diet', ''];
  const post = appFriend(id);
  return `<section class="echo ${found ? 'has-pick' : ''}">
    <header>${appBrand()}
      ${action('echo-history', `${icon('history')} History`, 'View previous matches')}
      ${appMenu()}
    </header>
    <div class="echo-focus">
      <div class="echo-heading">
        <small>${found ? `${mood} pick · ${bev(id).brand === appLabel(id) ? bev(id).category : bev(id).brand}` : 'What are you craving?'}</small>
        <h1 aria-live="polite">${found ? appLabel(id) : 'Tap for a match'}</h1>
      </div>
      <div class="echo-orbit">
        ${echoWaves()}
        ${found ? action('detail', everydayProduct(bev(id)), 'Open ' + appLabel(id), `data-bev="${id}"`, 'echo-result')
          : action('echo-match', echoDrop(), 'Find a ' + mood.toLowerCase() + ' drink', '', 'echo-button')}
      </div>
      ${found ? `<p class="echo-reason">${reason}</p>
        <div class="echo-actions">
          ${action('echo-match', `${icon('shuffle')} Another`,'Find another ' + mood.toLowerCase() + ' pick')}
          ${appRank(id, 'Tried it', 'echo-rank')}
        </div>` : ''}
    </div>
    <div class="echo-bottom">
      <div class="echo-moods" role="group" aria-label="Pick a craving">
        ${Object.keys(echoPicks).map(name => action('echo-mood', name, 'Choose ' + name,
          `data-mood="${name}" aria-pressed="${name === mood}"`)).join('')}
      </div>
      ${found ? appFooter(post) :
      `<div class="echo-recent">
        ${action('detail', `${portrait(post)}<span><small>${post.user.split(' ')[0]}’s pick</small>
          <strong>${appLabel(id)}</strong></span>`, 'See ' + appLabel(id), `data-bev="${id}"`)}
        ${drinkMark(post)}${postActions(post,true)}
      </div>`}
    </div>
  </section>`;
}
function echoHistory(d) {
  const history = view(d.id).matches || [];
  return { title: 'Match history', cls: 'echo-history', body: `<h2 id="sheet-title-echo">Match history</h2>
    ${history.length ? history.map(({mood,index},i)=>{
      const id = echoPicks[mood][index][0];
      return action('echo-restore', `${everydayProduct(bev(id))}<span>${appLabel(id)}<small>${mood} · ${bev(id).brand}</small></span>${icon('arrow')}`,
        'Revisit ' + appLabel(id), `data-page="${i}"`);
    }).join('') : `<p>Tap the drop to get your first match.</p>
      ${action('close-sheet','Find a match','Back to the drop','','primary-button wide')}`}` };
}
function echoAction(name, button, v) {
  if (name === 'echo-history') return openSheet('echo','app-history');
  if (name === 'echo-restore') {
    v.match = v.matches[button.dataset.page];
    v.craving = v.match.mood;
    state.sheet = null;
  } else if (name === 'echo-mood') {
    v.craving = button.dataset.mood;
    v.match = null;
  } else {
    const mood = v.craving || 'Fizzy', matches = v.matches ||= [];
    const last = v.match || matches.find(match => match.mood === mood);
    const index = ((last?.index ?? -1) + 1) % echoPicks[mood].length;
    v.match = {mood,index};
    v.matches = [v.match, ...matches.filter(m => m.mood !== mood || m.index !== index)];
  }
  render({focus:{direction:'echo', selector: v.match ? '.echo-result' : '.echo-button'}});
  appMotion('.live-device .echo-orbit', [{transform:'scale(.75)',opacity:.4},{transform:'scale(1)',opacity:1}],380);
}
