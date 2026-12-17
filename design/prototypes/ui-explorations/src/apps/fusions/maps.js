// Four interpretations of the same fictional blocks, shops and walking times.
function mixWalk(v,place) {
  v.walkStop = place.id;
  v.walkStep = 0;
  setScreen('map');
}
function mixStop(key) { return walkStops.find(place=>place.id===key) || walkStops[0]; }
// The bottom Walk tab should open the stop the viewer was just considering.
// The explicit Preview walk buttons start at step one instead.
function selectMixWalk(dir,v) {
  let id;
  if (dir==='roam') id = v.roam || 'deli';
  if (dir==='passport' && v.stamps) id = passportClues[v.stamps-1][0];
  if (dir==='radar') id = radarMatches(v)[v.radarIndex || 0]?.id;
  if (dir==='halfway') id = v.pick || halfwayOptions(v.meet || 'TP',v.metric || 'diff')[0].place.id;
  if (id) { v.walkStop = id; v.walkStep = null; }
}
function mixPin(place,content,selected,cls) {
  const [x,y] = place.points.at(-1);
  return mixButton('pin',content,place.name+', '+appLabel(place.bev)+', '+place.minutes+' min',
    `${mixChoice(place.id,selected)} style="left:${100*x/390}%;top:${100*y/420}%"`,cls);
}
function mixWalkButton(place,cls='mix-go') {
  return mixButton('walk',`${icon('walk')} Preview walk · ${place.minutes} min`,'Preview walk to '+place.name,
    `data-choice="${place.id}"`,cls);
}

// 46 · Roam. Selecting a pin previews its photo. Opening a story marks it seen.
function roamHome(v) {
  const place = mixStop(v.roam || 'deli'), id = place.bev, post = appFriend(id), seen = v.seen || [];
  if (v.full) return `<section class="mix-page roam roam-full">
    <div class="roam-frame">${mixPhoto(id)}
      <div class="roam-controls">${mixByline(id,place.name+' · '+post.time)}
        ${mixIcon('back','close','Return to the photo map')}</div>
      <div class="roam-caption"><h1>${appLabel(id)}</h1><p>${post.caption}</p>
        ${mixButton('next','Next story '+icon('arrow'),'Open the next photo story')}</div>
    </div>
    ${mixWalkButton(place)}${mixFooter(id)}
  </section>`;
  return `<section class="mix-page roam">
    <div class="roam-map" role="group" aria-label="Four photo pins on a sample map">
      ${detourDrawing(place)}
      ${mixHead(`${icon('camera')} ${seen.length}/4 seen`)}
      ${walkStops.map(stop=>mixPin(stop,
        `<span>${mixPhoto(stop.bev)}</span>${portrait(appFriend(stop.bev))}${seen.includes(stop.id)?icon('check'):''}`,
        place.id,'roam-pin')).join('')}
      <span class="roam-key">Sample map</span>
    </div>
    <div class="roam-panel">
      ${mixButton('open',`<span class="roam-thumb">${mixPhoto(id)}</span>
        <span><small>${post.user} · ${post.time}</small><strong>${place.name}</strong>${appLabel(id)}</span>
        <i>${icon('arrow')}</i>`,'Open '+post.user+'’s story at '+place.name,'','roam-open')}
      <div class="roam-actions">${mixButton('open',icon('picture')+' View story','View full photo story')}
        ${mixWalkButton(place,'')}</div>
      ${mixFooter(id)}
    </div>
  </section>`;
}
function roamAction(name,button,v) {
  if (name==='walk') return mixWalk(v,mixStop(button.dataset.choice));
  v.roam ||= 'deli';
  if (name==='pin') v.roam = button.dataset.choice;
  if (name==='back') v.full = false;
  if (name==='next' || name==='open') {
    if (name==='next') v.roam = walkStops[(walkStops.indexOf(mixStop(v.roam))+1)%walkStops.length].id;
    v.full = true;
    const seen = v.seen ||= [];
    if (!seen.includes(v.roam)) seen.push(v.roam);
  }
  mixRender('roam',v.full?'[data-action=mix-back]':name==='back'?'.roam-open':null,
    v.full?'.roam-frame':'.roam-open');
}

// 50 · Passport. The watercolor trail is a game board, not a live route.
const passportClues = [
  ['greenhouse','Who whisks powdered green tea?', 'Look for the tea shop with the green roof.'],
  ['corner','Where can you grab bottled mineral water?', 'Try the market with the blue awning.'],
  ['deli','Where would a can of cola come with your sandwich?', 'The red roof belongs to a deli.'],
  ['sunday','Who pulls an espresso shot for your oat latte?', 'The café has a golden awning.'],
];
const passportInks = {corner:'#2761a1',sunday:'#914c12',greenhouse:'#20774b',deli:'#a23337'};
function passportVillage() {
  const trees = [[10,28],[31,16],[56,25],[181,51],[165,37],[332,12],[352,31],[366,14],[27,137],[40,128],[16,205],[35,211],[144,199],[178,222],[213,197],[315,205],[341,207],[370,215],[351,166]];
  return `<svg class="passport-district" viewBox="0 0 380 230" preserveAspectRatio="none" aria-hidden="true">
    <rect width="380" height="230" fill="#d8edc2"/>
    <path d="M0 70Q90 100 142 45T355 14L380 16V0H0Z" fill="#bddfa9"/>
    <path d="M245 -22Q125 0 172 80T165 244" stroke="#fffde5" stroke-width="35" fill="none"/>
    <path d="M245 -22Q125 0 172 80T165 244" stroke="#93d2de" stroke-width="26" fill="none"/>
    <path d="M42 25Q97 91 87 162T205 187T303 110 193 83 12 94M284 32Q240 128 378 86" stroke="#fff4cb" stroke-width="17" fill="none"/>
    <path d="M83 69Q117 103 85 147Q50 203 153 179T293 173 285 69 158 71 83 69Z" stroke="#8d7a48" stroke-width="1.6" stroke-dasharray="4 6" fill="none"/>
    <g stroke="#ac733e" stroke-width="2" fill="#ffe8b1"><path d="M140 69h49v18h-49zM185 163h44v19h-44z"/></g>
    ${trees.map(([x,y])=>`<g transform="translate(${x} ${y})"><path stroke="#70573d" stroke-width="3" d="M0 0v10"/><circle cy="-3" r="9" fill="${x%2?'#74ae67':'#5d9869'}"/><circle cy="-6" cx="-2" r="5" fill="#94c57b"/></g>`).join('')}
  </svg>`;
}
function passportShop(place,done) {
  const ink = passportInks[place.id], name = place.kind;
  return mixButton('shop',`<svg viewBox="0 0 80 60" aria-hidden="true">
    <ellipse cx="40" cy="55" rx="34" ry="4" fill="#47713e4a"/>
    <g stroke="#543c22" stroke-width="1.8" stroke-linejoin="round">
      <rect x="13" y="18" width="54" height="36" rx="3" fill="#fff1cd"/>
      <path d="M20 32h18v22H20ZM44 32h16v14H44Z" fill="#aad5e2"/>
      <path d="M52 32v14M44 39h16M33 44h3"/>
      <path d="M10 20 17 6H63L70 20v3Q65 30 58 23q-6 7-12 0-6 7-12 0-6 7-12 0-6 7-12 0Z" fill="${ink}"/>
      <path d="m22 20 4-14h9l-1 14v3q-6 7-12 0zm24 0-1-14h9l4 14v3q-6 7-12 0z" fill="#fff6e5"/>
    </g>
  </svg><span>${name}</span>${done?icon('check'):''}`,name+(done?', stamped':', try this stop'),
  `data-choice="${place.id}" style="--ink:${ink}"`,'passport-shop');
}
function passportHome(v) {
  const count = v.stamps || 0, done = count===passportClues.length, clue = passportClues[Math.min(3,count)];
  return `<section class="mix-page passport">
    ${mixHead(`${icon('book')} ${count} / 4 stamps`)}
    <div class="passport-heading"><small>WEST END · FIELD GUIDE</small><h1>Bev passport</h1></div>
    <div class="passport-land">${passportVillage()}
      ${walkStops.map(place=>passportShop(place,passportClues.slice(0,count).some(([id])=>id===place.id))).join('')}
    </div>
    <section class="passport-book">
      <div class="passport-clue" aria-live="polite"><small>${done?'ALL STAMPS COLLECTED':'CLUE '+twoDigits(count+1)+' / 04'}</small>
        <h2>${done?'Your passport is full!':clue[1]}</h2>
        <p>${done?'Four clues solved in the West End.':v.hint?clue[2]:'Tap a shop on the map to collect its stamp.'}</p>
      </div>
      <div class="passport-stamps">${passportClues.map(([key],i)=>i<count?
        mixButton('visit',`${everydayProduct(bev(mixStop(key).bev))}<strong>${mixStop(key).kind}</strong>`,'View stamp for '+mixStop(key).name,
          `style="--ink:${passportInks[key]}" data-choice="${key}"`):`<span>${twoDigits(i+1)}</span>`).join('')}</div>
      ${done?mixButton('reset',icon('rewind')+' Play again','Reset passport','','passport-again'):''}
    </section>
    ${mixFooter(mixStop(passportClues[Math.max(0,count-1)][0]).bev)}
  </section>`;
}
function passportSheet(v,s) {
  const place = mixStop(s.shop);
  return {title:'Stamp',body:`<h2 id="sheet-title-passport">${place.name}</h2>
    <p>${place.kind} · Sample stop</p>
    <div class="passport-earned">${everydayProduct(bev(place.bev))}<strong>${appLabel(place.bev)}</strong></div>
    ${mixWalkButton(place)}${appRank(place.bev,'Rank this Bev','secondary-button')}`};
}
function passportAction(name,button,v) {
  const id = button.dataset.choice, count = v.stamps || 0;
  if (name==='visit' || (name==='shop' && passportClues.slice(0,count).some(([key])=>key===id))) {
    return openSheet('passport','app-mix',{shop:id});
  }
  if (name==='walk') return mixWalk(v,mixStop(id));
  if (name==='reset') { v.stamps = 0; v.hint = false; }
  if (name==='shop') {
    v.hint = passportClues[count][0]!==id;
    if (!v.hint) { v.stamps = count+1; toast('Stamp earned · '+mixStop(id).name); }
    else toast('Try another stop. Check the hint.');
  }
  mixRender('passport',name==='reset'?'.passport-shop':null,v.hint?'.passport-clue':'.passport-stamps button:last-of-type');
}

// 52 · Radar. Radius is walking time, so the locations below are a diagram.
// The same condition determines both highlighted dots and actual results.
const radarFlavors = { Any:walkStops.map(p=>p.id), Fizzy:['corner','deli'], Creamy:['sunday','greenhouse'] };
function radarMatches(v) {
  const matches = walkStops.filter(stop=>stop.minutes<=(v.radius || 5) && radarFlavors[v.craving || 'Any'].includes(stop.id));
  return matches.sort((a,b)=>a.minutes-b.minutes);
}
function radarDial(eligible,limit) {
  return `<div class="radar-dial">
    <svg viewBox="0 0 300 300" aria-hidden="true" class="radar-grid">
      <defs><radialGradient id="radar-water"><stop stop-color="#116366"/><stop offset="1" stop-color="#052735"/></radialGradient>
        <clipPath id="radar-disc"><circle cx="150" cy="150" r="145"/></clipPath></defs>
      <circle cx="150" cy="150" r="145" fill="url(#radar-water)"/>
      <g clip-path="url(#radar-disc)">
        <path d="M273-10q-41 70-4 117t-48 201h119V0Z" fill="#15485c"/>
        <path fill="none" stroke="#8ebfd5" stroke-width="3" opacity=".14"
          d="M68-10v340M36-10v340M132-10v340M174-10v340M193-10v340M233-10v340M0 190h280M0 65h260M0 144h250M0 94h260M0 218h260M0 251h260M0 118h250M0 8l220 300M-20 240 262 3M27 265 264 58"/>
        <circle cx="150" cy="150" r="${limit*14}" fill="#4bffcf11" stroke="#7cfddb" stroke-width="2"/>
        <g fill="none" stroke="#92dcca" opacity=".48" stroke-dasharray="3 4">
          ${[3,5,10].map(r=>`<circle cx="150" cy="150" r="${r*14}"/>`).join('')}
          <path d="M150 0v300M0 150h300"/></g>
      </g>
      <circle cx="150" cy="150" r="148" stroke="#489388" fill="none" stroke-width="3" stroke-dasharray="1 7"/>
    </svg>
    <i class="radar-beam"></i>
    <span class="radar-center">${icon('locate')}</span>
    ${walkStops.map((stop,i)=>{
      const a = [-.75,-2.47,2.27,.65][i], r = stop.minutes*14/3;
      return `<span class="radar-dot ${eligible.includes(stop)?'in-range':''}" style="left:${50+r*Math.cos(a)}%;top:${50+r*Math.sin(a)}%">
        ${everydayProduct(bev(stop.bev))}</span>`;
    }).join('')}
  </div>`;
}
function radarHome(v) {
  const radius = v.radius || 5, craving = v.craving || 'Any', matches = radarMatches(v);
  const result = matches[v.radarIndex || 0];
  return `<section class="mix-page radar">
    ${mixHead(`${icon('pin')} West End · Demo`)}
    <div class="mix-title"><h1>Drink radar</h1></div>
    <div class="radar-filters" role="group" aria-label="Set a craving">
      ${Object.keys(radarFlavors).map(t=>mixButton('flavor',t,t+' drinks',mixChoice(t,craving))).join('')}
    </div>
    <div class="radar-stage">
      ${radarDial(matches,radius)}
      <div role="group" class="radar-range" aria-label="Maximum walk">
        ${[3,5,10].map(n=>mixButton('limit',n+' min',n+' minutes or less',mixChoice(n,radius))).join('')}
      </div>
    </div>
    <div aria-live="polite" class="radar-readout">
      ${!v.scanned ? mixButton('scan',icon('locate')+' Scan nearby','Scan for matching sample stops','','mix-go')
      : result ? `<div class="radar-found">
          ${mixDetail(result.bev,`${everydayProduct(bev(result.bev))}<span><strong>${appLabel(result.bev)}</strong>${result.name}</span>`)}
          ${matches.length>1 ? mixButton('another','Another '+icon('arrow'),'Show the next result') : ''}
        </div>${mixWalkButton(result)}`
      : `<strong>No ${craving.toLowerCase()} picks within ${radius} minutes.</strong>
        ${mixButton('widen','Try 5 minutes','Widen to a five-minute walk','','mix-go')}`}
    </div>
    ${mixFooter(result?.bev || 'topo',result?'':'Outside ring')}
  </section>`;
}
function radarAction(name,button,v) {
  if (name==='walk') return mixWalk(v,mixStop(button.dataset.choice));
  if (name==='limit') v.radius = Number(button.dataset.choice);
  if (name==='flavor') v.craving = button.dataset.choice;
  if (name==='widen') v.radius = 5;
  v.scanned = name==='scan' || name==='another';
  v.radarIndex = name==='another' ? ((v.radarIndex||0)+1)%radarMatches(v).length : 0;
  mixRender('radar',name==='scan'?'[data-action=mix-walk], [data-action=mix-widen]':name==='widen'?'[data-action=mix-scan]':null,
    v.scanned?'.radar-readout':'.radar-grid');
  if (name==='scan') appMotion('.live-device .radar-beam',[{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],620);
}

// 56 · Halfway. A fictional second origin changes every walking comparison.
// Time estimates follow the order of walkStops, including stops off the best route.
const halfwayPeople = {
  MC: {from:[333,57],times:[3,6,11,9]},
  TP: {from:[28,57],times:[6,2,7,10]},
  NB: {from:[333,246],times:[6,10,7,2]},
  EB: {from:[28,200],times:[9,3,4,7]},
};
function halfwayOptions(who,metric) {
  const person = halfwayPeople[who];
  return walkStops.map((place,i)=>{
    const a = place.minutes, b = person.times[i];
    return {place,a,b,total:a+b,diff:Math.abs(a-b)};
  }).sort((l,r)=>l[metric]-r[metric] || l.total-r.total || l.diff-r.diff);
}
function halfwayMap(who,option) {
  const [x,y] = halfwayPeople[who].from, {place} = option, [endX,endY] = place.points.at(-1);
  const bend = who==='NB' ? `${x},${endY}` : `${endX},${y}`;
  const points = `${x},${y} ${bend} ${endX},${endY}`;
  return `<div class="halfway-map" role="group" aria-label="Sample routes from two points">
    ${detourDrawing(place)}
    <svg class="halfway-trails" viewBox="0 0 390 420" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${points}" fill="none" stroke="white" stroke-width="12" stroke-linejoin="round"/>
      <polyline points="${points}" fill="none" stroke="#dc4633" stroke-width="7" stroke-linejoin="round"/>
      <polyline points="${place.points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#1860c5" stroke-width="6" stroke-linejoin="round"/>
    </svg>
    <span class="halfway-origin" style="left:${x/3.9}%;top:${y/4.2}%">${portrait(roundsContact(who))}</span>
    <span class="halfway-origin me">${portrait(demoMe)}</span>
    ${walkStops.map(stop=>mixPin(stop,everydayProduct(bev(stop.bev)),place.id,'halfway-pin')).join('')}
    <span class="roam-key">Sample map</span>
  </div>`;
}
function halfwayHome(v) {
  const who = v.meet || 'TP', friend = roundsContact(who).user.split(' ')[0], metric = v.metric || 'diff';
  const options = halfwayOptions(who,metric), current = options.find(o=>o.place.id===v.pick) || options[0];
  const {a,b,total,diff,place} = current;
  const saved = v.plan?.who===who && v.plan.shop===place.id;
  return `<section class="mix-page halfway">
    ${mixHead(mixButton('plan',icon('calendar')+(v.plan?' My plan':' Plan a walk'),'Open meetup note'))}
    <div class="mix-title"><h1>Meet halfway</h1></div>
    ${mixFriends('friend',who)}
    ${halfwayMap(who,current)}
    <div class="halfway-method">
      ${mixButton('metric','Most even','Minimize walking time difference',mixChoice('diff',metric))}
      ${mixButton('metric','Shortest total','Minimize combined walking time',mixChoice('total',metric))}
    </div>
    <div class="halfway-info" aria-live="polite">
      <div><h2>${place.name}</h2><p>${total} min total · ${diff} min apart</p></div>
      <div class="halfway-times"><span>You<strong>${a}m</strong></span><span>${friend}<strong>${b}m</strong></span></div>
    </div>
    ${mixButton('keep',icon(saved?'check':'bookmark')+(saved?' View saved plan':v.plan?' Replace saved plan':' Save meetup plan'),
      saved?'View saved meetup note':'Save a demo meetup at '+place.name,`data-choice="${place.id}"`,'mix-go')}
    ${mixFooter(place.bev)}
  </section>`;
}
function halfwaySheet(v) {
  if (!v.plan) return {title:'Meetup',body:`<h2 id="sheet-title-halfway">Pick a meeting spot</h2>
    <p>Choose a friend and a stop on the map. Save one meetup here. This demo never sends an invitation.</p>
    ${mixButton('close','Choose a stop','Return to the map','','mix-go')}`};
  const {who,shop} = v.plan, person = roundsContact(who);
  const {place,a,b} = halfwayOptions(who,'diff').find(o=>o.place.id===shop);
  return {title:'Saved plan', body:`<h2 id="sheet-title-halfway">${place.name} with ${person.user.split(' ')[0]}</h2>
    <div class="halfway-note">${everydayProduct(bev(place.bev))}<strong>${appLabel(place.bev)}</strong></div>
    <p>You walk ${a} min. ${person.user} walks ${b} min.</p>
    <p>Saved in this demo. No invitation was sent.</p>
    ${mixWalkButton(place)}
    <div class="mix-pair">${mixButton('show','Show plan','See saved plan on the map')}
      ${mixButton('remove','Remove','Remove this demo plan')}</div>`};
}
function halfwayAction(name,button,v) {
  const choice = button.dataset.choice;
  if (name==='walk') return mixWalk(v,mixStop(choice));
  if (name==='friend') { v.meet = choice; v.pick = null; }
  if (name==='metric') { v.metric = choice; v.pick = null; }
  if (name==='pin') v.pick = choice;
  if (name==='keep') v.plan = {who:v.meet || 'TP',shop:choice};
  if (name==='plan' || name==='keep') return openSheet('halfway','app-mix');
  if (name==='show') { v.meet = v.plan.who; v.pick = v.plan.shop; }
  if (name==='remove') { v.plan = null; toast('Meetup removed.'); }
  if (state.sheet) return closeSheet();
  mixRender('halfway',null,'.halfway-info');
}
Object.assign(mixHomes,{roam:roamHome,passport:passportHome,radar:radarHome,halfway:halfwayHome});
Object.assign(mixActions,{roam:roamAction,passport:passportAction,radar:radarAction,halfway:halfwayAction});
Object.assign(mixSheets,{passport:passportSheet,halfway:halfwaySheet});
