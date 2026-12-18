// Fixtures for the standalone preview. Never use these scores for ranking.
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

const gatherExtras = [
  { id: 'margarita', name: 'Margarita', brand: 'House cocktail', category: 'Alcohol', icon: 'margarita', score: '9.0', color: '#e3ead3',
    note: 'Fresh lime, a little salt around the rim.', reason: 'A citrus pick for your shelf.' },
  { id: 'guinness', name: 'Guinness Draught', brand: 'Guinness', category: 'Alcohol', icon: 'guinness', score: '8.6', color: '#e8dcc7',
    note: 'Roasty, with a smooth finish.', reason: 'A dark stout with coffee notes.' },
  { id: 'martini', name: 'Espresso martini', brand: 'House cocktail', category: 'Alcohol', icon: 'martini', score: '7.3', color: '#ebd1c5',
    note: 'Espresso up front, a little sweetness at the end.', reason: 'Another coffee flavor to explore.' },
  { id: 'sprite', name: 'Sprite', brand: 'Coca-Cola', category: 'Soda', icon: 'sprite', score: '7.8', color: '#d7e8cf',
    note: 'All lemon, lime and fizz.', reason: 'A citrus soda for your sparkling shelf.' },
];
const gatherCatalog = [...bevs, ...gatherExtras];

const seedPosts = [
  { id: 'maya-oat', bev: 'oat', user: 'Maya Chen', initials: 'MC', time: '2h', place: 'Sunday Coffee', score: '9.2', caption: 'The kind of coffee you think about the next morning.', photo: assets.coffeePhoto, likes: 12, comments: 2, avatar: 'sage' },
  { id: 'theo-matcha', bev: 'matcha', user: 'Theo Park', initials: 'TP', time: '4h', place: 'Greenhouse', score: '8.8', caption: 'Found my new afternoon ritual. No notes.', photo: assets.matchaPhoto, likes: 8, comments: 1, avatar: 'clay' },
  { id: 'nina-topo', bev: 'topo', user: 'Nina Blake', initials: 'NB', time: '5h', place: 'Corner Store', score: '8.4', caption: 'Some days, the simple things win.', photo: null, likes: 6, comments: 0, avatar: 'lavender' },
  { id: 'eli-diet', bev: 'diet', user: 'Eli Brooks', initials: 'EB', time: '6h', place: 'At home', score: '8.1', caption: 'An ice-cold classic.', photo: null, likes: 9, comments: 1, avatar: 'sand' },
];

const screens = [
  { id: 'feed', label: 'Feed', icon: 'home' },
  { id: 'lists', label: 'Shelves', icon: 'list' },
  { id: 'discover', label: 'Discover', icon: 'search' },
  { id: 'map', label: 'Map', icon: 'pin' },
  { id: 'profile', label: 'You', icon: 'user' },
];
const fusionNotes = [
  { id: 'maya-orange', bev: 'orange', user: 'Maya Chen', initials: 'MC', avatar: 'sage', time: '1d', place: 'Corner Store', score: '7.6', caption: 'I came for coffee. The oranges won.', photo: assets.orangePhoto, likes: 11, comments: 1 },
  { id: 'eli-cold', bev: 'coldBrew', user: 'Eli Brooks', initials: 'EB', avatar: 'sand', time: '2d', place: 'Sunday Coffee', score: '8.0', caption: 'Over ice, no milk. All I need.', likes: 4, comments: 0 },
  { id: 'theo-horchata', bev: 'horchata', user: 'Theo Park', initials: 'TP', avatar: 'clay', time: '3d', place: 'Greenhouse', score: '8.3', caption: 'The cinnamon at the bottom is the best bit.', likes: 8, comments: 2 },
  { id: 'nina-poppi', bev: 'poppi', user: 'Nina Blake', initials: 'NB', avatar: 'lavender', time: '4d', place: 'Corner Store', score: '7.9', caption: 'Tart enough for a second sip.', likes: 9, comments: 1 },
];
const fusionPosts = [...seedPosts, ...fusionNotes];
function friendPost(id) {
  return fusionPosts.find(post => post.bev === id);
}
function twoDigits(value) { return String(value).padStart(2, '0'); }
const state = {
  saved: new Set(['poppi', 'horchata']), likes: new Set(), posts: [], comments: {},
  ranking: {}, views: {}, sheet: null, toastTimer: null,
  route: null, focusReturn: null,
};
function view(id) {
  return state.views[id] ||= { list: 'bevd', category: 'All', query: '', profile: 'top' };
}
function bev(id) { return gatherCatalog.find(item => item.id === id) || bevs[0]; }
function savedBevs() { return gatherCatalog.filter(item => state.saved.has(item.id)); }
function allPosts() { return [...state.posts, ...seedPosts]; }
const initiallyRanked = new Set(['oat', 'matcha', 'topo', 'diet', 'orange', 'coldBrew']);
function postTime(post) { return post.time === 'Just now' ? post.time : `${post.time} ago`; }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
function samplePost(id) { return allPosts().find(item => item.id === id) || fusionNotes.find(item => item.id === id) || seedPosts[0]; }
