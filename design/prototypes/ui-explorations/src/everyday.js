// 31B · Pour Everyday. Serving choices describe one tasting, never a new Bev.
// Unconfigured drinks can still be ranked without asking about a recipe.
const everydayShelf = [...new Set(['diet', 'oat', 'topo', 'poppi', 'orange', ...bevs.map(item => item.id)])];
function packagedServing(format, liquid, fizz = false) {
  return { options: [format, 'glass', 'ice'], liquid, fizz };
}
const everydayServings = {
  diet: { options: ['can', 'bottle', 'fountain'], liquid: '#572314', fizz: true, icon: 'colaCan' },
  oat: { cafe: 'oat' },
  matcha: { cafe: 'matcha' },
  topo: packagedServing('bottle', '#bde4df', true),
  poppi: packagedServing('can', '#ed8681', true),
  orange: packagedServing('bottle', '#ffa81e'),
  coldBrew: packagedServing('bottle', '#562414'),
};
const servingNames = {
  can: ['Can', 'From a can.'], bottle: ['Bottle', 'From a bottle.'],
  fountain: ['Fountain', 'From a fountain.'], glass: ['Glass', 'In a glass.'], ice: ['Over ice', 'Over ice.'],
};
function everydaySummary(order) {
  return order.serving ? servingNames[order.serving][1] : pourSummary(order);
}
function everydayIllustration(item, order) {
  const settings = everydayServings[item.id];
  if (settings?.cafe) return pourGlass(settings.cafe, { size: 1, ice: 2, syrup: 0, ...order }, 'daily');
  const serving = order.serving;
  if (serving === 'glass' || serving === 'ice') return everydayGlass(settings, serving === 'ice');
  if (serving === 'fountain') return fountainCup();
  if (serving === 'bottle' && settings?.liquid && settings.options[0] !== 'bottle') return sodaBottle(item, settings.liquid);
  return '';
}
function everydayProduct(item, cls = '') {
  const key = everydayServings[item.id]?.icon || item.icon;
  return art(item, cls, assets[key]);
}
// Snapshot the illustrated serving for the ranking and photo-free post. Its
// small score icon still identifies the same catalog drink on every occasion.
function everydaySnapshot(item, order) {
  const svg = everydayIllustration(item, order);
  if (!svg) return assets[everydayServings[item.id]?.icon || item.icon];
  const image = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" font-family="Arial,sans-serif" ');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(image);
}

// Sample comparisons only. Pick an existing ranking in the same category
// when possible, or a fellow fizzy drink for the Diet Coke example.
function everydayPeer(item, rankings = rankedBevs()) {
  const peers = rankings.filter(other => other.id !== item.id);
  return peers.find(other => other.category === item.category)
    || (everydayServings[item.id]?.fizz && peers.find(other => everydayServings[other.id]?.fizz))
    || peers[0];
}

// Keep five choices within thumb reach. Search covers the full demo catalog.
function everydayShortcuts(selected) {
  const size = 5, start = Math.max(0, everydayShelf.indexOf(selected) - size + 1);
  const nearby = everydayShelf.slice(start, start + size);
  return `<nav class="everyday-shelf" aria-label="Quick picks">
    ${nearby.map(id => action('everyday-pick', everydayProduct(bev(id)), `Choose ${bev(id).name}`,
      `data-bev="${id}" aria-pressed="${id === selected}"`)).join('')}
    ${iconButton('rank-start', 'search', 'Search all Bevs', '', 'everyday-search')}
  </nav>`;
}
function everydayDetails(settings, order, editing) {
  if (settings?.cafe) {
    const summary = everydaySummary(order);
    if (editing) return `${pourControls(order)}
      ${action('everyday-customize', `Done ${icon('check')}`, 'Done customizing', 'aria-expanded="true"', 'pour-submit')}`;
    return `<div class="everyday-custom">
      ${action('everyday-customize', `${icon('sliders')}<strong>Customize</strong>
        <span>${summary || 'Size, ice, syrup'}</span>${icon('chevron')}`,
        'Customize size, ice and syrup' + (summary ? '. ' + summary : ''), 'aria-expanded="false"')}
    </div>`;
  }
  if (!settings?.options) return '';
  return `<div class="pour-options everyday-serving" role="group" aria-label="Optional serving details">
    <strong>Serving<small>Optional</small></strong>
    ${settings.options.map(value => action('everyday-serve', servingNames[value][0],
      `Serving, ${servingNames[value][0]}`, `data-choice="${value}" aria-pressed="${order.serving === value}"`)).join('')}
  </div>`;
}
function everydayHome(d) {
  const v = view(d.id), item = bev(v.current || everydayShelf[0]);
  const order = v.servings?.[item.id] || {}, summary = everydaySummary(order);
  const settings = everydayServings[item.id];
  const subtitle = [item.brand !== item.name && item.brand, item.category].filter(Boolean).join(' · ');
  return `${studyHeader(d, latestTitles[d.id].brand)}
    <section class="pour everyday" aria-label="Quick rank">
      <div class="pour-title" aria-live="polite"><h1>${esc(item.name)}</h1><p>${esc(subtitle)}</p></div>
      ${pourStage(item.id, everydayIllustration(item, order) || everydayProduct(item, 'everyday-product'), summary, 'Bev')}
      ${everydayShortcuts(item.id)}
      <div class="pour-slip">
        ${everydayDetails(settings, order, v.customizing)}
        <span role="status" class="latest-sr">${summary || 'No serving details added.'}</span>
        ${v.customizing ? '' : `<h2>How was it?</h2>
        <div class="everyday-reactions" role="group" aria-label="How was it?">
          ${[['not', 'Not for me'], ['okay', 'It was okay'], ['loved', 'Loved it']].map(([bucket, label]) =>
            action('rank-bucket', `${everydayFace(bucket)}<strong>${label}</strong>`, `${label} · Rank ${item.name}`,
              `data-bev="${item.id}" data-bucket="${bucket}"`)).join('')}
        </div>
        ${pourFriend(friendPost(item.id))}`}
      </div>
    </section>`;
}
function everydayPicker() {
  return `<label class="search-field">${icon('search')}
      <input type="search" data-input="everyday-find" placeholder="Search drinks or brands" aria-label="Search drinks or brands" autocomplete="off">
    </label>
    <div class="rank-choices">
      ${bevs.map(item => action('rank-select', `${everydayProduct(item)}<span><strong>${esc(item.name)}</strong>
        <small>${esc(item.brand)} · ${esc(item.category)}</small></span>${icon('chevron')}`,
        `Choose ${item.name}`, `data-bev="${item.id}"`, 'rank-choice')).join('')}
      <p class="everyday-empty" hidden>No drinks found. Try another name or brand.</p>
    </div>`;
}
function filterEverydayPicker(input) {
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
  const query = normalize(input.value);
  const choices = input.closest('.sheet-body').querySelector('.rank-choices');
  let matches = 0;
  for (const row of choices.querySelectorAll('.rank-choice')) {
    row.hidden = !normalize(row.textContent).includes(query);
    if (!row.hidden) matches++;
  }
  choices.querySelector('.everyday-empty').hidden = matches > 0;
}
function everydayAction(name, button, v) {
  const { bev: id, bucket, control, choice } = button.dataset;
  if (name === 'rank-bucket' && id) {
    // The first impression is already on the shelf. Go straight to comparison.
    const order = v.servings?.[id] || {};
    openSheet('pour-everyday', 'rank', {
      step: 'compare', bev: id, bucket, caption: everydaySummary(order), photo: null,
      servedImage: everydaySnapshot(bev(id), order),
    });
    return true;
  }
  if (name === 'rank-select' || (name === 'rank-start' && id)) {
    v.current = id;
    v.customizing = false;
    setScreen('feed');
    return true;
  }
  const current = v.current || everydayShelf[0];
  const picking = name === 'latest-step' || name === 'everyday-pick';
  if (picking) {
    const offset = control === 'next' ? 1 : -1;
    const index = (everydayShelf.indexOf(current) + offset + everydayShelf.length) % everydayShelf.length;
    v.current = id || everydayShelf[index];
    v.customizing = false;
  } else if (name === 'everyday-customize') {
    v.customizing = !v.customizing;
  } else if (name === 'everyday-serve' || name === 'latest-order') {
    const order = (v.servings ||= {})[current] ||= {};
    const key = control || 'serving', value = control ? Number(choice) : choice;
    if (order[key] === value) delete order[key];
    else order[key] = value;
  } else return false;
  const focus = name === 'everyday-customize' && v.customizing
    ? { direction: 'pour-everyday', selector: '.pour-options button' } : null;
  render({ focus });
  animateLatestChange('pour-everyday', picking ? 'latest-step' : 'latest-order');
  return true;
}

function everydayFace(bucket) {
  const eyes = bucket === 'loved'
    ? '<path d="M13 15c-5-5-10 2 0 8 10-6 5-13 0-8Zm16 0c-5-5-10 2 0 8 10-6 5-13 0-8Z" fill="#ad421f"/>'
    : '<ellipse cx="14" cy="18" rx="1.9" ry="2.6"/><ellipse cx="28" cy="18" rx="1.9" ry="2.6"/>';
  const mouth = { not: 'M15 29Q21 23 27 29', okay: 'M16 27H26', loved: 'M14 26Q21 36 28 26' }[bucket];
  return `<svg class="everyday-face" viewBox="0 0 42 42" aria-hidden="true" fill="currentColor">
    <circle cx="21" cy="21" r="19" fill="var(--butter)" stroke="currentColor" stroke-width="1.7"/>
    <path d="M8 15Q10 10 15 8" stroke="#fff8de" stroke-linecap="round" stroke-width="3" fill="none"/>
    ${eyes}<path d="${mouth}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" fill="none"/>
    <path d="M9 24h3m18 0h3" stroke="#eb9b65" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function sodaBottle(item, liquid) {
  return `<svg class="everyday-art" viewBox="0 0 220 270" aria-hidden="true">
    <defs>
      <linearGradient id="everyday-cola">
        <stop stop-color="#562611"/><stop offset=".34" stop-color="${liquid}"/>
        <stop offset=".77" stop-color="#2b130e"/><stop offset="1" stop-color="#6d3418"/>
      </linearGradient>
      <linearGradient id="everyday-foil">
        <stop stop-color="#a6a6a4"/><stop offset=".24" stop-color="#fcfaf1"/>
        <stop offset=".5" stop-color="#e8e8e4"/><stop offset=".85" stop-color="#a7aca9"/><stop offset="1" stop-color="#d1d4d2"/>
      </linearGradient>
    </defs>
    <ellipse cx="110" cy="253" rx="62" ry="10" fill="#a65921" opacity=".17"/>
    <g stroke="#542d19" stroke-width="2.4" stroke-linejoin="round">
      <path d="M90 18h40v25c0 33 35 37 35 77v42c0 15-7 17-7 35 0 17 8 26 5 44-2 19-22 19-29 13q-24 8-48 0c-7 6-27 6-29-13-3-18 5-27 5-44 0-18-7-20-7-35v-42c0-40 35-44 35-77Z" fill="#fff7d8"/>
      <path d="M94 46q16-5 32 0c2 32 35 35 35 74v42c0 15-7 16-7 35 0 17 8 27 5 43-2 13-17 15-25 9q-24 8-48 0c-8 6-23 4-25-9-3-16 5-26 5-43 0-19-7-20-7-35v-42c0-39 33-42 35-74Z" fill="url(#everyday-cola)" stroke="none"/>
      <path d="M86 20V9c0-8 48-8 48 0v11q-24 5-48 0Z" fill="#b72c21"/>
      <path d="M91 10h37" stroke="#ef6a56" stroke-width="6" stroke-dasharray="1.5 4"/>
      <path d="M87 29h46" stroke-linecap="round" stroke-width="4"/>
      <path d="M55 112q55 9 110 0v63q-55 9-110 0Z" fill="url(#everyday-foil)"/>
    </g>
    <g text-anchor="middle" transform="rotate(-8 110 146)" fill="#c72f22" font-weight="700">
      <text x="110" y="141" font-size="18" letter-spacing="-.7">bevi</text>
      <text x="110" y="158" font-size="12" letter-spacing="-.3" textLength="61" lengthAdjust="spacingAndGlyphs">${esc(item.name)}</text>
    </g>
    <g stroke="#fff" fill="none" stroke-linecap="round">
      <path d="M104 37v9c0 19-13 26-19 37M71 108q1-8 5-15m-5 30v39m1 50-2 21" stroke-width="5" opacity=".55"/>
      <path d="M148 99q-5-10-10-14m11 105q-2 13 0 22m-58 21 2 14m33-15-1 14" stroke-width="3" opacity=".33"/>
    </g>
  </svg>`;
}

function fountainCup() {
  return `<svg class="everyday-art" viewBox="0 0 232 268" aria-hidden="true">
    <defs>
      <linearGradient id="everyday-cup">
        <stop stop-color="#fffbec"/><stop offset=".35" stop-color="#fffef8"/><stop offset=".85" stop-color="#ede1ce"/><stop offset="1" stop-color="#faefdb"/>
      </linearGradient>
      <clipPath id="everyday-body"><path d="M39 66h154l-19 175c-2 18-114 18-116 0Z"/></clipPath>
    </defs>
    <ellipse cx="116" cy="248" rx="82" ry="12" fill="#a65921" opacity=".17"/>
    <g stroke="#5c2a18" stroke-width="2.4" stroke-linejoin="round">
      <path d="M119 60 139 6q2-5 12 2l-17 53Z" fill="#fffaf1"/>
      <path d="m137 16 9 5m-15 11 9 5m-15 11 9 5" stroke="#d13e28" stroke-width="6"/>
      <path d="M39 66h154l-19 175c-2 18-114 18-116 0Z" fill="url(#everyday-cup)"/>
      <g clip-path="url(#everyday-body)" stroke="none">
        <path d="M20 71h186v176h-27C103 239 110 102 20 101ZM35 117c75 0 58 120 126 138H25Z" fill="#d4432b"/>
        <path d="M150 87q50 10 40 83l-17 77c4-55-17-85-23-160Z" fill="#732110" opacity=".21"/>
        <path d="M52 89l14 126" stroke="#fff" opacity=".45" stroke-linecap="round" stroke-width="6"/>
      </g>
      <path d="M39 62l7-14c6-11 134-11 140 0l7 14" fill="#fff7e6"/>
      <path d="M31 63c0-13 170-13 170 0v8c0 14-170 14-170 0Z" fill="url(#everyday-cup)"/>
      <path d="M32 65q84 14 168 0" fill="none" stroke-width="1.4"/>
    </g>
    <g transform="rotate(-9 116 156)">
      <ellipse cx="116" cy="156" rx="48" ry="35" fill="#fff7df" stroke="#70341a" stroke-width="2"/>
      <text x="116" y="159" font-weight="700" fill="#562615" font-size="34" text-anchor="middle" letter-spacing="-2">bevi</text>
      <text x="116" y="172" fill="#a83224" font-weight="700" font-size="7" letter-spacing="1.5" text-anchor="middle">FOUNTAIN</text>
    </g>
  </svg>`;
}

function everydayGlass({ liquid, fizz }, ice) {
  const cubes = [[59,83,-12],[102,64,15],[136,90,-18],[83,118,21],[123,136,-5]];
  return `<svg class="everyday-art" viewBox="0 0 232 268" aria-hidden="true">
    <defs><linearGradient id="everyday-light">
      <stop stop-color="#fff" stop-opacity=".6"/><stop offset=".15" stop-color="#fff" stop-opacity=".05"/>
      <stop offset=".3" stop-color="#fffded" stop-opacity=".32"/><stop offset=".56" stop-color="#ffe7b3" stop-opacity=".07"/>
      <stop offset=".88" stop-color="#50270e" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity=".35"/>
    </linearGradient></defs>
    <ellipse cx="116" cy="249" rx="85" ry="11" fill="#a65921" opacity=".17"/>
    <path d="M36 46c0-18 160-18 160 0l-13 192c-2 23-132 23-134 0Z" fill="#fff7e5" stroke="#67371c" stroke-width="2.5"/>
    <path d="M43 75h146l-12 153c-1 16-121 16-122 0Z" fill="${liquid}"/>
    <ellipse cx="116" cy="75" rx="73" ry="12" fill="${liquid}"/>
    <ellipse cx="116" cy="75" rx="73" ry="12" fill="#fff" opacity=".27"/>
    ${fizz ? Array.from({ length: 23 }, (_, i) =>
      `<circle cx="${63 + i * 31 % 105}" cy="${84 + i * 19 % 140}" r="${1 + i % 3}" stroke="#fff" stroke-width="1.3" fill="none" opacity=".85"/>`).join('') : ''}
    ${ice ? cubes.map(([x,y,r]) => `<g transform="translate(${x} ${y}) rotate(${r} 19 19)">
      <rect width="38" height="36" rx="7" fill="#fff" fill-opacity=".46" stroke="#fffbef" stroke-width="2"/>
      <path d="M6 20V10q0-4 5-4h14" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
    </g>`).join('') : ''}
    <path d="M38 46h156l-12 191c-2 22-130 22-132 0Z" fill="url(#everyday-light)"/>
    <path d="M36 46c0 19 160 19 160 0" stroke="#67371c" stroke-width="2" fill="none"/>
    <path d="M54 65l8 118m119-113-5 69" stroke="#fff" stroke-opacity=".8" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}
