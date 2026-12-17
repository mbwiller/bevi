// 44 · Quest. Flavor lessons have their own progress, separate from tastings.
const flavorLessons = [
  { title: 'Find the fizz', question: 'Which drink is sparkling water?', hint: 'Look for the glass bottle of mineral water.',
    choices: ['oat','topo','orange'], answer: 'topo', fact: 'Topo Chico gets its fizz from carbonation.' },
  { title: 'Go green', question: 'Which one starts with powdered tea leaves?', hint: 'The leaves give it a bright green color.',
    choices: ['matcha','horchata','coldBrew'], answer: 'matcha', fact: 'Matcha is finely ground green tea.' },
  { title: 'Know your roast', question: 'Which drink is steeped in cold water?', hint: 'Look for the black coffee in a bottle.',
    choices: ['diet','oat','coldBrew'], answer: 'coldBrew', fact: 'Cold brew gets its flavor from a long steep.' },
  { title: 'Name that spice', question: 'Which drink has a hint of cinnamon?', hint: 'Think creamy rice milk served over ice.',
    choices: ['orange','horchata','poppi'], answer: 'horchata', fact: 'This horchata pairs rice and cinnamon.' },
];
function questStar(x,y,size,fill='#ffca39') {
  return `<path d="M0-12 4-4 12-3 6 3 7 11 0 7-7 11-6 3-12-3-4-4Z" transform="translate(${x} ${y}) scale(${size/24})"
    fill="${fill}" stroke="${fill}" stroke-width="3.5" stroke-linejoin="round"/>`;
}
function questBuddy() {
  return `<svg class="quest-buddy" viewBox="0 0 180 176" aria-label="Zest, a waving lemonade cup" role="img">
    <ellipse cx="92" cy="163" rx="54" ry="7" fill="#b2dda6"/>
    <g fill="none" stroke="#16553d" stroke-width="7" stroke-linecap="round">
      <path d="M75 129v26m30-26 4 22m11-54q26 19 36-14M62 95Q32 84 19 98"/>
      <path d="M73 151q-16-5-19 7h20zm35 0q13-8 21 3l-18 4z" stroke-width="9" fill="#16553d"/>
    </g>
    <g transform="rotate(-8 94 85)" stroke="#16553d" stroke-linejoin="round" stroke-linecap="round">
      <path d="M90 56 101 14 133 8" stroke-width="14" fill="none"/>
      <path d="M90 56 101 14 133 8" stroke-width="8" stroke="#ff8a72" fill="none"/>
      <path d="m94 39 4-15m9-11 16-3" stroke-width="8" stroke="#fffde1" stroke-dasharray="5 6" fill="none"/>
      <circle cx="63" cy="47" r="30" stroke-width="4" fill="#ffb721"/>
      <circle cx="63" cy="47" r="22" stroke="#fffac1" fill="#ffe651" stroke-width="4"/>
      <path d="M63 25v44M41 47h44M47 32l33 31M47 62l33-31" stroke="#fffac1" stroke-width="3"/>
      <path d="M44 52h94l-10 71q-1 17-38 17t-37-17Z" stroke-width="5" fill="#ffdc36"/>
      <path d="M52 66q17 5 39 0t38 0l-2 13q-27 15-74 2Z" fill="#ffed6b" stroke="none"/>
      <path d="M57 122q28 20 68 0c-1 15-66 19-68 0" fill="#ffa51c" stroke="none"/>
      <rect x="38" y="47" width="105" height="16" rx="8" fill="#fffde9" stroke-width="5"/>
      <path d="m56 70 3 20" stroke-width="6" stroke="#fffbdc"/>
      <g stroke="none" fill="#164735"><ellipse cx="75" cy="88" rx="6" ry="9"/><ellipse cx="109" cy="88" rx="6" ry="9"/>
        <circle cx="77" cy="85" r="2" fill="white"/><circle cx="111" cy="85" r="2" fill="white"/>
        <ellipse cx="69" cy="102" rx="7" ry="4" fill="#ff8861"/><ellipse cx="115" cy="102" rx="7" ry="4" fill="#ff8861"/>
      </g>
      <path d="M80 102q12 5 24 0c-2 21-23 19-24 0Z" stroke-width="3" fill="#174d39"/>
      <path d="M84 111q8-5 16 0-9 11-16 0" fill="#ff8a77" stroke="none"/>
    </g>
    <g stroke="#16553d" stroke-width="4" fill="#fffde8" stroke-linejoin="round">
      <path d="M142 77q-6-12 0-14 4-1 7 5-2-17 4-17 4 0 5 12 4-13 9-10 4 2-2 14 10-8 12-2 1 5-10 14-15 14-25-2Z"/>
      <path d="M13 93q9-7 15 2 5 7-2 12-9 7-17 1-6-7 4-15Z"/>
    </g>
    ${questStar(22,38,17)}${questStar(151,29,12)}
  </svg>`;
}
function questChest(won) {
  return `<svg class="quest-chest" viewBox="0 0 88 80" aria-hidden="true">
    ${won ? questStar(46,16,25) + questStar(16,11,12) + questStar(72,9,10) : ''}
    <g stroke="#9b511d" stroke-width="3" stroke-linejoin="round">
      <path d="M8 36Q8 17 24 17H64Q80 17 80 36V64Q80 70 73 70H15Q8 70 8 64Z" fill="#f99832"/>
      <path d="M17 24h7v40h-7zm47 0h7v40h-7z" fill="#ffdd39" stroke="none"/>
      <path d="M7 37h74v11H7Z" fill="#ffcd24"/>
      <rect x="33" y="32" width="22" height="23" rx="5" fill="#ffe95b"/>
      <path d="M16 30q1-7 9-7h31" fill="none" stroke="#ffe689" stroke-width="4" stroke-linecap="round"/>
    </g>
    <path d="M44 40v7" stroke="#9b511d" stroke-width="5" stroke-linecap="round"/>
  </svg>`;
}
function questLandscape() {
  return `<svg viewBox="0 0 360 398" class="quest-field" aria-hidden="true" preserveAspectRatio="none">
    <path d="M0 123q62 28 143 1T360 83V398H0Z" fill="#e7f8d6"/>
    <path d="M0 269q70-11 169 12T360 248v150H0Z" fill="#daf4bf"/>
    <g fill="none" stroke-linecap="round">
      <path d="M127 68Q-2 131 77 181T145 254Q123 338 222 314T298 201" stroke="#fff" stroke-width="27"/>
      <path d="M127 68Q-2 131 77 181T145 254Q123 338 222 314T298 201" stroke="#abd9a7" stroke-width="6" stroke-dasharray="2 14"/>
      ${[[25,49],[163,136],[21,269],[323,332],[224,227],[72,336],[342,139]].map(([x,y])=>
        `<path d="M${x} ${y}l4 5m7-8-1 7m9-4-3 4" stroke="#a0d99a" stroke-width="4"/>`).join('')}
    </g>
    ${[[29,88],[192,180],[307,301],[60,279]].map(([x,y])=>
      `<g transform="translate(${x} ${y})"><path d="M0 2v20" stroke="#80c47b" stroke-width="4"/>
        <path d="M0 26q-15-1-13-12 11 0 13 12m0 0q2-16 14-15-1 14-14 15" fill="#85ce76"/>
        ${[0,90,180,270].map(a=>`<circle cy="7" r="5.8" fill="#fff" transform="rotate(${a})"/>`).join('')}
        <circle r="5" fill="#ffb62b"/></g>`).join('')}
  </svg>`;
}
function questHome(d) {
  const count = view(d.id).progress || 0, done = count === flavorLessons.length;
  const positions = [[35,17],[21,45],[40,64],[62,79]];
  const featured = appFriend(flavorLessons[Math.min(count,3)].answer);
  return `<section class="quest">
    <header>${appBrand()}<span>${icon('star')}${count*10} XP</span>${appMenu()}</header>
    <div class="quest-unit">
      <div><small>UNIT 1 · ${count} / 4</small><h1>Flavor quest</h1></div>
      <div class="quest-progress" aria-label="${count} of 4 lessons complete" role="img">
        ${flavorLessons.map((_,i)=>`<i class="${i<count?'complete':''}"></i>`).join('')}
      </div>
    </div>
    <div class="quest-land">
      ${questLandscape()}${questBuddy()}
      ${positions.map(([x,y],i)=>{
        const current = i === count;
        return action('quest-play',icon(i<count ? 'check' : current ? 'star' : 'lock'),
          `${flavorLessons[i].title}, ${i<count ? 'complete' : current ? 'play now' : 'locked'}`,
          `data-page="${i}" style="left:${x}%;top:${y}%" ${current ? 'aria-current="step"' : 'disabled'}`,
          'quest-stone ' + (i<count ? 'complete' : current ? 'current' : 'locked'));
      }).join('')}
      ${action('quest-play',questChest(done),done ? 'Open your prize' : 'Finish all four challenges to open your prize',
        done ? '' : 'disabled','quest-prize')}
    </div>
    <div class="quest-bottom">
      ${action('quest-play',done ? `${icon('trophy')} Open your prize` :
        `${count ? 'Play' : 'Start'} · ${flavorLessons[count].title} ${icon('arrow')}`,
        done ? 'Open your prize' : 'Play ' + flavorLessons[count].title,'','quest-launch')}
      ${appFooter(featured)}
    </div>
  </section>`;
}
function questLesson(d,s) {
  const count = view(d.id).progress || 0;
  if (count === flavorLessons.length) return {
    title:'Flavor scout', cls:'quest-lesson quest-win', body:`${questChest(true)}
      <h2 id="sheet-title-quest">Flavor scout!</h2><p>Four clues solved. You earned 40 XP.</p>
      ${action('close-sheet','Keep my badge','Keep my badge and return to the path','','quest-launch')}
      ${action('quest-restart','Play again','Restart the four lessons','','text-link')}`,
  };
  const lesson = flavorLessons[count], correct = s.choice === lesson.answer;
  return {title: lesson.title, cls:'quest-lesson', body:`
    <p class="eyebrow">Lesson ${count+1} of 4</p><h2 id="sheet-title-quest">${lesson.question}</h2>
    <div class="quest-answers">
    ${lesson.choices.map(id=>action('quest-choose', `${everydayProduct(bev(id))}<strong>${appLabel(id)}</strong>
      ${s.choice === id ? icon(correct ? 'check' : 'close') : ''}`,'Choose ' + appLabel(id),
      `data-bev="${id}" aria-pressed="${s.choice===id}" ${correct ? 'disabled' : ''}`, s.choice === id ? correct ? 'right' : 'wrong' : '')).join('')}
    </div>
    <div class="quest-response" role="status">${correct ? `<strong>Nice work!</strong> ${lesson.fact}` : s.choice
      ? `<strong>Try again.</strong> ${lesson.hint}` : 'Choose one drink to answer.'}</div>
    ${correct ? action('quest-claim', `Collect 10 XP ${icon('star')}`,'Collect 10 XP and finish this lesson','','quest-launch') : ''}` };
}
function questAction(name,button,v) {
  if (name === 'quest-play') return openSheet('quest','app-quiz');
  if (name === 'quest-choose') {
    state.sheet.choice = button.dataset.bev;
    const correct = state.sheet.choice === flavorLessons[v.progress || 0].answer;
    render({focus: correct ? {direction:'quest', selector:'[data-action=quest-claim]'} : null});
    return;
  }
  if (name === 'quest-restart') v.progress = 0;
  else if (name === 'quest-claim' && state.sheet.choice === flavorLessons[v.progress || 0]?.answer) {
    v.progress = (v.progress || 0) + 1;
    if (v.progress === flavorLessons.length) return openSheet('quest','app-quiz');
  }
  state.sheet = null;
  render({focus:{direction:'quest',selector:'.quest-launch'}});
  appMotion('.live-device .quest-buddy', [{transform:'translateY(0)'},{transform:'translateY(-13px) rotate(6deg)'},{transform:'translateY(0)'}],350);
}
