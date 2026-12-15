const directions = [
  { id: 'quiet', name: 'Quiet', number: '01', tone: 'light', color: '#f4f2ec', ink: '#282b27', accent: '#444b40', font: 'Inter', size: '29 / 12', label: 'Less, with intention.', description: 'A calm, familiar daily feed. Fine rules, open space and a single neutral accent let the drink do the talking.', structure: 'Spacious single column', navigation: 'Understated five-tab bar', signature: 'A familiar feed with room to breathe.', tradeoff: 'Easy to learn; fewer posts visible at once.', tags: ['Warm neutral', 'Fine rules', 'Open space'] },
  { id: 'field', name: 'Field', number: '02', tone: 'light', color: '#e5ecdf', ink: '#273e2e', accent: '#496347', font: 'DM Sans', size: '35 / 13', label: 'A small daily ritual.', description: 'Sage, cream and a relaxed rhythm. A personal tasting journal that feels collected over time.', structure: 'Dated journal entries', navigation: 'Soft, grounded navigation', signature: 'A quieter, more personal way to follow friends.', tradeoff: 'Gentler hierarchy; less information at a glance.', tags: ['Sage', 'Humanist', 'Journal'] },
  { id: 'journal', name: 'Journal', number: '03', tone: 'light', color: '#ede8df', ink: '#302c27', accent: '#7d4d36', font: 'Georgia + Inter', size: '34 / 15', label: 'For people with taste.', description: 'An editorial take on Bevi. Serif headlines, thoughtful captions and a clear hierarchy turn each post into a little story.', structure: 'Editorial lead story', navigation: 'Ruled, text-led tabs', signature: 'Photography and words share the spotlight.', tradeoff: 'More character; longer headlines take more room.', tags: ['Editorial', 'Serif', 'Warm paper'] },
  { id: 'index', name: 'Index', number: '04', tone: 'light', color: '#ebebe8', ink: '#252724', accent: '#565b25', font: 'Inter + mono', size: '40 / 11', label: 'Good taste. On record.', description: 'A precise, compact record of what people are drinking. Aligned scores and clear rows make comparison immediate.', structure: 'Numbered tasting ledger', navigation: 'Compact labels and icons', signature: 'Scores become the visual anchor.', tradeoff: 'Fast to scan; photos feel less immersive.', tags: ['Monochrome', 'Tabular', 'Compact'] },
  { id: 'studio', name: 'Studio', number: '05', tone: 'light', color: '#e6e4e1', ink: '#262525', accent: '#454545', font: 'Inter', size: '25 / 13', label: 'Let the moment speak.', description: 'Large personal photos, quiet metadata and a small drink icon beside the score. Built around the moments behind a ranking.', structure: 'Immersive photo stream', navigation: 'Minimal icon-and-label bar', signature: 'The user’s photo is unmistakably the hero.', tradeoff: 'Strong expression; more scrolling between posts.', tags: ['Photo first', 'Neutral', 'Immersive'] },
  { id: 'afterhours', name: 'Afterhours', number: '06', tone: 'dark', color: '#292d2c', ink: '#f0f2e9', accent: '#d5edac', font: 'DM Sans', size: '40 / 12', label: 'A different kind of glow.', description: 'Graphite surfaces, clear white type and one soft lime accent. A dark direction with comfortable contrast and very little noise.', structure: 'Dark feature and compact rows', navigation: 'Low-profile dark tab bar', signature: 'A strong score paired with a restrained dark palette.', tradeoff: 'Distinct mood; photos need careful contrast.', tags: ['Graphite', 'Soft lime', 'High contrast'] },
  { id: 'pebble', name: 'Pebble', number: '07', tone: 'light', color: '#eee8f4', ink: '#382b43', accent: '#735391', font: 'DM Sans', size: '36 / 13', label: 'A softer social space.', description: 'Pale lilac, generous rounded cards and friendly typography. A little more warmth without adding visual clutter.', structure: 'Comfortable rounded cards', navigation: 'Floating pill-shaped dock', signature: 'Tactile cards and an easy-to-reach ranking button.', tradeoff: 'Approachable; cards use more vertical space.', tags: ['Soft lilac', 'Round', 'Generous'] },
  { id: 'cobalt', name: 'Cobalt', number: '08', tone: 'light', color: '#e4eaf7', ink: '#2345b4', accent: '#2854d4', font: 'Inter', size: '36 / 10', label: 'Discovery, in good order.', description: 'One clear blue accent and a tidy two-column grid. More drinks on screen, with just enough detail to invite a closer look.', structure: 'Two-column discovery grid', navigation: 'Crisp, active blue tabs', signature: 'Browse several Bevs without losing the social context.', tradeoff: 'More variety; captions are secondary.', tags: ['Cobalt', 'Grid', 'Crisp'] },
  { id: 'social', name: 'Social', number: '09', tone: 'light', color: '#f1e6df', ink: '#593b2e', accent: '#995139', font: 'DM Sans', size: '38 / 12', label: 'Good taste travels.', description: 'People lead, drinks follow. A warm timeline connects each friend’s discovery to a photo, a score and a conversation.', structure: 'People-first activity timeline', navigation: 'Simple, familiar tab bar', signature: 'Names and conversations feel more important than metrics.', tradeoff: 'Strong social context; less focus on score comparison.', tags: ['Clay', 'People first', 'Timeline'] },
  { id: 'focus', name: 'Focus', number: '10', tone: 'light', color: '#eae9e3', ink: '#34352e', accent: '#63683f', font: 'DM Sans', size: '44 / 14', label: 'One good thing at a time.', description: 'A deliberate, one-post-at-a-time experience. Oversized type, one photo and a handful of clear actions remove the urge to scan.', structure: 'One-post reading view', navigation: 'Next/previous plus a quiet dock', signature: 'A single drink gets your full attention.', tradeoff: 'The least clutter; slower to catch up on the feed.', tags: ['Large type', 'Single focus', 'Restrained'] },
];

const bevs = [
  { id: 'oat', name: 'Iced oat latte', brand: 'Sunday Coffee', category: 'Coffee', icon: 'coffee', photo: 'coffeePhoto', score: '9.2', note: 'A little oat, a little espresso. Exactly right.', reason: 'Because you like smooth, creamy coffee.', color: '#e8ddce' },
  { id: 'matcha', name: 'Iced matcha', brand: 'Greenhouse', category: 'Tea', icon: 'matcha', photo: 'matchaPhoto', score: '8.8', note: 'Earthy, not too sweet. A new afternoon ritual.', reason: 'A softer side of the teas you enjoy.', color: '#e1e9d4' },
  { id: 'topo', name: 'Topo Chico', brand: 'Topo Chico', category: 'Sparkling water', icon: 'topo', score: '8.4', note: 'The bubbles make the difference.', reason: 'A crisp pick for your sparkling-water streak.', color: '#e1e5d6' },
  { id: 'diet', name: 'Diet Coke', brand: 'Coca-Cola', category: 'Soda', icon: 'diet', score: '8.1', note: 'Always a classic. Extra cold, please.', reason: 'A familiar favorite in your circle.', color: '#e6e4e1' },
  { id: 'poppi', name: 'Strawberry Lemon', brand: 'Poppi', category: 'Soda', icon: 'poppi', score: '7.9', note: 'A bright little afternoon pick-me-up.', reason: 'A fruit-forward soda to explore next.', color: '#f0e0dd' },
  { id: 'orange', name: 'Orange juice', brand: 'Tropicana', category: 'Juice', icon: 'orange', score: '7.6', note: 'The breakfast companion.', reason: 'Something bright for your morning.', color: '#f2e8cc' },
  { id: 'horchata', name: 'Horchata', brand: 'Traditional', category: 'Milk', icon: 'horchata', score: '8.3', note: 'Creamy, cinnamon-y, gone too soon.', reason: 'You tend to like creamy, gently sweet Bevs.', color: '#e9dfd1' },
  { id: 'coldBrew', name: 'Black cold brew', brand: 'STōK', category: 'Coffee', icon: 'coldBrew', score: '8.0', note: 'Smooth coffee, nothing extra.', reason: 'Another way to enjoy your favorite category.', color: '#e6dace' },
];

const seedPosts = [
  { id: 'maya-oat', bev: 'oat', user: 'Maya Chen', initials: 'MC', time: '2h', place: 'Sunday Coffee', score: '9.2', caption: 'The kind of coffee you think about the next morning.', photo: assets.coffeePhoto, likes: 12, comments: 2, avatar: 'sage' },
  { id: 'theo-matcha', bev: 'matcha', user: 'Theo Park', initials: 'TP', time: '4h', place: 'Greenhouse', score: '8.8', caption: 'Found my new afternoon ritual. No notes.', photo: assets.matchaPhoto, likes: 8, comments: 1, avatar: 'clay' },
  { id: 'nina-topo', bev: 'topo', user: 'Nina Blake', initials: 'NB', time: '5h', place: 'Corner Store', score: '8.4', caption: 'Some days, the simple things win.', photo: null, likes: 6, comments: 0, avatar: 'lavender' },
  { id: 'eli-diet', bev: 'diet', user: 'Eli Brooks', initials: 'EB', time: '6h', place: 'At home', score: '8.1', caption: 'An ice-cold classic.', photo: null, likes: 9, comments: 1, avatar: 'sand' },
];

const screens = [
  { id: 'feed', label: 'Feed', icon: 'home' },
  { id: 'lists', label: 'Lists', icon: 'list' },
  { id: 'discover', label: 'Discover', icon: 'search' },
  { id: 'map', label: 'Map', icon: 'pin' },
  { id: 'profile', label: 'Profile', icon: 'user' },
];
const venues = [
  { id: 'sunday', name: 'Sunday Coffee', kind: 'Coffee shop', bev: 'oat', x: 31, y: 39, detail: 'Maya and 3 friends Bev’d here' },
  { id: 'greenhouse', name: 'Greenhouse', kind: 'Tea & coffee', bev: 'matcha', x: 69, y: 54, detail: 'Theo and 2 friends Bev’d here' },
  { id: 'corner', name: 'Corner Store', kind: 'Neighborhood store', bev: 'topo', x: 43, y: 73, detail: 'Nina Bev’d here' },
];

const iconPaths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01" stroke-width="3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="m12 21-8.4-8.5a5.5 5.5 0 0 1 7.8-7.8l.6.7.6-.7a5.5 5.5 0 0 1 7.8 7.8Z"/>',
  comment: '<path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-4.5a9 9 0 1 1 16.6-5Z"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6 6-6-6 6-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  compare: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  cup: '<path d="M5 8h12v8a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5ZM17 9h2a3 3 0 0 1 0 6h-2M8 2v2m6-2v2"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 21h4"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
};

const state = {
  saved: new Set(['poppi', 'horchata']), likes: new Set(), posts: [], comments: {},
  ranking: {}, views: {}, shortlist: [], sheet: null, toastTimer: null,
  route: null, focusReturn: null,
};
function view(id) {
  return state.views[id] ||= { list: 'bevd', category: 'All', query: '', feed: 'following', focus: 0, venue: 'sunday', profile: 'top' };
}
function bev(id) { return bevs.find(item => item.id === id) || bevs[0]; }
function allPosts() { return [...state.posts, ...seedPosts]; }
const initiallyRanked = new Set(['oat', 'matcha', 'topo', 'diet', 'orange', 'coldBrew']);
function rankedCount() { return 48 + Object.keys(state.ranking).filter(id => !initiallyRanked.has(id)).length; }
function rankedBevs() { return bevs.filter(item => initiallyRanked.has(item.id) || state.ranking[item.id]).sort((a, b) => Number(state.ranking[b.id]?.score || b.score) - Number(state.ranking[a.id]?.score || a.score)); }
function postTime(post) { return post.time === 'Just now' ? post.time : `${post.time} ago`; }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
function icon(name, className = '') { return `<svg class="icon ${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] || iconPaths.cup}</svg>`; }
function art(item, className = '') { return `<img class="bev-art ${className}" src="${assets[item.icon]}" alt="${esc(item.name)} icon" draggable="false">`; }
function avatar(post, big = false) { return `<span class="avatar ${post.avatar || 'sage'} ${big ? 'avatar-big' : ''}" aria-hidden="true">${esc(post.initials)}</span>`; }
function score(value, className = '') { return `<span class="score ${className}" aria-label="Score ${esc(value)} out of 10">${esc(value)}</span>`; }
function action(name, content, label, attrs = '', cls = '') { return `<button type="button" class="${cls}" data-action="${name}" aria-label="${esc(label)}" ${attrs}>${content}</button>`; }
function iconButton(name, symbol, label, attrs = '', cls = '') { return action(name, icon(symbol), label, attrs, `icon-button ${cls}`); }
function samplePost(id) { return allPosts().find(item => item.id === id) || seedPosts[0]; }
