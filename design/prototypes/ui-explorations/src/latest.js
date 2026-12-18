// Collection 04. All data, including orders and replies, lives in the demo tab.
function latestHome(d) {
  const homes = { pour: pourHome, 'pour-everyday': everydayHome, dial: dialHome, postcard: postcardHome, junction: junctionHome, bloom: bloomHome, roundtable: roundtableHome };
  return homes[d.id](d);
}

function latestNav(d, screen) {
  const destinations = {
    pour: [['Order', 'sliders'], 'discover', 'rank', 'lists', 'profile'],
    'pour-everyday': [['Shelf', 'home'], 'discover', 'rank', 'lists', 'profile'],
    dial: [['Tuner', 'dial'], 'lists', 'rank', 'discover', 'profile'],
    postcard: [['Mail', 'mail'], 'lists', 'rank'],
    junction: [['Lines', 'junction'], 'map', 'rank', 'lists', 'discover'],
    bloom: [['Garden', 'flower'], 'lists', 'rank', 'discover', 'profile'],
    roundtable: [['Rooms', 'users'], 'discover', 'rank'],
  }[d.id];
  const labels = { lists: ['Lists', 'bookmark'], discover: ['Find', 'search'], profile: ['You', 'user'], map: ['Places', 'pin'] };
  const buttons = destinations.map(dest => {
    if (dest === 'rank') {
      const label = { postcard: 'New postcard', roundtable: 'Share a Bev' }[d.id] || 'Rank';
      return action('rank-start', `${icon('plus')}<span>${label}</span>`, label === 'Rank' ? 'Rank a Bev' : label, '', 'nav-rank');
    }
    const [label, symbol] = Array.isArray(dest) ? dest : labels[dest];
    const id = Array.isArray(dest) ? 'feed' : dest;
    return action('screen', `${icon(symbol)}<span>${label}</span>`, `Open ${label}`,
      `data-screen="${id}" ${screen === id ? 'aria-current="page"' : ''}`);
  }).join('');
  return `<nav class="study-nav latest-nav" aria-label="Bevi navigation">${buttons}</nav>
    <div class="home-indicator" aria-hidden="true"><span></span></div>`;
}

function latestStep(which, label) {
  return iconButton('latest-step', which === 'next' ? 'arrow' : 'back', label, `data-control="${which}"`);
}

function latestPostAdded(post) {
  const cards = view('postcard'), table = view('roundtable');
  cards.back = false;
  table.topic = 'friends';
  (table.seats ||= {}).friends = post.id;
  if (garden.some(([id]) => id === post.bev)) view('bloom').plant = post.bev;
}

// 31 · Pour. One base Bev and a human-readable note, no extra catalog entries.
const pours = ['oat', 'matcha', 'coldBrew'];
const pourOptions = [
  ['size', 'Size', ['Small', 'Medium', 'Large']],
  ['ice', 'Ice', ['None', 'Light', 'Regular']],
  ['syrup', 'Syrup', ['None', 'A little', 'Extra']],
];
function pourOrder(v) {
  return (v.orders ||= {})[pours[v.focus]] ||= { size: 1, ice: 2, syrup: 1 };
}
function pourSummary(order) {
  const size = pourOptions[0][2][order.size];
  const ice = ['no ice', 'light ice', 'regular ice'][order.ice];
  const syrup = ['no syrup', 'a little syrup', 'extra syrup'][order.syrup];
  const summary = [size, ice, syrup].filter(Boolean).join(', ');
  return summary ? summary[0].toUpperCase() + summary.slice(1) + '.' : '';
}

function pourGlass(id, order, prefix = 'pour') {
  const [dark, mid, light] = {
    oat: ['#5f2b14', '#b45d25', '#ffe9bc'],
    matcha: ['#344b17', '#739438', '#f0f3c5'],
    coldBrew: ['#2c140e', '#693016', '#b95119'],
  }[id];
  const ice = [[64,75,14],[129,93,-21],[98,55,-13],[53,121,-9],[158,59,17],[98,110,28],[139,135,-8]];
  const syrup = [0, 12, 32][order.syrup];
  return `<svg viewBox="0 0 232 268" aria-hidden="true" class="pour-glass" style="--glass-scale:${[.8,.91,1][order.size]}">
    <defs>
      <clipPath id="${prefix}-rim"><path d="M38 62Q116 42 194 62L178 235Q175 253 116 254T54 235Z"/></clipPath>
      <linearGradient id="${prefix}-mix" x2="0" y2="1">
        <stop stop-color="${dark}"/><stop offset=".34" stop-color="${mid}"/>
        <stop offset=".76" stop-color="${light}"/><stop offset="1" stop-color="${light}"/>
      </linearGradient>
      <linearGradient id="${prefix}-light">
        <stop stop-color="#fff" stop-opacity=".44"/><stop offset=".09" stop-color="#fff" stop-opacity=".06"/>
        <stop offset=".19" stop-color="#fff" stop-opacity=".32"/><stop offset=".27" stop-color="#fff" stop-opacity=".03"/>
        <stop offset=".8" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#512301" stop-opacity=".23"/>
      </linearGradient>
    </defs>
    <ellipse cx="121" cy="248" rx="87" ry="12" fill="#a65921" opacity=".17"/>
    <path d="M35 59C34 40 195 39 197 59L181 239C178 263 55 262 51 239Z" fill="#fff6df" stroke="#693313" stroke-width="2.5"/>
    <g clip-path="url(#${prefix}-rim)">
      <path fill="url(#${prefix}-mix)" d="M28 68Q110 35 205 68V260H32Z"/>
      <path fill="${light}" opacity=".58" d="M41 125C61 97 91 125 100 140S142 167 139 123C180 144 143 180 197 144V241H45Z"/>
      <path fill="${mid}" opacity=".62" d="M40 84C141 63 66 164 119 178C152 184 155 138 193 122L196 82Z"/>
      <path fill="${light}" opacity=".7" d="M30 164C109 198 75 145 127 168C176 189 127 192 193 135V254H30Z"/>
      <path fill="#b14c16" opacity="${syrup ? .79 : 0}" d="M39 ${249-syrup}q30 -7 70 -1t87 -3v56H39Z"/>
      <ellipse cx="116" cy="65" rx="80" ry="13" fill="${dark}"/>
      <path d="M147 41L98 193" stroke="${dark}" stroke-width="10" opacity=".61"/>
      ${ice.slice(0,[0,3,7][order.ice]).map(([x,y,a]) => `<g transform="translate(${x} ${y}) rotate(${a})">
        <rect width="35" height="31" rx="7" fill="#fffbf0" fill-opacity=".31" stroke="#fff9df" stroke-opacity=".75"/>
        <path d="M5 18V8Q5 5 9 5H24" fill="none" stroke="#fff9eb" stroke-width="3.5" stroke-linecap="round" opacity=".83"/>
      </g>`).join('')}
      <path fill="url(#${prefix}-light)" d="M28 45h186v215H28z"/>
      <path d="M48 75L61 212M184 78L174 187" stroke="#fff" stroke-opacity=".68" stroke-width="3" stroke-linecap="round"/>
    </g>
    <path d="M143 63L162 5" stroke="#572b13" stroke-width="13" stroke-linecap="round"/>
    <path d="M143 63L162 5" stroke="#fbf1cc" stroke-width="9" stroke-linecap="round"/>
    <path d="M143 63L162 5" stroke="#b64a1d" stroke-width="9" stroke-dasharray="7 7"/>
    <path d="M31 56C31 39 201 38 201 56V63C201 84 31 84 31 63Z" fill="#fff9e7" fill-opacity=".32" stroke="#693313" stroke-width="2.3"/>
    <path d="M32 56C32 74 200 74 200 56" fill="none" stroke="#693313" stroke-width="1.65"/>
    <ellipse cx="116" cy="164" rx="47" ry="36" fill="#fff6da" stroke="#70341a" stroke-width="1.9" transform="rotate(-9 116 164)"/>
    <g transform="rotate(-9 116 164)" fill="#683217" text-anchor="middle">
      <text x="116" y="169" font-size="34" font-weight="700" letter-spacing="-2">bevi</text>
      <text x="116" y="183" font-size="7" font-weight="700" letter-spacing="2">CAFÉ</text>
    </g>
  </svg>`;
}

function pourStage(id, picture, summary, group) {
  return `<div class="pour-stage">
    ${latestStep('previous', 'Previous ' + group)}
    ${action('detail', picture, `Open ${bev(id).name}. ${summary}`, `data-bev="${id}"`, 'pour-art')}
    <svg class="pour-strokes" viewBox="0 0 300 220" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
      <path d="M63 39l13 13M55 62l14 3M79 27l5 14M236 148l11-7M234 160l14 3M227 170l6 9"/>
      <path d="M241 38q3 15 12 16-11 0-12 15-1-15-12-15 10-1 12-16ZM51 137q1 10 9 11-7 1-9 11-2-10-9-11 8-1 9-11Z" fill="#fff4d5"/>
    </svg>
    ${latestStep('next', 'Next ' + group)}
  </div>`;
}
function pourControls(order) {
  return pourOptions.map(([key, title, choices]) => `<div class="pour-options" role="group" aria-label="${title}">
      <strong>${title}</strong>${choices.map((label,i) => action('latest-order', label, `${title}, ${label}`,
        `data-control="${key}" data-choice="${i}" aria-pressed="${order[key] === i}"`)).join('')}</div>`).join('');
}
function pourFriend(post) {
  if (!post) return '';
  return `<div class="pour-friend">${action('person', `${avatar(post)}${post.user.split(' ')[0]}’s pick`, `Open ${post.user}`, `data-post="${post.id}"`)}
      ${drinkMark(post)}${postActions(post, true)}</div>`;
}

function pourHome(d) {
  const v = view(d.id), id = pours[v.focus], order = pourOrder(v);
  const item = bev(id), post = friendPost(id), summary = pourSummary(order);
  return `${studyHeader(d, latestTitles[d.id].brand)}
    <section class="pour" aria-label="Build a drink">
      <div class="pour-title" aria-live="polite"><h1>${item.name}</h1><p>${item.brand}</p></div>
      ${pourStage(id, pourGlass(id, order), summary, 'café drink')}
      <div class="pour-slip">
        ${pourControls(order)}
        <span role="status" class="latest-sr">${summary}</span>
        ${action('latest-rank-order', `Rank this order ${icon('arrow')}`, `Rank this order. ${item.name}. ${summary}`, `data-bev="${id}"`, 'pour-submit')}
        ${pourFriend(post)}
      </div>
    </section>`;
}

// 32 · Dial. Keep the native range control mounted throughout a pointer drag.
const stations = [
  ['88.3', 'Roasted', 'coldBrew', '#c0997c'],
  ['92.7', 'Mellow', 'oat', '#e9be91'],
  ['97.1', 'Earthy', 'matcha', '#acd488'],
  ['101.5', 'Citrus', 'orange', '#ff884f'],
  ['105.9', 'Crisp', 'topo', '#87d4e2'],
];
function dialLabel(index) {
  const [frequency, flavor, id] = stations[index];
  return `${frequency} · ${flavor} · ${bev(id).name}`;
}
function dialTrack(index) {
  const [frequency, flavor, id, color] = stations[index], post = friendPost(id);
  return `<div class="dial-display">
      <h1>${frequency}<small> FM</small></h1>
      <span><i aria-hidden="true"></i>${flavor}</span>
    </div>
    <div class="dial-record" style="--label:${color}">
      <div class="dial-vinyl" aria-hidden="true"><span></span></div>
      ${postPhoto(post, 'dial-sleeve')}
      <span class="dial-side" aria-hidden="true">B / ${twoDigits(index + 1)}</span>
    </div>
    <div class="dial-credit">
      ${action('detail', `<strong>${bev(id).name}</strong><small>Picked by ${post.user}</small>`,
        `View ${bev(id).name}`, `data-bev="${id}"`)}
      ${drinkMark(post)}
    </div>`;
}
function dialNote(index) {
  const post = friendPost(stations[index][2]);
  return `<article class="dial-note"><p>“${post.caption}”</p>${postActions(post)}</article>`;
}
function tuneDial(input) {
  const index = Number(input.value), pane = input.closest('.dial');
  view('dial').station = index;
  input.setAttribute('aria-valuetext', dialLabel(index));
  pane.style.setProperty('--tuned', `${index * 25}%`);
  pane.querySelector('.dial-track').innerHTML = dialTrack(index);
  pane.querySelector('.dial-social').innerHTML = dialNote(index);
}
function dialHome(d) {
  const index = view(d.id).station ?? 3;
  return `${studyHeader(d, latestTitles[d.id].brand)}
    <section class="dial" style="--tuned:${index * 25}%">
      <div class="dial-track" aria-live="polite">${dialTrack(index)}</div>
      <div class="dial-tuner">
        <div class="dial-band" aria-hidden="true">
          <div class="dial-ticks">${Array.from({length: 49}, () => '<i></i>').join('')}</div>
          <div class="dial-frequencies">${stations.map(([fm]) => `<span>${fm}</span>`).join('')}</div>
          <div class="dial-needle"></div>
        </div>
        <input type="range" data-input="tuner" aria-label="Tune a flavor station" aria-valuetext="${dialLabel(index)}"
          min="0" max="${stations.length - 1}" step="1" value="${index}">
      </div>
      <div class="dial-controls">${latestStep('previous', 'Previous flavor station')}
        <span>Drag to tune</span>${latestStep('next', 'Next flavor station')}</div>
      <div class="dial-social">${dialNote(index)}</div>
    </section>`;
}

// 33 · Postcard. Keep the same post ID on both sides, including repeat rankings.
function mailStack() {
  return [...state.posts, ...['matcha','topo','orange','oat'].map(friendPost)];
}
function postage(post) {
  return `<span class="mail-stamp" aria-hidden="true">${postArt(post)}<small>BEVI · 01</small></span>
    <svg class="mail-seal" viewBox="0 0 117 64" aria-hidden="true" stroke="currentColor" fill="none">
      <g transform="rotate(-12 32 32)">
        <circle cx="32" cy="32" r="30"/><circle cx="32" cy="32" r="26"/>
        <path d="M7 24H57M7 40H57"/>
        <g stroke="none" fill="currentColor" text-anchor="middle" font-weight="700" font-size="7" letter-spacing="1.2">
          <text x="32" y="20">POST</text><text x="32" y="35" font-size="10">BEVI</text><text x="32" y="50">NYC</text>
        </g>
      </g>
      ${[19,27,35,43].map(y => `<path d="M58 ${y}q14-8 28 0t28 0"/>`).join('')}
    </svg>`;
}
function postcardHome(d) {
  const v = view(d.id), stack = mailStack(), post = stack[v.focus];
  const back = Boolean(v.back), own = post.initials === 'AL';
  const reply = state.comments[post.id]?.at(-1);
  const name = own ? 'You' : post.user.split(' ')[0];
  const place = esc(post.place);
  const front = `<div class="mail-picture">${post.photo
    ? `<img class="personal-photo" src="${post.photo}" alt="${esc(post.user)}’s photo of ${bev(post.bev).name}">`
    : `<span class="mail-illustration" style="--paper:${bev(post.bev).color}">${postArt(post)}</span>`}
      <div><small>Greetings from</small><strong>${place}</strong></div>
    </div>
    <div class="mail-byline"><span>${avatar(post)}<strong>${name}</strong></span>${drinkMark(post)}</div>`;
  const message = `<div class="mail-letter">
      <div class="mail-address"><div><small>TO</small><strong>${own ? 'My friends' : 'Alex Lane'}</strong></div>${postage(post)}</div>
      <p class="mail-message">${esc(post.caption || 'Wish you were here!')}</p>
      <span class="mail-signature">— ${own ? 'Alex' : name}</span>
      ${reply ? `<p class="mail-answer">Your reply · ${esc(reply)}</p>` : ''}
      <div class="mail-byline"><strong>${bev(post.bev).name}</strong>${drinkMark(post)}</div>
    </div>`;
  return `${studyHeader(d, latestTitles[d.id].brand)}
    <section class="mail">
      <div class="mail-head"><h1>Postcards</h1><span aria-live="polite">${twoDigits(v.focus + 1)} / ${twoDigits(stack.length)}</span></div>
      <div class="mail-stack">
        ${action('latest-flip', back ? message : front,
          back ? `${post.caption || 'Wish you were here!'}. Show the photograph` : `Read the postcard from ${name} at ${place}`,
          `data-post="${post.id}" aria-pressed="${back}"`, `mail-card ${back ? 'mail-back' : 'mail-front'}`)}
      </div>
      <div class="mail-controls">${latestStep('previous','Previous postcard')}
        ${action('latest-flip', `${icon('flip')}${back ? 'See photo' : 'Read note'}`, back ? 'Show the front of this postcard' : 'Read the back of this postcard', 'data-control="flip"', 'mail-turn')}
        ${latestStep('next','Next postcard')}</div>
      <div class="mail-bottom">${back
          ? action('comments', `${icon('mail')} ${own ? 'Open replies' : 'Reply to ' + name}`, `Open postcard replies for ${name}`, `data-post="${post.id}" data-control="mail-reply"`, 'mail-reply')
          : action('detail', `<strong>${bev(post.bev).name}</strong><small>${place}</small>`, `Open ${bev(post.bev).name}`, `data-bev="${post.bev}"`)}
        ${postActions(post, true)}</div>
    </section>`;
}

// 34 · Junction. Shared stations let a rider change taste lines in place.
const tasteLines = {
  a: { name: 'Rich', color: '#c94020', stops: ['coldBrew', 'oat', 'matcha'], path: 'M34 55H208Q222 55 232 65L287 120' },
  b: { name: 'Sweet', color: '#1252ab', stops: ['oat', 'horchata', 'poppi', 'orange'], path: 'M157 55V124Q157 136 167 146L217 196Q228 207 241 207H303' },
  c: { name: 'Fizzy', color: '#087556', stops: ['diet', 'topo', 'poppi'], path: 'M35 132V160Q35 170 43 178L69 204Q78 213 91 213H138Q145 213 151 207H227' },
};
const stationsByBev = {
  coldBrew: [34,55,'Cold brew','above'], oat: [157,55,'Oat latte','above'],
  matcha: [287,120,'Matcha','below'], horchata: [157,136,'Horchata','right'],
  diet: [35,132,'Diet Coke','above'], topo: [94,213,'Topo Chico','below'],
  poppi: [227,206,'Poppi','below'], orange: [303,207,'Orange','below'],
};
function linesFor(id) {
  return Object.keys(tasteLines).filter(key => tasteLines[key].stops.includes(id));
}
function routeBadge(key) {
  return `<span class="junction-badge" style="background:${tasteLines[key].color}">${key.toUpperCase()}</span>`;
}
function junctionHome(d) {
  const v = view(d.id), lineKey = v.line || 'a', line = tasteLines[lineKey];
  const id = v.stop || 'oat', index = line.stops.indexOf(id), post = friendPost(id);
  const transfer = linesFor(id).find(key => key !== lineKey);
  const next = line.stops[index + 1];
  const otherStops = Object.entries(stationsByBev);
  return `${studyHeader(d, latestTitles[d.id].brand)}
    <section class="junction" style="--route-color:${line.color}">
      <div class="junction-head"><h1>Taste lines</h1>${icon('junction')}</div>
      <div class="junction-lines" role="group" aria-label="Choose a taste line">
        ${Object.entries(tasteLines).map(([key, l]) => action('latest-line',
          `${routeBadge(key)}${l.name}`, `Take the ${l.name} line`, `data-choice="${key}" aria-pressed="${lineKey === key}"`)).join('')}
      </div>
      <div class="junction-plot" role="group" aria-label="Choose a drink station">
        <svg viewBox="0 0 340 264" aria-hidden="true">
          ${Object.entries(tasteLines).sort(([a],[b]) => Number(a === lineKey) - Number(b === lineKey)).map(([key,l]) =>
            `<path d="${l.path}" stroke="${l.color}" stroke-width="${key === lineKey ? 10 : 6}" opacity="${key === lineKey ? 1 : .6}"/>`).join('')}
        </svg>
        ${otherStops.map(([stop,[x,y,label,place]]) => {
          const lines = linesFor(stop);
          return action('latest-stop', `<i></i><span class="label-${place}">${label}</span>`,
            `${bev(stop).name}, ${lines.map(k => tasteLines[k].name).join(' and ')} line`,
            `data-bev="${stop}" style="left:${x*100/340}%;top:${y*100/264}%" aria-pressed="${id === stop}"`,
            `junction-stop${lines.length > 1 ? ' is-transfer' : ''}`);
        }).join('')}
      </div>
      <article class="junction-ticket">
        <div class="junction-counter"><strong>${routeBadge(lineKey)} ${line.name} line</strong>
          <span>STOP ${twoDigits(index + 1)} / ${twoDigits(line.stops.length)}</span></div>
        <div class="junction-drink" aria-live="polite">
          ${action('detail', `<strong>${bev(id).name}</strong><small>${post.user} · ${post.place}</small>`,
            `Open ${bev(id).name}`, `data-bev="${id}"`)}${drinkMark(post)}
        </div>
        <div class="junction-next">
          ${iconButton('latest-stop', 'back', 'Previous stop', `data-control="previous" ${index ? `data-bev="${line.stops[index-1]}"` : 'disabled'}`)}
          ${action('latest-stop', `${next ? 'Next · ' + stationsByBev[next][2] : 'End of line'}${icon('arrow')}`,
            next ? `Next stop, ${bev(next).name}` : 'End of line', `data-control="next" ${next ? `data-bev="${next}"` : 'disabled'}`)}
        </div>
        ${transfer ? action('latest-line', `${icon('shuffle')} Transfer to ${routeBadge(transfer)} ${tasteLines[transfer].name}`, `Transfer here to the ${tasteLines[transfer].name} line`, `data-choice="${transfer}" data-control="transfer"`, 'junction-transfer') : ''}
        <p class="caption">${post.caption}</p>${postActions(post)}
      </article>
    </section>`;
}

// 35 · Bloom. A bed of eight sample Bevs, independent of the full profile total.
// Each flower center is also the hit point of an accessible button above the SVG.
const garden = [
  ['oat', 40, 99, '#d95937', '#8e301e', 6],
  ['matcha', 126, 54, '#fffef2', '#ecc24d', 12],
  ['poppi', 217, 96, '#ef776f', '#963a52', 8],
  ['topo', 310, 68, '#a89bd9', '#644779', 9],
  ['diet', 83, 200, '#f4ba3f', '#994418', 11],
  ['coldBrew', 161, 157, '#f2afbd', '#ac435b', 6],
  ['horchata', 249, 217, '#fff7dc', '#aa6122', 10],
  ['orange', 324, 169, '#f48230', '#a44918', 7],
];
function gardenStem([, x, y], index) {
  const direction = index % 2 ? -1 : 1, height = 318 - y;
  const stem = index < 4 ? '#678256' : '#3c643c';
  const leaves = [0.32,0.54,0.76].map((part,i) => {
    const side = i % 2 ? -direction : direction;
    return `<g transform="translate(${direction * 9} ${height * part}) scale(${side} 1)">
      <path d="M0 0Q-2 -28 33 -36Q26 -6 0 0" fill="${i === 1 ? '#799151' : stem}"/>
      <path d="M0 0L24 -27" stroke="#fbf4c9" opacity=".45" fill="none"/>
    </g>`;
  }).join('');
  return `<g transform="translate(${x} ${y})">
    <path d="M0 0Q${direction*20} ${height*.49} 0 ${height}" stroke="${stem}" stroke-width="3.5" fill="none"/>
    ${leaves}
  </g>`;
}
// Separate square viewboxes keep flowers round when the landscape resizes.
function blossom([, , , color, center, count], index, open) {
  const direction = index % 2 ? -1 : 1, scale = index < 4 ? 1 : .88;
  const petals = Array.from({ length: count }, (_,i) => `<g transform="rotate(${i*360/count})">
    <path d="${count > 8 ? 'M0 0C-7 -4 -10 -33 0 -32C9 -33 8 -9 0 0' : 'M0 0C-11 -1 -24 -33 -5 -31Q0 -36 5 -31C25 -34 12 -1 0 0'}"
      fill="${color}" stroke="${center}" stroke-opacity=".19" stroke-width=".7"/>
    <path d="M0 -7Q-1 -12 0 -22" stroke="${center}" stroke-opacity=".32" fill="none"/>
  </g>`).join('');
  return `<svg viewBox="-34 -34 68 68" aria-hidden="true">
    <g transform="rotate(${direction*17}) scale(${scale})">
      ${open ? `<g class="bloom-open">${petals}
        <circle r="10" fill="${center}"/><circle r="6.6" stroke="#ffdd83" stroke-dasharray="1 3" stroke-width="2" fill="none"/>
        <circle r="4.5" fill="#523425" opacity=".35"/>
      </g>` : `<path d="M0 14C-17 13 -20 -9 -5 -19Q2 -26 10 -17C18 -9 16 11 0 14" fill="${color}" stroke="${center}" stroke-width="1.4"/>
        <path d="M-8 -16Q6 -13 9 4" stroke="${center}" stroke-width="1.4" opacity=".5" fill="none"/>
        <path d="M0 19Q-17 11 -17 -4L-5 4L0 -4L4 5L17 -3Q17 12 0 19" fill="#4d713f"/>`}
    </g>
  </svg>`;
}
function gardenBed(selected, ranked) {
  const grasses = Array.from({length: 55}, (_,i) => {
    const x = (i*37)%360, size = 9+(i*23)%58;
    return `<path d="M${x} 308q-10 -${size*.81} ${i%2 ? -17 : 15} -${size}q-8 10 -3 ${size}Z"
       fill="${['#54753d','#789948','#3e612d','#95aa56'][i%4]}"/>`;
  }).join('');
  return `<div class="garden-bed" role="group" aria-label="Select a flower or bud">
    <svg viewBox="0 0 360 300" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 114Q69 66 156 118T360 92V305H0Z" fill="#dae2bf"/>
      <path d="M0 164Q74 184 165 146T360 122V305H0Z" fill="#bccc9d"/>
      <path d="M0 214Q126 150 255 217T360 199V305H0Z" fill="#95ad72"/>
      <path d="M20 40q8 -3 13 4 4 -9 10 -8m-3 -9q5 -1 8 3 2 -5 7 -5m113 54q8 -2 12 4 4 -8 11 -7" fill="none" stroke="#4f694a" stroke-linecap="round" stroke-width="1.6"/>
      ${garden.map(gardenStem).join('')}
      <path d="M0 280Q93 231 230 272T360 255V301H0Z" fill="#719554"/>
      ${grasses}
      ${Array.from({length:24}, (_,i) => `<circle cx="${(i*71)%360}" cy="${253+(i*31)%48}" r="${1+i%3}" fill="${i%2 ? '#ffdd79' : '#fffbe9'}"/>`).join('')}
    </svg>
    ${garden.map(([id,x,y],i) => action('latest-flower', blossom(garden[i],i,ranked.has(id)) + '<span></span>',
      `${bev(id).name}, ${ranked.has(id) ? 'in bloom' : 'closed bud, ready to rank'}`,
      `style="left:${x*100/360}%;top:${y/3}%" data-bev="${id}" aria-pressed="${selected === id}"`, 'garden-plant')).join('')}
  </div>`;
}
function bloomHome(d) {
  const id = view(d.id).plant || 'poppi', ranked = new Set(rankedBevs().map(item => item.id));
  const count = garden.filter(([key]) => ranked.has(key)).length;
  const open = ranked.has(id), own = state.ranking[id], post = friendPost(id);
  const item = bev(id), next = garden.find(([key]) => !ranked.has(key) && key !== id);
  return `${studyHeader(d, latestTitles[d.id].brand)}
    <section class="bloom">
      <div class="bloom-title"><h1>My <em>garden</em></h1>
        <p role="status">${count} of ${garden.length} in bloom · ${count === garden.length ? 'Every flower is open' : 'Tap a bud to grow it'}</p>
      </div>
      ${gardenBed(id, ranked)}
      <div class="bloom-info">
        <div class="bloom-label">${icon('flower')} ${open ? 'In bloom' : 'Ready to bloom'}
          ${next ? action('latest-flower', `Next bud ${icon('arrow')}`, `Select ${bev(next[0]).name}, the next bud`, `data-control="next-bud" data-bev="${next[0]}"`) : ''}</div>
        <div class="bloom-pick" aria-live="polite">
          ${action('detail', `<strong>${item.name}</strong><small>${open ? 'Your rating' : post.user + '’s rating'}</small>`,
            `Open ${item.name}`, `data-bev="${id}"`)}
          ${drinkMark(open ? {bev:id, score:own?.score || item.score} : post)}
        </div>
        ${action('rank-start', `${open ? 'Rank again' : 'Rank to bloom'} ${icon('plus')}`,
          `${open ? 'Re-rank' : 'Rank'} ${item.name}`, `data-bev="${id}"`, 'bloom-plant')}
        <div class="bloom-note"><p>${open ? `<strong>${post.user.split(' ')[0]}</strong> · ` : ''}${post.caption}</p>${postActions(post, true)}</div>
      </div>
    </section>`;
}

// 36 · Commons × Orbit. Seats are per room. The conversation belongs to the
// selected post, so a reply follows the same person into another room.
const roomNames = { friends: 'Friends', coffee: 'Coffee', bubbles: 'Bubbles' };
function roomPosts(room) {
  if (room === 'coffee') return ['coldBrew', 'oat'].map(friendPost);
  if (room === 'bubbles') return ['topo', 'diet'].map(friendPost);
  return [...state.posts.slice(0,1), ...['oat','matcha','diet','topo'].map(friendPost)];
}
function portrait(post) {
  const [skin, hair, shirt, paper] = {
    MC: ['#f7c097','#452633','#7c9954','#dce7c7'],
    TP: ['#d8956a','#252438','#a74436','#f5c286'],
    NB: ['#98573b','#332031','#ece6d3','#cdb8ed'],
    EB: ['#f6c097','#8b4828','#56648e','#d4e5e6'],
    AL: ['#e4a885','#402d29','#365850','#e9d6a9'],
  }[post.initials];
  const styles = {
    MC: '<path d="M8 41Q1 9 24 7T46 41Z"/>',
    TP: '<path d="M11 26Q1 8 17 8Q27 -1 37 9Q46 13 39 27Z"/>',
    NB: '<circle cx="15" cy="19" r="12"/><circle cx="33" cy="19" r="12"/><circle cx="24" cy="11" r="10"/><circle cx="11" cy="32" r="9"/><circle cx="37" cy="32" r="9"/>',
    EB: '<path d="M10 23Q9 13 14 11L9 8L22 9Q28 2 37 9L34 11Q39 13 38 24Z"/>',
    AL: '<ellipse cx="24" cy="19" rx="15" ry="13"/>',
  };
  return `<svg viewBox="0 0 48 48" aria-hidden="true" class="round-portrait">
    <circle cx="24" cy="24" r="24" fill="${paper}"/>
    <g fill="${hair}">${styles[post.initials]}</g>
    <path d="M5 49Q6 36 24 36T43 49" fill="${shirt}"/>
    <g fill="${skin}"><rect x="20" y="29" width="8" height="11" rx="4"/>
      <circle cx="12" cy="25" r="3.2"/><circle cx="36" cy="25" r="3.2"/>
      <rect x="12" y="11" width="24" height="24" rx="11"/>
    </g>
    <path fill="${hair}" d="${post.initials === 'MC' || post.initials === 'NB'
      ? 'M11 24Q10 6 24 9 Q39 7 37 24Q28 22 25 11Q21 21 11 24Z'
      : 'M10 24Q7 8 26 8Q40 8 37 23L32 15Q25 19 14 17Z'}"/>
    <g fill="#312128"><circle cx="19" cy="23" r="1.2"/><circle cx="29" cy="23" r="1.2"/></g>
    <path d="M21 29q3 3 6 0" stroke="#612e30" stroke-width="1.3" stroke-linecap="round" fill="none"/>
    ${post.initials === 'TP' || post.initials === 'AL' ? '<g fill="none" stroke="#392338" stroke-width="1.25"><circle cx="18.5" cy="23.5" r="4.3"/><circle cx="29.5" cy="23.5" r="4.3"/><path d="M23 23h2"/></g>' : ''}
  </svg>`;
}
function orbitalTable(posts, current) {
  const seats = {
    2: [[15,35],[85,65]],
    3: [[16,28],[84,30],[50,85]],
    4: [[17,27],[81,24],[83,73],[19,76]],
    5: [[50,14],[86,42],[72,82],[28,82],[14,42]],
  }[posts.length];
  const [x,y] = seats[posts.indexOf(current)];
  const item = bev(current.bev);
  return `<div class="round-orbit" role="group" aria-label="Pick a friend at the table">
    <svg viewBox="0 0 360 302" preserveAspectRatio="none" class="round-sky" aria-hidden="true">
      <ellipse cx="180" cy="151" rx="158" ry="128" stroke-dasharray="2 7"/>
      <ellipse cx="180" cy="151" rx="142" ry="110"/>
      <ellipse cx="180" cy="151" rx="108" ry="94" stroke-dasharray="1 6"/>
      <path d="M180 151L${x*3.6} ${y*3.02}" class="round-ray"/>
      <g stroke="var(--accent)"><path d="M41 151h13m-6.5 -6.5v13M307 151h9m-4.5 -4.5v9M140 259h8m-4 -4v8"/></g>
      <g fill="var(--accent)" stroke="none"><circle cx="126" cy="50" r="2"/><circle cx="275" cy="70" r="2"/><circle cx="290" cy="221" r="2"/></g>
    </svg>
    ${action('detail', `${drinkMark(current)}<strong>${item.name}</strong>`,
      `Open ${current.user}’s ${item.name}, score ${current.score}`, `data-bev="${item.id}"`, 'round-center')}
    ${posts.map((post,i) => action('latest-seat',
      `<span>${portrait(post)}${postArt(post)}</span><strong>${post.initials === 'AL' ? 'You' : post.user.split(' ')[0]}</strong>`,
      `See ${post.user}’s ${bev(post.bev).name}`,
      `data-post="${post.id}" aria-pressed="${post.id === current.id}" style="left:${seats[i][0]}%;top:${seats[i][1]}%"`,
      'round-seat')).join('')}
  </div>`;
}
function roundtableHome(d) {
  const v = view(d.id), room = v.topic || 'friends', posts = roomPosts(room);
  const post = posts.find(p => p.id === v.seats?.[room]) || posts[0];
  const reply = state.comments[post.id]?.at(-1), own = post.initials === 'AL';
  const speaker = own ? 'You' : post.user;
  const replyText = own ? 'Open conversation' : `Reply to ${post.user.split(' ')[0]}…`;
  return `${studyHeader(d, latestTitles[d.id].brand)}
    <section class="roundtable">
      <div class="round-title"><h1>Roundtable</h1><span>${icon('users')} ${posts.length} seated</span></div>
      ${studySegment('latest-room', Object.entries(roomNames), room, 'room')}
      ${orbitalTable(posts, post)}
      <article class="round-note">
        <div class="round-person">
          <div aria-live="polite">
            ${action(own ? 'screen' : 'person', `<strong>${speaker}</strong><small>${postTime(post)} · ${post.place}</small>`,
              `Open ${post.user}’s profile`, own ? 'data-screen="profile"' : `data-post="${post.id}"`)}
            <p class="caption">${esc(post.caption || bev(post.bev).name)}</p>
          </div>
          ${post.photo ? postPhoto(post) : ''}
        </div>
        ${reply ? `<p class="round-reply">You · ${esc(reply)}</p>` : ''}
        <div class="round-footer">
          ${action('comments', replyText, replyText, `data-control="reply" data-post="${post.id}"`, 'round-compose')}
          ${postActions(post, true)}
        </div>
      </article>
    </section>`;
}

function latestAction(name, button, dir) {
  if (dir === 'pour-everyday' && everydayAction(name, button, view(dir))) return true;
  if (!name.startsWith('latest-')) return false;
  const v = view(dir);
  const { control, choice, bev: id, room, post } = button.dataset;
  const to = selector => ({ direction: dir, selector });
  let focus;
  if (name === 'latest-open') {
    const destination = latestDestination(dir, id);
    if (destination) {
      Object.assign(v, destination.change);
      setScreen('feed');
    }
    return true;
  }
  if (name === 'latest-step') {
    const step = control === 'next' ? 1 : -1;
    const wrap = (i, length) => (i + step + length) % length;
    if (dir === 'dial') v.station = wrap(v.station ?? 3, stations.length);
    else if (dir === 'pour') v.focus = wrap(v.focus, pours.length);
    else if (dir === 'postcard') {
      v.focus = wrap(v.focus, mailStack().length);
      v.back = false;
    }
  } else if (name === 'latest-order') {
    pourOrder(v)[control] = Number(choice);
  } else if (name === 'latest-rank-order') {
    openSheet(dir, 'rank', { step: 'gut', bev: id, caption: pourSummary(pourOrder(v)), photo: null });
    return true;
  } else if (name === 'latest-flip') v.back = !v.back;
  else if (name === 'latest-line') {
    const stops = tasteLines[choice].stops;
    v.line = choice;
    if (!stops.includes(v.stop || 'oat')) v.stop = stops[0];
    if (control === 'transfer') focus = to(`.junction-lines [data-choice="${choice}"]`);
  } else if (name === 'latest-stop') {
    v.stop = id;
    const options = linesFor(id);
    if (!options.includes(v.line || 'a')) v.line = options[0];
    if (control) {
      const stops = tasteLines[v.line || 'a'].stops;
      const end = (control === 'next' ? stops.at(-1) : stops[0]) === id;
      focus = to(end ? `.junction-stop[data-bev="${id}"]` : `.junction-next [data-control="${control}"]`);
    }
  } else if (name === 'latest-flower') {
    v.plant = id;
    if (control) focus = to(`.garden-plant[data-bev="${id}"]`);
  } else if (name === 'latest-room') v.topic = room;
  else if (name === 'latest-seat') (v.seats ||= {})[v.topic || 'friends'] = post;
  render({ focus });
  animateLatestChange(dir, name);
  return true;
}

// Animate only the changed item. Re-rendering a like, sheet or comparison
// should never replay an opening animation across the whole gallery.
function animateLatestChange(dir, name) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const changes = {
    'latest-flip': ['.mail-card', { transform: 'rotateY(83deg)', opacity: .65 }],
    'latest-seat': ['.round-center .drink-mark', { transform: 'scale(.84)', opacity: .45 }],
    'latest-room': ['.round-orbit', { transform: 'translateY(-4px)', opacity: .55 }],
    'latest-flower': ['.bloom-pick', { transform: 'translateY(5px)', opacity: .55 }],
    'latest-order': ['.pour-art', { transform: 'translateY(-2px)' }],
    'latest-step': ['.pour-art, .dial-record, .mail-card', { transform: 'translateX(7px)', opacity: .6 }],
    'latest-stop': ['.junction-drink', { transform: 'translateX(5px)', opacity: .6 }],
  };
  const change = changes[name];
  if (!change) return;
  const device = root.querySelector(`.live-device[data-direction="${dir}"]`);
  device?.querySelector(change[0])?.animate?.([change[1], { transform: 'none', opacity: 1 }],
    { duration: name === 'latest-flip' ? 240 : 160, easing: 'ease-out' });
}

// A drink in a collection or search result can lead directly into the study.
// Only offer the jump when the sample data actually includes that destination.
const latestTitles = {
  pour: { brand: 'THE ORDER COUNTER', list: 'My orders', saved: 'To order', find: 'What’s your usual?' },
  'pour-everyday': { brand: 'QUICK RANK', list: 'My Bevs', saved: 'Want to Try', find: 'Find a Bev.' },
  dial: { brand: 'TASTE RADIO', list: 'On repeat', saved: 'Up next', find: 'Find your sound.' },
  postcard: { brand: 'AIR MAIL', list: 'My album', saved: 'Wish list', find: 'Worth writing home about.' },
  junction: { brand: 'BEVI TRANSIT', list: 'My stops', saved: 'Next stops', find: 'Find a stop' },
  bloom: { brand: 'YOUR COLLECTION', list: 'In bloom', saved: 'For later', find: 'Grow your garden.' },
  roundtable: { brand: 'COMMONS × ORBIT', list: 'My picks', saved: 'To try', find: 'Bring a Bev to the table.' },
};
function latestDestination(dir, id) {
  if (dir === 'pour-everyday') return { label: 'Quick rank', change: { current: id, customizing: false } };
  if (dir === 'pour') {
    const focus = pours.indexOf(id);
    if (focus >= 0) return { label: 'Customize', change: { focus } };
  } else if (dir === 'dial') {
    const station = stations.findIndex(([, , key]) => key === id);
    if (station >= 0) return { label: `Tune to ${stations[station][0]}`, change: { station } };
  } else if (dir === 'postcard') {
    const stack = mailStack(), focus = stack.findIndex(post => post.bev === id);
    if (focus >= 0) return { label: 'Read card', post: stack[focus], change: { focus, back: true } };
  } else if (dir === 'junction') {
    const options = linesFor(id);
    const current = view(dir).line || 'a';
    if (options.length) return { label: 'Show stop', change: { stop: id, line: options.includes(current) ? current : options[0] } };
  } else if (dir === 'bloom') {
    const flower = garden.findIndex(([key]) => key === id);
    if (flower >= 0) return { label: 'View plant', flower, change: { plant: id } };
  } else if (dir === 'roundtable') {
    for (const topic of Object.keys(roomNames)) {
      const post = roomPosts(topic).find(p => p.bev === id);
      if (post) {
        const label = post.initials === 'AL' ? 'Your seat' : `${post.user.split(' ')[0]}’s seat`;
        return { label, post, change: { topic, seats: { ...view(dir).seats, [topic]: post.id } } };
      }
    }
  }
  return null;
}
function latestShortcut(d, item, destination = latestDestination(d.id, item.id)) {
  if (!destination) return '';
  return action('latest-open', `${destination.label} ${icon('arrow')}`,
    `${destination.label} · ${item.name}`, `data-bev="${item.id}"`, 'latest-jump');
}
function latestCollectionCard(d, item, index, saved) {
  const target = latestDestination(d.id, item.id);
  const marked = state.saved.has(item.id);
  const value = state.ranking[item.id]?.score || item.score;
  const position = saved ? 'TO TRY' : twoDigits(index + 1);
  const scoreMark = saved ? '' : drinkMark({ bev: item.id, score: value });
  let illustration = d.id === 'pour-everyday' ? everydayProduct(item) : art(item);
  if (d.id === 'bloom' && target) {
    illustration = blossom(garden[target.flower], target.flower, initiallyRanked.has(item.id) || state.ranking[item.id]);
  } else if (d.id === 'postcard' && target?.post.photo) {
    illustration = `<img class="personal-photo" alt="${esc(target.post.user)}’s ${item.name}" src="${target.post.photo}">`;
  } else if (d.id === 'roundtable' && target) {
    illustration = portrait(target.post);
  } else if (d.id === 'junction') {
    illustration = linesFor(item.id).map(routeBadge).join('');
  }
  const goTo = latestShortcut(d, item, target) || action('rank-start', `Rank ${icon('plus')}`,
    `Rank ${item.name}`, `data-bev="${item.id}"`, 'latest-jump');
  const line = target?.change.line;
  return `<article class="collection-card latest-pick"${line ? ` style="--route-color:${tasteLines[line].color}"` : ''}>
    <span class="collection-position">${position}</span>
    ${action('detail', `<span class="latest-picture">${illustration}</span>
      <span class="pick-name"><strong>${item.name}</strong><small>${item.category}</small></span>`,
      `Explore ${item.name}`, `data-bev="${item.id}"`, 'pick-info')}
    <div class="pick-score">${scoreMark}${iconButton('save','bookmark',`${marked ? 'Remove' : 'Save'} ${item.name}`,
      `data-bev="${item.id}" aria-pressed="${marked}"`,marked ? 'is-on' : '')}</div>
    ${goTo}
  </article>`;
}
