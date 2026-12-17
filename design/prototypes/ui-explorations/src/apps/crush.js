// 39 · Crush. A decision only changes the shortlist. Rankings are explicit.
const crushDeck = [
  ['orange','#ffeb9d','#ff8431','Citrus','Bright · Juicy'],
  ['diet','#fbc4ca','#f66b78','Cola','Crisp · Fizzy'],
  ['matcha','#e9f8ae','#9bcc70','Tea','Earthy · Smooth'],
  ['topo','#c7fff1','#5ed7d7','Mineral water','Mineral · Sparkling'],
  ['poppi','#ffc5df','#f881b1','Soda','Tart · Berry'],
  ['horchata','#ffeccf','#f0ba8f','Milk','Cinnamon · Creamy'],
  ['coldBrew','#f3d0b5','#d99074','Coffee','Roasted · Bold'],
  ['oat','#fff1d0','#ecb168','Latte','Toasty · Silky'],
];
function crushFruit(x,y,r,angle,lime = false) {
  const peel = lime ? '#97bc42' : '#fa7218', pulp = lime ? '#d6e86a' : '#ffae18';
  return `<g transform="translate(${x},${y}) rotate(${angle}) scale(${r/65})">
    <circle r="64" fill="${peel}" stroke="#fffae2" stroke-width="3"/>
    <circle r="58" fill="#fff7d6"/>
    ${Array.from({length:9},(_,i)=>`<g transform="rotate(${40*i})">
      <path d="M-2-6-16-47Q-17-52-10-53Q0-56 12-52Q18-50 16-45L2-6Q0-2-2-6" fill="${pulp}"/>
      <path d="m-5-44 3 12m7-5 2-9M1-20l1-5" fill="none" stroke="#fff9a5" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
    </g>`).join('')}
  </g>`;
}
function crushScene(id) {
  const fruit = ['orange', 'topo', 'poppi'].includes(id);
  return `<svg class="crush-scene" viewBox="0 0 340 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g fill="none" stroke="white" opacity=".37" stroke-width="1.3">
      <circle cx="170" cy="170" r="121"/><circle cx="170" cy="170" r="130"/>
      <circle cx="170" cy="170" r="160" stroke-dasharray="2 8"/>
    </g>
    <circle cx="170" cy="170" r="117" fill="white" opacity=".21"/>
    ${fruit ? `${crushFruit(325,84,64,13,id !== 'orange')}${crushFruit(10,249,79,-8,id === 'topo')}
      <g fill="#297c3f">
        <path d="M261 37q-28-23-64 4 28 30 64-4M66 277q45-11 54 54-50-8-54-54M57 51q39-4 42 37-43-12-42-37"/>
        <path d="M67 276q26-42 54-21-13 24-54 21M271 128q45 2 36 56-44-11-36-56" fill="#62a543"/>
      </g>
      <path d="M72 284q18 10 38 38M252 39q-22 4-40 2M277 136l25 38M65 58l29 24" stroke="#abd451" stroke-width="2" fill="none"/>` :
      [[64,238,35],[281,100,-20],[290,254,15],[40,64,-10]].map(([x,y,a]) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-25" y="-25" width="50" height="50" rx="11" fill="#fff" fill-opacity=".29" stroke="#fff" stroke-width="1.8"/><path d="M-17 3v-14q0-6 6-6H9" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>`).join('')}
    <g fill="#fff7e5"><path d="M66 103q3 19 17 19-15 2-17 19-3-17-18-19 15-1 18-19M249 220q4 24 22 24-19 2-22 24-3-21-21-24 18-1 21-24"/>
      <circle cx="51" cy="154" r="4"/><circle cx="98" cy="126" r="2.7"/><circle cx="300" cy="223" r="5"/><circle cx="282" cy="246" r="2.7"/>
    </g>
  </svg>`;
}
function crushHome(d) {
  const v = view(d.id), history = v.decisions || [], n = history.length;
  const top = `<header class="crush-top">
    ${appBrand()}${iconButton('crush-undo','rewind','Undo last swipe',n ? '' : 'disabled')}${appMenu()}
  </header>`;
  if (n === crushDeck.length) {
    const kept = history.filter(decision => decision.save && state.saved.has(decision.id));
    return `<section class="crush">${top}<div class="crush-empty">
      <div>${(kept.length ? kept : history).slice(0,3).map(o => art(bev(o.id))).join('')}</div>
      <h1>You’re all caught up.</h1><p>${kept.length} of ${n} picks in Want to Try</p>
      ${action('study-saved', 'See saved drinks', 'Open saved drinks', '', 'primary-button wide')}
      ${action('crush-restart','Go again','Restart the deck','','text-link')}
    </div></section>`;
  }
  const [id, light, dark, category, traits] = crushDeck[n];
  const item = bev(id), post = appFriend(id), saved = state.saved.has(id);
  const label = saved ? 'Keep' : 'Save';
  return `<section class="crush">
    ${top}
    <div class="crush-stack">
      <article class="crush-card" tabindex="0" aria-label="${item.name}. Swipe or press left to pass, right to save."
        style="--top:${light};--bottom:${dark}" data-bev="${id}">
        <div class="crush-meta"><span>${category}</span><span>${n+1} / ${crushDeck.length}</span></div>
        <div class="crush-hero">${crushScene(id)}${everydayProduct(item)}</div>
        <div class="crush-card-copy">
          <p>${item.brand} · ${traits}</p>
          ${action('detail', `<h1>${item.name}</h1>${icon('chevron')}`, 'Open ' + item.name, `data-bev="${id}"`)}
          <div class="crush-social">
            ${action('person', `${portrait(post)} ${post.user.split(' ')[0]}’s pick`, 'Open ' + post.user, `data-post="${post.id}"`)}
            ${drinkMark(post)}
            ${action('like', `${icon('heart')} ${post.likes+Number(state.likes.has(post.id))}`, 'Like ' + post.user + '’s tasting',
              `data-post="${post.id}" aria-pressed="${state.likes.has(post.id)}"`, state.likes.has(post.id) ? 'is-on' : '')}
          </div>
        </div>
        <span class="crush-stamp" aria-hidden="true"></span>
      </article>
    </div>
    <div class="crush-choices">
      ${action('crush-skip', `${icon('close')} Pass`, 'Pass on ' + item.name)}
      ${appRank(id, `${icon('star')} Tried it`, 'crush-rank')}
      ${action('save', `${icon('bookmark')} ${label}`, `${label} ${item.name} in Want to Try`, `data-bev="${id}" data-control="deck" aria-pressed="${saved}"`)}
    </div>
  </section>`;
}
function crushDecide(save) {
  const v = view('crush'), decisions = v.decisions ||= [];
  if (decisions.length >= crushDeck.length) return;
  const [id] = crushDeck[decisions.length], added = save && !state.saved.has(id);
  decisions.push({id, save, added});
  if (added) state.saved.add(id);
  render({ focus: { direction: 'crush', selector: decisions.length === crushDeck.length ? '.crush-empty .primary-button' : '.crush-card' } });
  appMotion('.live-device .crush-card', [{transform:'scale(.96) translateY(-5px)'},{transform:'none'}]);
  toast((save ? 'Saved ' : 'Passed on ') + appLabel(id) + '.');
}
function crushAction(name, button, v) {
  if (name === 'crush-skip') return crushDecide(false);
  if (name === 'crush-restart') v.decisions = [];
  if (name === 'crush-undo') {
    const decision = v.decisions?.pop();
    if (decision?.added) state.saved.delete(decision.id);
    if (decision) toast('Restored ' + appLabel(decision.id) + '.');
  }
  render({ focus:{ direction:'crush', selector:'.crush-card' } });
  appMotion('.live-device .crush-card', [{transform:'translateX(-20%) rotate(-6deg)'},{transform:'none'}]);
}
function installCrushDrag() {
  let drag = null;
  root.addEventListener('keydown', e => {
    if (!e.target.matches('.crush-card') || !['ArrowRight','ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) crushDecide(e.key === 'ArrowRight');
  });
  root.addEventListener('pointerdown', e => {
    const card = e.target.closest('.live-device .crush-card');
    if (!card || !e.isPrimary || e.button !== 0 || e.target.closest('button')) return;
    card.setPointerCapture(e.pointerId);
    drag = {card, id:e.pointerId, x:e.clientX, y:e.clientY};
  });
  root.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const {card,x} = drag, dx = e.clientX-x;
    card.style.transform = `translateX(${dx}px) rotate(${dx/19}deg)`;
    card.classList.toggle('keep',dx > 0);
    const stamp = card.querySelector('.crush-stamp');
    stamp.textContent = dx > 0 ? 'SAVE' : 'PASS';
    stamp.style.opacity = Math.min(1,Math.abs(dx)/70);
  });
  function end(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const {card,x,y} = drag, dx = e.clientX - x;
    drag = null;
    if (!card.isConnected) return;
    if (e.type === 'pointerup' && Math.abs(dx) > Math.max(58,card.offsetWidth * .22,Math.abs(e.clientY-y))) {
      crushDecide(dx > 0);
    } else {
      const from = card.style.transform;
      card.style.transform = '';
      card.querySelector('.crush-stamp').style.opacity = 0;
      if (from) appMotion('.live-device .crush-card',[{transform:from},{transform:'none'}]);
    }
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) root.addEventListener(event,end);
}
