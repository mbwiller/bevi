// 42 · Flash. The viewfinder uses embedded photos or an explicitly selected
// local file. There is no getUserMedia, upload, message or background access.
const flashSamples = ['diet','matcha','topo','oat','orange'];
const flashLooks = [
  ['Natural','none'], ['Sun','sepia(.32) saturate(1.25) contrast(1.08)'], ['Noir','grayscale(1) contrast(1.16)'],
];
const flashLocations = [[.07,.20],[.42,.15],[.08,.43]];
function flashSticker(type) {
  const star = Array.from({length:28},(_,i) => {
    const angle = i*Math.PI/14, size = i%2 ? 68 : 86;
    return [90+Math.sin(angle)*size, 90-Math.cos(angle)*size].join(',');
  }).join(' ');
  const drawings = [
    `<polygon points="${star}" fill="#ffed4d" stroke-linejoin="round" stroke-width="7" stroke="#fff"/>
      <text x="90" y="103" text-anchor="middle" font-family="Arial, sans-serif" letter-spacing="-2.5" font-weight="900" font-style="italic" font-size="43" fill="#172111">YUM!</text>
      <path d="M42 114q44 11 93-3M81 48v13m-18-6 7 9m29-14-5 12" fill="none" stroke="#172111" stroke-width="5" stroke-linecap="round"/>`,
    `<path d="M90 161C-45 77 32-16 90 44 148-16 225 77 90 161Z" fill="#fa5780" stroke="white" stroke-width="8" stroke-linejoin="round"/>
      <path fill="none" stroke-width="6" stroke-linecap="round" stroke="#6c142b" d="M72 65v15m35-15v15m-40 13q23 32 46 0"/>
      <path d="m37 60q4-13 17-14" stroke="#ffccdc" stroke-width="7" stroke-linecap="round" fill="none"/>`,
    `<g fill="#fff" stroke="#10141c" stroke-width="8" paint-order="stroke" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-style="italic" font-size="56">
      <text x="90" y="83">First</text><text x="90" y="134">sip.</text></g>`,
    '',
  ];
  return drawings[type] ? `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 180 180">${drawings[type]}</svg>` : '';
}
function flashFrame(v) {
  const id = v.localPhoto ? null : flashSamples[v.sample || 0];
  const src = id ? assets[appPhotos[id]] : v.localPhoto;
  const [look,filter] = flashLooks[v.look || 0];
  const [x,y] = v.placement || flashLocations[v.spot || 0];
  return { id, src, look, filter, x, y, align: id === 'diet' ? .78 : .5, sticker: flashSticker(v.sticker || 0) };
}
function flashHome(d) {
  const v = view(d.id), frame = flashFrame(v), review = v.shot;
  const {id, src, look, filter, x, y, align, sticker} = frame, post = id && appFriend(id);
  const next = flashSamples[((v.sample || 0) + 1) % flashSamples.length];
  const status = v.photoError || (v.processing ? 'Preparing photo…' : '');
  return `<section class="flash ${review ? 'flash-review' : ''}">
    <img class="flash-view" src="${review || src}" alt="${review ? 'Your framed shot' : id ? appLabel(id) + ' sample' : 'Chosen photo'}"
      style="object-position:${align*100}% center;filter:${review ? 'none' : filter}">
    <header>
      ${appMenu()}
      <strong>${review ? 'Preview' : id ? 'Sample photo' : 'Your photo'}</strong>
      ${appProfile()}
    </header>
    ${!review && sticker ? action('flash-move',sticker,'Drag the sticker or tap to change its position',`style="left:${x*100}%;top:${y*100}%"`,'flash-sticker') : ''}
    ${!review ? `<div class="flash-tools">
        ${action('flash-sticker', `${icon('sticker')}<span>Sticker</span>`,'Change or remove sticker')}
        ${action('flash-filter', `${icon('filter')}<span>${look}</span>`,'Change filter, ' + look)}
      </div>` : ''}
    <div class="flash-tray">
      <p role="status" class="flash-status" ${status ? '' : 'hidden'}>${esc(status)}</p>
      ${post ? `<div class="flash-subject">
        ${action('detail', `<span><small>${post.user.split(' ')[0]}’s pick</small><strong>${appLabel(id)}</strong></span>${drinkMark(post)}`,
          'View ' + appLabel(id), `data-bev="${id}"`)}
        ${postActions(post,true)}
      </div>` : '<p class="flash-local">Pick the drink when you rank this photo.</p>'}
      ${review ? `<div class="flash-finish">
          ${action('flash-retake',`${icon('rewind')} Retake`,'Retake the photo')}
          ${action('flash-rank',`${id ? 'Rank this Bev' : 'Choose a Bev'} ${icon('arrow')}`,'Use your photo to rank a Bev','','primary-button')}
        </div>` :
        `<div class="flash-controls">
          <label class="flash-upload">${icon('picture')}<span>Photos</span>
            <input type="file" data-input="flash-photo" aria-label="Choose a local photo" accept="image/jpeg,image/png,image/webp,image/avif">
          </label>
          ${action('flash-shutter','<span></span>','Capture this frame',v.processing ? 'disabled' : '','flash-shutter')}
          ${action('flash-next',`<img alt="" src="${assets[appPhotos[next]]}"><span>Next</span>`,'Show next sample, ' + appLabel(next))}
        </div>`}
    </div>
  </section>`;
}
function installFlashDrag() {
  root.addEventListener('pointerdown', event => {
    const sticker = event.target.closest('.live-device .flash-sticker');
    if (!sticker || !event.isPrimary || event.button !== 0) return;
    const frame = sticker.closest('.flash'), tools = frame.querySelector('.flash-tools');
    const width = frame.clientWidth, height = frame.clientHeight, size = sticker.offsetWidth;
    const start = flashFrame(view('flash'));
    let moved = false;
    sticker.setPointerCapture(event.pointerId);
    sticker.onpointermove = e => {
      if (e.pointerId !== event.pointerId) return;
      const dx = e.clientX-event.clientX, dy = e.clientY-event.clientY;
      if (!moved && Math.hypot(dx,dy) < 6) return;
      moved = true;
      const bottom = frame.querySelector('.flash-tray').offsetTop;
      const top = frame.querySelector('header').offsetHeight;
      const y = Math.max(top, Math.min(bottom-size-6, start.y*height+dy));
      const right = y < tools.offsetTop+tools.offsetHeight+5 ? tools.offsetLeft : width;
      const x = Math.max(8, Math.min(right-size-8, start.x*width+dx));
      sticker.style.left = x/width*100+'%';
      sticker.style.top = y/height*100+'%';
    };
    sticker.onpointerup = e => {
      if (!moved || e.pointerId !== event.pointerId) return;
      view('flash').placement = [parseFloat(sticker.style.left)/100, parseFloat(sticker.style.top)/100];
      // Replace the drag target so the release isn't also a tap to move.
      render({focus:{direction:'flash',selector:'.flash-sticker'}});
    };
    sticker.onlostpointercapture = e => {
      if (e.pointerId !== event.pointerId) return;
      sticker.onpointerup = sticker.onpointermove = sticker.onlostpointercapture = null;
      if (!moved || !sticker.isConnected) return;
      sticker.style.left = start.x*100+'%';
      sticker.style.top = start.y*100+'%';
    };
  });
}
async function flashImport(input) {
  const file = input.files?.[0];
  if (!file) return;
  const v = view('flash');
  const current = () => input.isConnected && input.files?.[0] === file && v === state.views.flash;
  try {
    if (!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type) || file.size > 10*1024*1024)
      throw Error('Pick a JPG, PNG, WebP or AVIF image under 10 MB.');
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(Error('Could not read your photo.'));
      reader.readAsDataURL(file);
    });
    const picture = new Image();
    picture.src = data;
    await picture.decode();
    if (!current()) return;
    v.localPhoto = data;
    v.photoError = '';
    v.sticker = 3;
    v.look = v.spot = 0;
    v.placement = null;
    v.shot = null;
  } catch (error) {
    if (!current()) return;
    v.photoError = error.name === 'Error' ? error.message : 'Could not open that photo. Try another.';
  }
  render({focus:{direction:'flash',selector:v.photoError ? '[data-input=flash-photo]' : '.flash-shutter'}});
}
// Some mobile browsers can preview CSS filters but can't draw them to canvas.
// Apply the same grayscale or sepia, saturation and contrast before the sticker.
function flashFilterPixels(context, look) {
  const {width,height} = context.canvas;
  const pixels = context.getImageData(0,0,width,height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i+1], b = data[i+2];
    if (look === 'Noir') {
      const gray = .2126*r + .7152*g + .0722*b;
      data[i] = data[i+1] = data[i+2] = (gray-127.5)*1.16+127.5;
    } else {
      const red = .68*r + .32*(.393*r+.769*g+.189*b);
      const green = .68*g + .32*(.349*r+.686*g+.168*b);
      const blue = .68*b + .32*(.272*r+.534*g+.131*b);
      const gray = .213*red + .715*green + .072*blue;
      data[i] = (1.25*red-.25*gray-127.5)*1.08+127.5;
      data[i+1] = (1.25*green-.25*gray-127.5)*1.08+127.5;
      data[i+2] = (1.25*blue-.25*gray-127.5)*1.08+127.5;
    }
  }
  context.putImageData(pixels,0,0);
}
async function flashCapture(button, v) {
  const photo = button.closest('.flash').querySelector('.flash-view');
  if (v.processing || !photo) return;
  v.processing = true;
  button.disabled = true;
  const {look, filter, align, x, y, sticker} = flashFrame(v);
  const width = 800, height = Math.round(width * photo.clientHeight / photo.clientWidth);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  try {
    await photo.decode();
    if (!button.isConnected) return;
    const scale = Math.max(width/photo.naturalWidth, height/photo.naturalHeight);
    const w = photo.naturalWidth*scale, h = photo.naturalHeight*scale;
    const nativeFilters = 'filter' in context;
    if (nativeFilters) context.filter = filter;
    context.drawImage(photo, (width-w)*align, (height-h)/2, w, h);
    if (nativeFilters) context.filter = 'none';
    else if (filter !== 'none') flashFilterPixels(context, look);
    if (sticker) {
      const image = new Image();
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sticker);
      await image.decode();
      const size = .32*width;
      context.translate(x*width+size/2, y*height+size/2);
      context.rotate(-12*Math.PI/180);
      context.drawImage(image,-size/2,-size/2,size,size);
    }
    if (button.isConnected) v.shot = canvas.toDataURL('image/jpeg',.91);
  } catch {
    if (button.isConnected) v.photoError = 'Could not frame this shot. Try another picture.';
  } finally {
    v.processing = false;
    if (state.views.flash === v && state.route.screen === 'feed' && state.route.ids.includes('flash')) {
      if (button.isConnected) render({focus:{direction:'flash',selector: v.shot ? '[data-action=flash-rank]' : '.flash-shutter'}});
      else if (root.querySelector('.live-device .flash-shutter:disabled')) render();
    }
  }
}
function flashAction(name, button, v) {
  v.photoError = '';
  if (name === 'flash-shutter') return void flashCapture(button,v);
  if (name === 'flash-rank') {
    const {id} = flashFrame(v);
    return openSheet('flash','rank',{step:id ? 'gut' : 'select', bev:id || 'oat', caption:'', photo:v.shot});
  }
  if (name === 'flash-next') {
    v.sample = ((v.sample || 0) + 1) % flashSamples.length;
    v.localPhoto = null;
  } else if (name === 'flash-retake') v.shot = null;
  else if (name === 'flash-filter') v.look = ((v.look || 0) + 1) % flashLooks.length;
  else if (name === 'flash-move') {
    v.placement = null;
    v.spot = ((v.spot || 0) + 1) % flashLocations.length;
  }
  else if (name === 'flash-sticker') v.sticker = ((v.sticker || 0) + 1) % 4;
  render({focus:name === 'flash-retake' ? {direction:'flash',selector:'.flash-shutter'} : null});
}
