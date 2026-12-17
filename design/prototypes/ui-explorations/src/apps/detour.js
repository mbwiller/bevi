// 38 · Detour. All positions, times and turns refer to this drawing only.
const walkStops = [
  { id: 'corner', name: 'Corner Store', kind: 'Market', bev: 'topo', minutes: 4, distance: '0.2', points: [[177,246],[177,200],[285,200],[285,150]],
    steps: ['Head north on Elm St', 'Turn right on Spring St', 'Left on Lake Ave to Corner Store'] },
  { id: 'sunday', name: 'Sunday Coffee', kind: 'Café', bev: 'oat', minutes: 6, distance: '0.3', points: [[177,246],[83,246],[83,150]],
    steps: ['Walk west on Pine St', 'Turn right on Willow St'] },
  { id: 'greenhouse', name: 'Greenhouse', kind: 'Tea shop', bev: 'matcha', minutes: 3, distance: '0.1', points: [[177,246],[177,291],[83,291],[83,337]],
    steps: ['Head south on Elm St', 'Turn right on Pearl St', 'Left on Willow St to Greenhouse'] },
  { id: 'deli', name: 'Lake Deli', kind: 'Deli', bev: 'diet', minutes: 7, distance: '0.4', points: [[177,246],[230,246],[230,337],[285,337]],
    steps: ['Walk east on Pine St', 'Turn right on Broad St', 'Left on Mill St to Lake Deli'] },
];
function walkStop(v) { return walkStops.find(stop => stop.id === v.walkStop) || walkStops[0]; }
function detourBlocks() {
  const xs = [-29, 28, 83, 129, 177, 230, 285, 333], ys = [-24, 57, 102, 150, 200, 246, 291, 337, 385, 449];
  let blocks = '';
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const x = xs[i] + 4, y = ys[j] + 4, w = xs[i+1] - x - 4, h = ys[j+1] - y - 4;
      const seed = i * 41 + j * 19;
      blocks += `<g transform="translate(${x} ${y})">
        <rect fill="${seed%5 ? '#ebe9e4' : '#f4ead8'}" rx="3" width="${w}" height="${h}"/>
        <path fill="#dcdad6" d="M4 4h${w/2-6}v${h/3}H4Z M${w/2+2} 4H${w-4}v${h/2}h-7V12H${w/2+2}Z"/>
        <rect fill="#e1dfdb" x="4" y="${h*.55}" width="${seed%3 ? w/2-4 : w-8}" height="${h*.35}" rx="1"/>
        ${seed % 2 ? `<path fill="#d8d6d2" d="M${w-5} ${h-5}h-10v-6h10z"/>` : ''}
      </g>`;
    }
  }
  return blocks;
}
const streetBlocks = detourBlocks();
function pocketPark(x,y,w,h) {
  return `<g transform="translate(${x},${y})">
    <rect width="${w}" height="${h}" fill="#c2e7c8" rx="4"/>
    <path d="M0 0L${w} ${h}M0 ${h}L${w} 0" stroke="#edf6de" stroke-width="3"/>
    ${Array.from({length:18}, (_,i) => `<circle cx="${6+i*31%(w-12)}" cy="${6+i*17%(h-12)}" r="${2 + i%3}" fill="${i%3 ? '#a6dcb0' : '#95d0a7'}"/>`).join('')}
  </g>`;
}
function detourDrawing(stop, step) {
  const [x,y] = stop.points[step ?? 0];
  const route = stop.points.slice(step ?? 0).map(([px,py]) => px + ',' + py).join(' ');
  const labels = [[129,124,-90,'Grove St'],[177,164,-90,'Elm St'],[229,126,-90,'Broad St'],[285,243,-90,'Lake Ave'],
    [28,239,-90,'Hill Ave'],[158,337,0,'Mill St'],[112,244,0,'Pine St'],[139,199,0,'Spring St'],[238,289,0,'Pearl St'],
    [129,355,-90,'Grove St'],[83,221,-90,'Willow St']];
  return `<svg class="detour-drawing" aria-hidden="true" viewBox="0 0 390 420" preserveAspectRatio="none">
    <rect width="390" height="420" fill="#fffefa"/>${streetBlocks}
    ${pocketPark(32,61,93,85)}${pocketPark(234,205,47,82)}${pocketPark(33,295,92,38)}
    <path d="M320 0c4 83 64 87 29 188s-9 146-34 232h90V0Z" fill="#bce1c6"/>
    <path d="M328 0c4 84 63 92 29 190s-8 143-33 230h72V0Z" fill="#a9dafa"/>
    <path d="M332 0c5 95 51 99 17 189s-10 150-30 231" fill="none" stroke="#fffef6" stroke-width="3"/>
    <path d="M-5 390Q94 360 154 310T390 41M285 246h120" fill="none" stroke="#d6d8d3" stroke-width="11"/>
    <path d="M-5 390Q94 360 154 310T390 41M285 246h120" fill="none" stroke="#fffffa" stroke-width="9"/>
    <g font-family="Inter,sans-serif" text-anchor="middle" font-size="8" fill="#746f6a" stroke="#fff" stroke-width="2" paint-order="stroke">
      ${labels.map(([tx,ty,r,t])=>`<text x="${tx}" y="${ty+2}" transform="rotate(${r} ${tx} ${ty})">${t}</text>`).join('')}
      <text x="248" y="246" stroke="none" fill="#3e7251" transform="rotate(-60 248 246)">The Green</text>
      <text x="372" y="173" stroke="none" font-style="italic" font-size="11" fill="#3979a2" transform="rotate(-77 372 173)">East River</text>
      <text x="192" y="81" font-weight="650" fill="#7c7776" stroke="none" font-size="10" letter-spacing="2.6">WEST END</text>
    </g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="${route}" stroke="white" stroke-width="9"/>
      <polyline points="${route}" stroke="#211c32" stroke-width="5"/>
      <polyline points="${route}" stroke="white" stroke-width="2" stroke-dasharray=".1 12"/>
    </g>
    <circle cx="${x}" cy="${y}" r="22" fill="#1865ff" opacity=".16"/>
    <circle cx="${x}" cy="${y}" r="9.5" fill="#2074f8" stroke="white" stroke-width="3"/>
  </svg>`;
}
function detourHome(d) {
  const v = view(d.id), stop = walkStop(v), post = appFriend(stop.bev);
  const step = v.walkStep, preview = step != null, finished = step === stop.steps.length;
  const rank = `${icon('walk')} Preview walk · ${stop.minutes} min`;
  return `<section class="detour">
    <div class="detour-map" role="group" aria-label="Illustrated neighborhood with four sample stops">
      ${detourDrawing(stop, step)}
      <header>
        ${appMenu()}
        ${action('detour-list', `${icon('search')}<strong>Find a drink nearby</strong>${icon('down')}`, 'Browse nearby stops', '', 'detour-find')}
        ${appProfile()}
      </header>
      ${walkStops.map(place => {
        const [x,y] = place.points.at(-1);
        return action('detour-select', `${art(bev(place.bev))}<span>${place.minutes} min</span>`,
          `${place.name}, ${appLabel(place.bev)}, ${place.minutes} minutes away`,
          `data-venue="${place.id}" style="left:${x/390*100}%;top:${y/420*100}%" aria-pressed="${place === stop}"`, 'detour-pin');
      }).join('')}
      <span class="detour-disclaimer">Sample map</span>
    </div>
    <div class="detour-panel" aria-live="polite">
      ${preview ? `<div class="detour-top"><p>Walk preview · ${stop.distance} mi</p>
        ${iconButton('detour-end','close','End walk preview')}</div>
        <div class="walk-cue">${icon(finished ? 'pin' : 'walk')}
          <div><small>${finished ? 'Destination' : `Step ${step + 1} of ${stop.steps.length}`}</small>
          <h2>${finished ? stop.name : stop.steps[step]}</h2></div>
        </div>
        <div class="walk-actions">
          ${iconButton('detour-back','back','Previous step',step === 0 ? 'disabled' : '')}
          ${finished ? appRank(stop.bev, 'Rank ' + appLabel(stop.bev)) :
            action('detour-next', `Next step ${icon('arrow')}`, 'Next walking step', '', 'primary-button')}
        </div>`
      : `<div class="detour-top"><p>${stop.kind} · ${stop.distance} mi</p>
          ${action('detour-list', `All stops ${icon('list')}`,'See all four stops')}
        </div>
        <h1>${stop.name}</h1>
        <div class="detour-drink">
          ${action('detail', `<img src="${post.photo}" alt=""><span><strong>${appLabel(post.bev)}</strong>
            <small>${post.user.split(' ')[0]}’s pick</small></span>`, 'Open ' + appLabel(post.bev), `data-bev="${post.bev}"`)}
          ${drinkMark(post)}
          ${appBookmark(post.bev)}
        </div>
        <div class="walk-actions">
          ${action('detour-preview', rank, 'Preview walk to ' + stop.name, '', 'primary-button')}
          ${action('like', `${icon('heart')} ${post.likes+Number(state.likes.has(post.id))}`, 'Like ' + post.user + '’s post',
            `data-post="${post.id}" aria-pressed="${state.likes.has(post.id)}"`, state.likes.has(post.id) ? 'is-on' : '')}
        </div>`}
    </div>
  </section>`;
}
function detourStops(d) {
  const selected = walkStop(view(d.id));
  return { title: 'Nearby stops', cls: 'detour-stops', body: `<h2 id="sheet-title-${d.id}">Nearby stops</h2>
    <p>Sample walking times from the blue dot.</p>
    ${[...walkStops].sort((a,b) => a.minutes - b.minutes).map(stop =>
      action('detour-select', `${art(bev(stop.bev))}<span>${stop.name}<small>${appLabel(stop.bev)}</small></span>
      <strong>${stop.minutes} min</strong>${icon(stop === selected ? 'check' : 'chevron')}`, 'Choose ' + stop.name,
      `data-venue="${stop.id}" aria-pressed="${stop === selected}"`, 'detour-option')).join('')}` };
}
function detourAction(name, button, v, dir) {
  if (name === 'detour-list') { openSheet(dir, 'app-stops'); return true; }
  if (name === 'detour-select') {
    v.walkStop = button.dataset.venue;
    v.walkStep = null;
    state.sheet = null;
  } else if (name === 'detour-preview') v.walkStep = 0;
  else if (name === 'detour-back') v.walkStep = Math.max(0, v.walkStep - 1);
  else if (name === 'detour-next') v.walkStep = Math.min(walkStop(v).steps.length, v.walkStep + 1);
  else v.walkStep = null;
  const focus = v.walkStep == null ? `.detour-pin[aria-pressed=true]` :
    v.walkStep === walkStop(v).steps.length ? '.walk-actions [data-action=rank-start]' : '[data-action=detour-next]';
  render({ focus: {direction:dir, selector: focus} });
  appMotion(`[data-direction="${dir}"] .detour-panel`, [{transform:'translateY(7px)'},{transform:'translateY(0)'}]);
  return true;
}
