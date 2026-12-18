// App fusions own their interactions. Existing Bevi actions, including saves,
// ranking, profile posts, menus, comments and likes, still use the gallery state.
const mixHomes = {}, mixActions = {}, mixSheets = {};
function mixNavigation(d) {
  if (d.id === 'gather') return [
    ['feed','Feed','home'], ['lists','Shelves','shelves'], ['rank','Rank','plus'], ['map','Map','pin'], ['profile','You','user'],
  ];
  const map = ['roam','radar','passport','halfway'].includes(d.id);
  const photo = ['booth','parcel','lens'].includes(d.id);
  return [['feed',...d.home], [map ? 'map':'discover',map ? 'Walk':'Find',map ? 'walk':'search'],
    ['rank',photo ? 'Post':'Rank','plus'], ['lists','Lists','bookmark'], ['profile','You','user']];
}
function mixHead(center = '', right = '') {
  return `<header class="mix-head">${appBrand()}<div>${center}</div>${right}${appMenu()}</header>`;
}
function mixButton(name, text, label, attrs = '', cls = '') {
  return action('mix-'+name,text,label,attrs,cls);
}
function mixIcon(name, symbol, label, attrs = '') {
  return iconButton('mix-'+name,symbol,label,attrs);
}
function mixChoice(value, selected) {
  return `data-choice="${value}" aria-pressed="${value === selected}"`;
}
function mixProducts(ids, active, name = 'drink', cls = '') {
  return `<div class="mix-products ${cls}" role="group" aria-label="Choose a drink">
    ${ids.map(id => mixButton(name,everydayProduct(bev(id)),appLabel(id),mixChoice(id,active))).join('')}
  </div>`;
}
function mixPhoto(id, cls = '') {
  return `<img class="mix-image ${cls}" alt="${appLabel(id)}" src="${assets[appPhotos[id]]}" data-bev="${id}" draggable="false">`;
}
function mixDetail(id, content, cls = '') {
  return action('detail',content,'View '+appLabel(id),`data-bev="${id}"`,cls);
}
function mixByline(id, secondary = '') {
  const post = appFriend(id);
  return action('person',`${portrait(post)}<span>${post.user}<small>${secondary || post.place}</small></span>`,
    'View '+post.user,`data-post="${post.id}"`,'mix-byline');
}
function mixFooter(id, title = '') {
  return `<div class="mix-social">${appFooter(appFriend(id),title)}</div>`;
}
function mixFriends(name, initials, people = seedPosts) {
  return `<div class="mix-friends" role="group" aria-label="Choose a friend">
    ${people.map(person => mixButton(name,`${portrait(person)}<span>${person.user.split(' ')[0]}</span>`,
      'Choose '+person.user,mixChoice(person.initials,initials))).join('')}
  </div>`;
}
function mixRender(id, selector, animate) {
  render({focus:selector ? {direction:id,selector} : null});
  if (animate) appMotion(`.live-device[data-direction="${id}"] ${animate}`,
    [{opacity:.55,transform:'scale(.96)'},{opacity:1,transform:'none'}]);
}
function mixSteps(count, active) {
  return `<div class="mix-steps" role="img" aria-label="${active} of ${count} complete">${Array.from({length:count},(_,i)=>
    `<i class="${i<active?'filled':''}"></i>`).join('')}</div>`;
}
function mixRankPhoto(id, drink, photo, caption = '') {
  openSheet(id,'rank',{step:'gut',bev:drink,photo,caption});
}
// These prompts can be answered by a swipe, a keyboard or the labeled buttons.
// Track only one pointer, leaving vertical scrolling to the surrounding page.
function installMixSwipes() {
  function choose(el, side) {
    const device = el.closest('.live-device');
    const button = device?.querySelector(`[data-action="mix-${el.dataset.swipe}"][data-side="${side}"]`);
    if (button && !button.disabled && !el.closest('[inert]')) button.click();
  }
  root.addEventListener('keydown', event => {
    const el = event.target;
    if (!el.matches('[data-swipe]') || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) choose(el,event.key==='ArrowRight'?'right':'left');
  });
  root.addEventListener('pointerdown', e => {
    const panel = e.target.closest('.live-device [data-swipe]');
    if (!panel || !e.isPrimary || e.button !== 0) return;
    const target = e.target.closest('button') || panel;
    target.setPointerCapture(e.pointerId);
    let dx = 0, moved = false;
    target.onpointermove = move => {
      if (move.pointerId !== e.pointerId) return;
      dx = move.clientX-e.clientX;
      if (!moved && Math.abs(dx)<7) return;
      moved = true;
      const distance = Math.min(90,Math.max(-90,dx));
      panel.style.setProperty('--move',distance+'px');
      panel.style.setProperty('--tilt',(distance/18)+'deg');
      panel.dataset.swiping = dx<0?'left':'right';
    };
    function end(ev) {
      if (ev.pointerId !== e.pointerId) return;
      target.onpointermove = target.onpointerup = target.onlostpointercapture = null;
      panel.style.removeProperty('--move');
      panel.style.removeProperty('--tilt');
      delete panel.dataset.swiping;
      if (!moved || !panel.isConnected || ev.type !== 'pointerup') return;
      // A short drag over a tappable photo must not also count as a pick.
      const cancel = click => { if (click.detail) click.stopPropagation(); };
      target.addEventListener('click',cancel,{once:true});
      setTimeout(()=>target.removeEventListener('click',cancel),400);
      if (Math.abs(dx)>Math.max(48,panel.clientWidth*.18,Math.abs(ev.clientY-e.clientY))) {
        choose(panel,dx>0?'right':'left');
      }
    }
    target.onpointerup = target.onlostpointercapture = end;
  });
}
function installMixGestures() {
  installMixSwipes();
  installPhotoGestures();
  installClimbKeys();
}
