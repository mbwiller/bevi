// 45 · Rally. Each friend's story awards points at most once, in any order.
const rallyStories = [
  ['oat','Which side has the espresso?', ['Left','Right'],0,'Look for the caramel-colored latte.', 'The latte on the left has espresso and oat milk.'],
  ['matcha','Where does that green come from?', ['Mint syrup','Tea leaves'],1,'The leaves are ground into a powder.', 'Matcha gets its color from powdered green tea.'],
  ['topo','What’s making those bubbles?', ['Carbonation','Sugar'],0,'Unsweetened water can be fizzy too.', 'Carbon dioxide gives this mineral water its fizz.'],
  ['diet','What’s the “Diet” swap?', ['No caffeine','No sugar'],1,'Think about the sweetener.', 'This cola uses a sugar substitute.'],
];
function rallyHome(v) {
  const i = v.story || 0, done = v.solved || [];
  const [id,question,answers,correct,hint,fact] = rallyStories[i], friend = appFriend(id);
  const solved = done.includes(i), finished = done.length === rallyStories.length;
  const earned = mixHead(`${icon('star')} ${done.length*10} XP`);
  if (v.prize) return `<section class="mix-page rally">${earned}<div class="mix-result rally-prize">
    ${questBuddy()}<h1>Story star!</h1><p>Four friends, four clues. You earned 40 XP.</p>
    ${mixButton('review','See stories','Review completed stories','','primary-button')}
    ${mixButton('restart','Play again','Restart the challenge','','text-link')}
  </div>${mixFooter(id)}</section>`;
  return `<section class="mix-page rally">
    ${earned}
    <div class="rally-people" role="group" aria-label="Friend challenges">
      ${rallyStories.map(([bevId],n)=>{
        const post = appFriend(bevId), name = post.user.split(' ')[0], earned = done.includes(n);
        return mixButton('story',`<span>${portrait(post)}${earned?icon('check'):''}</span>${name}`,
          name+(earned?', solved':', play story'),mixChoice(n,i),earned?'rally-complete':'');
      }).join('')}
    </div>
    <div class="rally-photo">${mixPhoto(id)}
      <div class="rally-overlay">${mixByline(id)}${mixDetail(id,drinkMark(friend))}</div>
      <div class="rally-status">${solved ? icon('check')+' Solved' : '+10 XP'}</div>
      ${questBuddy()}
    </div>
    <section class="rally-quiz" aria-live="polite">
      <div class="rally-kicker">STORY QUIZ · ${done.length} / 4</div>
      ${solved ? `<h1>${answers[correct]}!</h1><p>${fact}</p>
        ${mixButton('next', (finished?'Collect badge':'Next story')+icon(finished?'trophy':'arrow'),
          finished?'Collect your badge':'Next unsolved story','','mix-go')}`
      : `<h1>${question}</h1>${v.miss ? `<p>Try again. ${hint}</p>`:''}
        <div class="mix-pair">${answers.map((answer,n)=>mixButton('guess',answer,'Choose '+answer,`data-choice="${n}"`)).join('')}</div>`}
    </section>
    <div class="rally-bottom">${postActions(friend)}</div>
  </section>`;
}
function rallyAction(name, button, v) {
  const i = v.story || 0, solved = v.solved ||= [];
  v.miss = false;
  if (name==='story') v.story = Number(button.dataset.choice);
  if (name==='guess') {
    if (Number(button.dataset.choice)!==rallyStories[i][3]) v.miss = true;
    else if (!solved.includes(i)) solved.push(i);
  }
  if (name==='next') {
    const next = rallyStories.findIndex((_,n)=>!solved.includes(n));
    if (next<0) v.prize = true;
    else v.story = next;
  }
  if (name==='review' || name==='restart') {
    v.prize = false;
    v.story = 0;
    if (name==='restart') v.solved = [];
  }
  mixRender('rally',v.miss ? null : '.rally-prize button, .rally-quiz button',name==='guess'?'.rally-photo .quest-buddy':'.rally-photo');
}

// 53 · Bingo. Only the center tile is free. A reply stays with its request.
const bingoTiles = [
  ['MC','Cola','A sugar-free cola for movie night?', 'diet','topo','orange','#ffe0e7'],
  ['TP','Coffee','I’d love iced coffee with oat milk.', 'oat','coldBrew','horchata','#ffe7cb'],
  ['NB','Tea','Anything made from powdered green tea?', 'matcha','oat','poppi','#d9f1ce'],
  ['EB','Bubbles','What’s a fizzy water with no fruit flavor?', 'topo','diet','poppi','#d8edff'],
  null,
  ['MC','Citrus','I need orange juice for brunch.', 'orange','matcha','poppi','#fff3bb'],
  ['NB','Spice','Which rice drink has cinnamon?', 'horchata','topo','oat','#ffebcf'],
  ['EB','Berry','I’m craving a strawberry soda.', 'poppi','diet','matcha','#ffdae9'],
  ['TP','Roast','A bottled black coffee for the train?', 'coldBrew','oat','horchata','#e5ddff'],
];
const bingoLines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function bingoHome(v) {
  const tiles = v.tiles || [4], lines = bingoLines.filter(line=>line.every(key=>tiles.includes(key)));
  const marked = lines.flat();
  return `<section class="mix-page bingo">
    ${mixHead(mixButton('replies',`${icon('send')} Replies · ${tiles.length-1}`,'View demo replies'))}
    <div class="bingo-title"><span>THE FRIENDS EDITION</span>
      <h1>${Array.from('BINGO').map(c=>`<i>${c}</i>`).join('')}</h1>
      <p aria-live="polite">${lines.length ? `${lines.length} line${lines.length===1?'':'s'} complete! · ${tiles.length-1} of 8 picks` : 'Answer requests to get three in a row.'}</p>
    </div>
    <div class="bingo-board">
      ${bingoTiles.map((tile,i)=>{
        if (!tile) return `<div class="bingo-free">${questBuddy()}<span>FREE</span></div>`;
        const [who,title] = tile, color = tile[6], person = roundsContact(who);
        const state = tiles.includes(i)?'answered':'open';
        return mixButton('open',`${portrait(person)}${everydayProduct(bev(tile[3]))}<strong>${title}</strong>
          ${tiles.includes(i)?icon('check'):''}`,`${person.user}, ${title}, ${state}`,`data-page="${i}" style="--tile:${color}"`,
          `bingo-tile ${state}${marked.includes(i)?' won':''}`);
      }).join('')}
    </div>
    <div class="bingo-progress">${mixSteps(8,tiles.length-1)}
      ${mixButton(tiles.length===9?'restart':'open',tiles.length===9?'Play again':`Next request ${icon('arrow')}`,
        tiles.length===9?'Reset bingo':'Next open request','','mix-go')}</div>
    ${mixFooter('matcha','Theo’s pick')}
  </section>`;
}
function bingoSheet(v,s) {
  if (s.replies) return { title:'Demo replies', cls:'bingo-sheet', body:`<h2 id="sheet-title-bingo">Your replies</h2>
    <p>Only in this demo. No messages were sent.</p>
    ${(v.tiles || []).length>1?v.tiles.slice(1).map(i=>{
      const [who,,,id] = bingoTiles[i];
      return mixButton('open',`${portrait(roundsContact(who))}<strong>${appLabel(id)}</strong> for ${roundsContact(who).user.split(' ')[0]} ${icon('arrow')}`,
        'Review '+appLabel(id),`data-page="${i}"`,'bingo-review');
    }).join(''):'<p>Choose a square and help a friend find a drink.</p>'}` };
  const [who,,question,answer,other,third] = bingoTiles[s.page], person = roundsContact(who);
  const done = v.tiles.includes(s.page), ids = [other,third];
  ids.splice((s.page+1)%3,0,answer);
  return {title:'Friend request', cls:'bingo-sheet', body:`
    <div class="bingo-ask">${portrait(person)}${person.user} asks</div>
    <h2 id="sheet-title-bingo">${question}</h2>
    ${done ? `<div class="bingo-answered">${everydayProduct(bev(answer))}<strong>You picked ${appLabel(answer)}</strong></div>
      ${appRank(answer,'Rank this Bev','mix-go')}${mixButton('board','Back to board','Return to bingo','','text-link wide')}` :
      `<p>Choose a demo reply. No one will be contacted.</p>
      ${ids.map(id=>mixButton('reply',`${everydayProduct(bev(id))}${appLabel(id)}${icon('send')}`,
        'Pick '+appLabel(id),`data-bev="${id}"`,'bingo-option')).join('')}
      <p role="status">${s.miss ? 'Try another. Look for the ingredient or drink type in the request.' : ''}</p>`}` };
}
function bingoAction(name,button,v) {
  const tiles = v.tiles ||= [4];
  if (name==='replies') return openSheet('bingo','app-mix',{replies:true});
  if (name==='open') {
    const page = Number(button.dataset.page ?? bingoTiles.findIndex((_,i)=>!tiles.includes(i)));
    if (bingoTiles[page]) openSheet('bingo','app-mix',{page});
    return;
  }
  if (name==='reply') {
    const i = state.sheet.page;
    if (bingoTiles[i][3]!==button.dataset.bev) { state.sheet.miss = true; render(); return; }
    if (!tiles.includes(i)) tiles.push(i);
    toast('Square earned for '+appLabel(button.dataset.bev)+'.');
  }
  if (name==='restart') { v.tiles = [4]; return mixRender('bingo','.bingo-tile'); }
  closeSheet();
}

// 58 · Climb uses the same week and scores as Pulse. Rounded points are the
// source of the clues so any visible ties are accepted.
function climbWeek(id) {
  const week = pulseHistory[id].slice(-7).map(n=>Math.round(n*10));
  const changes = week.map((n,i)=>i===0 ? -Infinity : n-week[i-1]);
  const high = Math.max(...week), low = Math.min(...week), rise = Math.max(...changes);
  const answers = [week.map(n=>n===high),week.map(n=>n===low),changes.map(n=>n===rise)];
  const coords = week.map((n,i)=>[26+i*51,214-146*(n-low)/Math.max(1,high-low)]);
  return {week,answers,coords};
}
const climbDays = ['Fri','Sat','Sun','Mon','Tue','Wed','Thu'];
const climbTasks = ['Find the highest score','Find the lowest score','Find the biggest daily rise'];
function climbMountain(coords) {
  const path = coords.map(point=>point.join(',')).join(' ');
  return `<svg viewBox="0 0 358 292" class="climb-map" preserveAspectRatio="none" aria-hidden="true">
    <circle cx="278" cy="62" r="37" fill="#ffe996"/>
    <path fill="#fff" d="M-6 90q0-18 24-15c5-30 45-31 48 0q20-2 18 15Zm186-46q0-14 17-11c3-23 33-19 34 0q14-2 12 11Z"/>
    <path fill="#b4dcec" d="M0 170 74 93 149 165 218 83 358 167V292H0Z"/>
    <path fill="#fff" d="m74 93 26 25-14-3-11 14-9-13-16 3Zm144-10 42 25-21 1-15 11-11-14-20 7Z"/>
    <polygon points="0,292 0,${coords[0][1]+18} ${path} 358,${coords.at(-1)[1]+18} 358,292" fill="#4caaa0"/>
    <path d="M0 259q60-60 162-5t196-40v78H0Z" fill="#218886"/>
    <path d="M0 267q68-23 163 4t195-12v33H0Z" fill="#147070"/>
    <g fill="#115e5d">${[8,27,51,74,101,180,208,253,278,302,329,349].map((x,i)=>
      `<path d="M0 0v-8h-10l6-10h-4L0-34 8-18H4L10-8H1V0Z" transform="translate(${x},${285-i*17%30}) scale(${.6+i*7%6/10})"/>`).join('')}</g>
    <polyline points="${path}" stroke="#124859" stroke-width="8" stroke-linejoin="round" fill="none"/>
    <polyline points="${path}" stroke="white" stroke-width="3" stroke-dasharray="5 6" fill="none"/>
  </svg>`;
}
function climbHome(v) {
  const id = v.peak || 'topo', flags = v.flags?.[id] || [], count = flags.length;
  const {week,coords} = climbWeek(id);
  const complete = count===3;
  return `<section class="mix-page climb">
    ${mixHead(`${icon('star')} ${Object.values(v.flags || {}).flat().length*10} XP`)}
    <div class="climb-heading"><div><small>DEC 11 – 17 · COMMUNITY</small><h1>Score hike</h1></div>${questBuddy()}</div>
    ${mixProducts(['topo','diet','matcha'],id)}
    <section class="climb-chart">
      ${climbMountain(coords)}
      ${coords.map(([x,y],i)=>mixButton('point',
        `<span>${(week[i]/10).toFixed(1)}</span><i>${flags.includes(i)?icon('check'):i+1}</i>`,
        `${climbDays[i]} December ${11+i}, ${(week[i]/10).toFixed(1)} points`,
        `${mixChoice(i,v.point)} style="left:${100*x/358}%;top:${100*y/292}%"`,'climb-point'+(flags.includes(i)?' claimed':'')
      )).join('')}
      <div class="climb-days">${climbDays.map(day=>`<span>${day}</span>`).join('')}</div>
    </section>
    <div class="climb-task" aria-live="polite">
      <div>${mixSteps(3,count)}<span>${count}/3</span></div>
      <h2>${complete?'Summit reached!':climbTasks[count]}</h2>
      <p>${complete ? `You earned 30 XP for ${appLabel(id)}.` : v.miss ? 'Try again. '+(count===2?'Compare each day with the one before it.':'Use the number above each point.') :
        `${appLabel(id)} · Tap the ${count===2?'day of the increase':'right point'} to earn a flag.`}</p>
      ${complete ? mixButton('restart','Climb again','Reset this climb','','text-link') : ''}
    </div>
    ${mixFooter(id)}
  </section>`;
}
function climbAction(name, button, v) {
  const id = v.peak || 'topo', book = v.flags ||= {}, flags = book[id] ||= [];
  v.miss = false;
  if (name==='drink') { v.peak = button.dataset.choice; v.point = null; }
  if (name==='restart') { book[id] = []; v.point = null; }
  if (name==='point') {
    v.point = Number(button.dataset.choice);
    if (flags.length<3) {
      if (climbWeek(id).answers[flags.length][v.point]) { flags.push(v.point); toast('+10 XP · Flag collected'); }
      else v.miss = true;
    }
  }
  mixRender('climb',name==='restart'?'.climb-point':null, v.miss ? null : '.climb-heading .quest-buddy');
}
function installClimbKeys() {
  root.addEventListener('keydown', e => {
    if (!e.target.matches('.climb-point') || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const i = Number(e.target.dataset.choice)+(e.key==='ArrowLeft'?-1:1);
    e.target.closest('.climb-chart').querySelector(`[data-choice="${i}"]`)?.focus();
  });
}
Object.assign(mixHomes, {rally:rallyHome, bingo:bingoHome, climb:climbHome});
Object.assign(mixActions, {rally:rallyAction, bingo:bingoAction, climb:climbAction});
mixSheets.bingo = bingoSheet;
