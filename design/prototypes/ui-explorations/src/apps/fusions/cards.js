// Common controls for decisions that can also be made with a drag or arrow.
function cardPick(side,content,label,cls='') {
  return mixButton('pick',content,label,`data-side="${side}"`,cls);
}
function cardArrows(left,right) {
  return `<div class="mix-pair">${cardPick('left',icon('back')+left,left)}${cardPick('right',right+icon('arrow'),right)}</div>`;
}
function cardSwipe(label) {
  return `tabindex="0" data-swipe="pick" role="group" aria-label="${label}. Swipe or use the left and right arrows."`;
}
function cardUndo(hasHistory) {
  return mixIcon('undo','rewind','Undo last choice',hasHistory?'':'disabled');
}

// 47 · Blend. The prompts form a small decision tree, so a choice changes
// both the next question and the reason on the final card.
const blendTree = {
  '': ['What sounds good?', 'Refreshing', 'Smooth'],
  '0':['Pick a flavor', 'Crisp', 'Fruity'],
  '1':['Choose a base', 'Coffee', 'No coffee'],
  '00':['What kind of fizz?', 'Mineral', 'Cola'],
  '01':['Pick a fruit', 'Orange', 'Strawberry'],
  '10':['Add anything?', 'Black', 'Oat milk'],
  '11':['Choose a finish', 'Earthy', 'Spiced'],
};
const blendOutcomes = {
  '000':['topo','Bright mineral water with plenty of bubbles.'],
  '001':['diet','An ice-cold cola with a crisp, fizzy finish.'],
  '010':['orange','Citrus and a little pulp in a cold glass.'],
  '011':['poppi','Strawberry soda with a tart lemon finish.'],
  '100':['coldBrew','A long, cold steep with no milk added.'],
  '101':['oat','A shot of espresso softened with oat milk.'],
  '110':['matcha','Soft green tea with a grassy finish.'],
  '111':['horchata','A silky rice drink with warm cinnamon.'],
};
function blendWave(level) {
  return `<svg viewBox="0 0 350 300" class="blend-wave" aria-hidden="true">
    <defs>
      <linearGradient id="blend-spectrum" x1="0" x2="1" y1=".3" y2=".7">
        <stop stop-color="#7bcaff"/><stop offset=".45" stop-color="#b992ff"/><stop offset="1" stop-color="#ff9ac7"/>
      </linearGradient>
      <radialGradient id="blend-orb" cx=".24" cy=".12" r="1.18">
        <stop stop-color="#ecfffd"/><stop offset=".2" stop-color="#87b9ff"/><stop offset=".51" stop-color="#7558fa"/>
        <stop offset=".84" stop-color="#de64c4"/><stop offset="1" stop-color="#ffcced"/>
      </radialGradient>
    </defs>
    <g fill="none" stroke="url(#blend-spectrum)" stroke-width="1.1">
      ${Array.from({length:21},(_,i)=>{
        const points = Array.from({length:145},(_,j)=>{
          const t = j*Math.PI/72;
          const r = 114 + i*.95 + Math.sin(3*t+i*.095+level*.55)*14 + Math.cos(5*t+i*.16)*10;
          return (175+Math.cos(t)*r).toFixed(1)+','+(150+Math.sin(t)*r*.94).toFixed(1);
        });
        return `<polyline points="${points.join(' ')}" opacity="${.35+i*.024}"/>`;
      }).join('')}
    </g>
    <g transform="rotate(${level*9-9},175,150)">
      <path class="blend-pearl" fill="url(#blend-orb)" stroke="#e7d2ff" stroke-width="1.5"
        d="M174 58Q176 54 180 61C204 101 237 137 237 169A62 62 0 1 1 113 169C113 135 151 99 174 58Z"/>
      <path d="M133 174q-3-19 13-43" stroke="white" stroke-opacity=".7" stroke-width="8" stroke-linecap="round" fill="none"/>
      <circle cx="154" cy="119" r="4" fill="white" opacity=".85"/>
    </g>
    <g fill="#fff9ff">${[[62,83],[248,238],[280,88],[80,245]].map(([x,y],i)=>
      `<path transform="translate(${x} ${y}) scale(${i===0?1.25:.68})" d="M0-12q1 11 10 12Q1 1 0 12-1 1-10 0q9-1 10-12"/>`).join('')}</g>
  </svg>`;
}
function blendHome(v) {
  const path = v.flavors || '', ready = path.length===3;
  const [question,left,right] = blendTree[path] || ['Your blend is ready'];
  const [id,reason] = blendOutcomes[path] || ['diet',''];
  const picks = [...path].map((n,i)=>blendTree[path.slice(0,i)][Number(n)+1]);
  return `<section class="mix-page blend">
    ${mixHead(`${path.length} / 3`,cardUndo(path.length))}
    <div class="blend-entry" aria-live="polite">
      ${mixSteps(3,path.length)}
      <div class="mix-title"><h1>${v.reveal?appLabel(id):question}</h1>
        <p>${path ? picks.join(' · '):'Swipe through three taste choices.'}</p></div>
    </div>
    <div class="blend-surface" ${!ready?cardSwipe(left+' or '+right):''}>
      ${blendWave(path.length)}
      ${v.reveal?everydayProduct(bev(id)) : !ready ? `<span>${icon('back')} Swipe the drop ${icon('arrow')}</span>` : ''}
    </div>
    ${v.reveal?`<section class="blend-match"><p>${reason}</p>
      <div class="mix-pair">${mixButton('reset','Start over','Restart Blend') }${appRank(id,'Rank this Bev','')}</div></section>`
      : ready?mixButton('reveal',icon('spark')+' Reveal drink','Reveal your match','','mix-go'):cardArrows(left,right)}
    ${mixFooter(v.reveal?id:'diet')}
  </section>`;
}
function blendAction(name,button,v) {
  v.flavors ||= '';
  if (name==='pick' && v.flavors.length<3) v.flavors += button.dataset.side==='left'?'0':'1';
  if (name==='undo') v.flavors = v.flavors.slice(0,-1);
  if (name==='reset') v.flavors = '';
  v.reveal = name==='reveal';
  mixRender('blend',v.reveal?'.blend-match button':v.flavors.length===3?'[data-action=mix-reveal]':'[data-swipe]', '.blend-wave');
}

// 51 · Duet. Two semifinals feed a final. Neither a swipe nor an undo ranks.
const duetRound = [['diet','matcha'],['oat','topo']];
function duetPhoto(id) {
  if (id==='oat') return `<img class="mix-image" alt="Iced oat latte" src="${assets.coffeePhoto}" draggable="false">`;
  return mixPhoto(id);
}
function duetHome(v) {
  const winners = v.duels || [], round = winners.length;
  const [first,second] = duetRound[round] || winners, winner = winners[2];
  const stage = ['Semifinal 1','Semifinal 2','The final','Your winner'][round];
  return `<section class="mix-page duet">
    ${mixHead(stage,cardUndo(round))}
    <div class="mix-title"><h1>${winner?'Your champion':'Which would you try?'}</h1>
      <p>${winner?'Save the winner for your next sip.':'Tap a photo or swipe toward your pick.'}</p>
    </div>
    <div class="duet-bracket">
      ${[...duetRound.flat()].map(id=>`<span class="${winners.includes(id)?'through':round>duetRound.findIndex(r=>r.includes(id))?'out':''}">
        ${portrait(appFriend(id))}${winners.includes(id)?icon(id===winner?'trophy':'check'):''}</span>`).join('')}
    </div>
    ${winner?`<div class="duet-winner">${duetPhoto(winner)}
      <div>${icon('trophy')}<strong>${appLabel(winner)}</strong><small>${appFriend(winner).user}’s pick</small></div></div>
      <div class="mix-pair">${mixButton('restart','Play again','Restart the bracket')}
        ${action('save',state.saved.has(winner)?'Saved':'Save winner','Toggle winner in Want to Try',`data-bev="${winner}" aria-pressed="${state.saved.has(winner)}"`)}</div>`
    : `<section class="duet-split" ${cardSwipe('Pick one of the two photos')}>
        ${[first,second].map((id,i)=>{
          const post = appFriend(id), side = i?'right':'left';
          return cardPick(side,`${duetPhoto(id)}
            <span class="duet-by">${portrait(post)}${post.user.split(' ')[0]}</span>
            <span class="duet-pick"><strong>${appLabel(id)}</strong>${drinkMark(post)}</span>`,
            'Pick '+post.user+'’s '+appLabel(id),'duet-half');
        }).join('')}
        <span class="duet-or">or</span>
      </section>`}
    ${mixFooter(winner || first,winner?'':'On the left')}
  </section>`;
}
function duetAction(name,button,v) {
  const winners = v.duels ||= [];
  if (name==='pick' && winners.length<3) {
    const choices = duetRound[winners.length] || winners;
    winners.push(choices[button.dataset.side==='left'?0:1]);
  }
  if (name==='undo') winners.pop();
  if (name==='restart') v.duels = [];
  mixRender('duet',v.duels.length===3?'[data-action=mix-restart]':'[data-swipe]','.duet-split, .duet-winner');
}

// 55 · Flip. Five rounds covering a complete circuit of the Pulse drinks.
const flipDeck = ['topo','matcha','orange','diet','oat','topo'];
function flipHigher(n) { return Number(bev(flipDeck[n+1]).score)>Number(bev(flipDeck[n]).score); }
function flipHome(v) {
  const answers = v.guesses || [], i = answers.length, count = answers.filter(Boolean).length;
  const id = flipDeck[i], challenger = flipDeck[i+1];
  const head = mixHead(`${icon('trophy')} ${count} / 5`);
  if (!challenger) return `<section class="mix-page flip">${head}
    <section class="mix-result flip-end">${icon('trophy')}<h1>${count} of 5 correct</h1>
      <p>${count===5?'Perfect run!':'Here’s how the crowd scored them.'}</p>
      <div>${answers.map((correct,n)=>{
        const drink = flipDeck[n+1];
        return mixDetail(drink,`${icon(correct?'check':'close')}${appLabel(drink)}${drinkMark(bevScore(drink))}`);
      }).join('')}</div>
      ${mixButton('restart','Play again','Restart Flip','','primary-button')}
    </section>${mixFooter(id)}</section>`;
  const revealed = v.guess!=null, higher = flipHigher(i);
  const data = pulseData({trend:challenger,period:'1W'}), plot = pulseLine(data.points), reading = pulseReading(data);
  return `<section class="mix-page flip">
    ${head}${mixSteps(5,i+Number(revealed))}
    <div class="mix-title">
      <p>COMMUNITY SCORE · ROUND ${i+1}</p>
      <h1>${revealed ? (higher===v.guess?'You got it!':'Close one!') : 'Higher or lower?'}</h1>
    </div>
    <div class="flip-base">${everydayProduct(bev(id))}
      <span>Beat the score<strong>${appLabel(id)}</strong></span><b>${bev(id).score}</b></div>
    <section class="flip-card ${revealed?'revealed':''}" ${revealed?'':cardSwipe('Will '+appLabel(challenger)+' score lower or higher?')}>
      <small>${revealed?'LAST 7 DAYS · '+reading.delta:'CHALLENGER'}</small>
      ${revealed?`<svg viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true">${plot.path}</svg>
        <div class="flip-reveal">${everydayProduct(bev(challenger))}<b>${reading.value}</b></div>
        <h2>${appLabel(challenger)} is ${higher?'higher':'lower'}</h2>` :
        `<div class="flip-hidden"><b>?</b>${everydayProduct(bev(challenger))}</div>
        <h2>${appLabel(challenger)}</h2><p>Swipe left for lower, right for higher</p>`}
    </section>
    ${revealed?mixButton('next',(i===4?'See results':'Next round')+icon('arrow'),'Continue','','mix-go'):cardArrows('Lower','Higher')}
    ${mixFooter(id)}
  </section>`;
}
function bevScore(id) { return {bev:id,score:bev(id).score}; }
function flipAction(name,button,v) {
  const answers = v.guesses ||= [];
  if (name==='pick' && v.guess==null) v.guess = button.dataset.side==='right';
  if (name==='next' && v.guess!=null) {
    answers.push(v.guess===flipHigher(answers.length));
    v.guess = null;
  }
  if (name==='restart') v.guesses = [];
  mixRender('flip',v.guess!=null?'[data-action=mix-next]':v.guesses.length===5?'[data-action=mix-restart]':'[data-swipe]','.flip-card');
}

// 59 · Mutual keeps a separate menu for each friend. The other vote is
// prewritten sample data, only revealed once the viewer has made a choice.
const mutualMenu = ['orange','diet','matcha','poppi','oat','topo'];
const mutualYes = {MC:['orange','oat','topo'],TP:['diet','matcha','oat'],NB:['topo','poppi','matcha'],EB:['orange','diet','poppi']};
function mutualResults(v) {
  const who = v.partner || 'MC', choices = v.menus?.[who] || [];
  const yes = choices.filter(id=>id && mutualYes[who].includes(id));
  return {who,choices,yes,friend:roundsContact(who).user.split(' ')[0]};
}
function mutualList(v,dialog = false) {
  const {friend,yes,choices} = mutualResults(v);
  return `<h2 ${dialog?'id="sheet-title-mutual"':''}>You &amp; ${friend}</h2>
    <p>${yes.length? 'You both picked these. Save one to Want to Try.':choices.length===6?'No shared picks this time. Try another round.':'Your mutual picks will appear here.'}</p>
    ${yes.map(id=>`<div class="mutual-row">${mixDetail(id,everydayProduct(bev(id))+appLabel(id))}${appBookmark(id)}</div>`).join('')}`;
}
function mutualHome(v) {
  const {who,friend,choices,yes} = mutualResults(v);
  const id = mutualMenu[choices.length], last = choices.at(-1);
  const menu = id && crushDeck.find(row=>row[0]===id);
  return `<section class="mix-page mutual">
    ${mixHead(mixButton('list',icon('heart')+' Both · '+yes.length,'Open shared picks'))}
    <div class="mix-title"><h1>Table for two</h1></div>
    ${mixFriends('partner',who)}
    ${id?`<div class="mutual-status" role="status">
        ${last && yes.includes(last)?`${icon('heart')} You both picked ${appLabel(last)}`:last?friend+' passed on '+appLabel(last)+'.':'Swipe right on drinks you’d order.'}
      </div>
      <section class="mutual-card" ${cardSwipe('Pass or choose '+appLabel(id))}>
        <small>№ ${twoDigits(choices.length+1)} <i>of</i> 06</small>
        <div class="mutual-product">${everydayProduct(bev(id))}</div>
        <h2>${appLabel(id)}</h2><p>${menu[4]}</p>
      </section>
      ${cardArrows('Pass','I’d order it')}` :
      `<section class="mutual-result" aria-live="polite">${mutualList(v)}
        ${mixButton('reset','Play again with '+friend,'Restart this menu','','mix-go')}</section>`}
    ${mixFooter(id||yes[0]||'orange')}
  </section>`;
}
function mutualAction(name,button,v) {
  const {who} = mutualResults(v);
  const menus = v.menus ||= {}, choices = menus[who] ||= [];
  if (name==='list') return openSheet('mutual','app-mix');
  if (name==='partner') v.partner = button.dataset.choice;
  if (name==='reset') menus[who] = [];
  if (name==='pick' && choices.length<mutualMenu.length) {
    choices.push(button.dataset.side==='right'?mutualMenu[choices.length]:null);
    if (choices.length===mutualMenu.length) toast('Menu complete · '+mutualResults(v).yes.length+' mutual picks');
  }
  mixRender('mutual',name==='partner'?null:'[data-swipe], [data-action=mix-reset]','.mutual-card');
}
Object.assign(mixHomes,{blend:blendHome,duet:duetHome,flip:flipHome,mutual:mutualHome});
Object.assign(mixActions,{blend:blendAction,duet:duetAction,flip:flipAction,mutual:mutualAction});
mixSheets.mutual = v=>({title:'Shared picks', body:mutualList(v,true)});
