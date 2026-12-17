// 48 · Ticker. The chart and Pulse read the same sample series, but each
// view has its own cursor. A friend's posted score stays fixed.
function tickerHome(v) {
  const data = pulseData(v), {id,period,points,offsets,cursor} = data, post = appFriend(id);
  const {positions,line,path} = pulseLine(points), [x,y] = positions[cursor];
  const {date,value,delta} = pulseReading(data);
  return `<section class="mix-page ticker">
    ${mixHead(`${icon('wave')} Score stories`)}
    <div class="ticker-rail" role="group" aria-label="Choose a photo story">
      ${seedPosts.map(p=>mixButton('friend',`${portrait(p)}<span>${p.user.split(' ')[0]}</span>`,
        'Open '+p.user+'’s story',mixChoice(p.bev,id))).join('')}
    </div>
    <section class="ticker-image" aria-label="Community scores for ${appLabel(id)}">
      ${mixPhoto(id)}
      <div class="ticker-top">${mixDetail(id,`<small>${post.place} · ${post.time}</small><h1>${appLabel(id)}</h1>`)}
        <div>${['1W','1M'].map(t=>mixButton('period',t,'Past '+(t==='1W'?'week':'month'),mixChoice(t,period))).join('')}</div></div>
      <div class="ticker-plot">
        <div class="ticker-line">
          <div><small>COMMUNITY</small><b>${value}</b><em>${delta}</em></div>
          <time>${date}</time>
        </div>
        <div class="ticker-chart">
          <svg viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="ticker-fade" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".43"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
            </linearGradient></defs>
            <polygon points="5,180 ${line} 355,180" fill="url(#ticker-fade)"/>${path}
            <g class="ticker-dot" transform="translate(${x} 0)">
              <path d="M0 0V179" stroke="white" opacity=".7" stroke-dasharray="3 5"/>
              <circle cy="${y}" r="7" fill="currentColor" stroke="#05251d" stroke-width="2"/>
            </g>
          </svg>
          <input type="range" min="0" max="${points.length-1}" value="${cursor}" data-input="ticker-cursor"
            aria-label="Community score by date" aria-valuetext="${date}, ${value} out of ten">
        </div>
        <div class="ticker-dates"><span>${pulseDate(offsets[0],period)}</span>Drag to explore<span>${pulseDate(0,period)}</span></div>
      </div>
    </section>
    <p class="ticker-caption">“${post.caption}”</p>
    ${mixFooter(id,post.user.split(' ')[0]+' rated it')}
  </section>`;
}
function tickerAction(name,button,v) {
  if (name==='friend') v.trend = button.dataset.choice;
  if (name==='period') v.period = button.dataset.choice;
  v.cursor = null;
  mixRender('ticker',null,'.ticker-chart');
}
function tickerScrub(input) {
  const v = view('ticker'), panel = input.closest('.ticker-plot');
  v.cursor = input.valueAsNumber;
  const data = pulseData(v), {date,delta,value} = pulseReading(data);
  const [x,y] = pulseLine(data.points).positions[v.cursor];
  const marker = panel.querySelector('.ticker-dot');
  marker.setAttribute('transform',`translate(${x} 0)`);
  marker.querySelector('circle').setAttribute('cy',y);
  panel.querySelector('b').textContent = value;
  panel.querySelector('em').textContent = delta;
  panel.querySelector('time').textContent = date;
  input.setAttribute('aria-valuetext',date+', '+value+' out of ten');
}

// 49 · Parcel. Never sends a message or saves a note outside the demo.
function parcelArt(id,sticker) {
  return `<div class="parcel-art">
    <div class="parcel-paper">${mixPhoto(id)}
      <strong>${appLabel(id)}</strong><small>bevi</small></div>
    <div class="parcel-seal">${flashSticker(sticker)}</div>
  </div>`;
}
function parcelHome(v) {
  const id = v.photoPick || 'orange', to = v.to || 'MC', sticker = v.seal || 0, count = v.outbox?.length || 0;
  return `<section class="mix-page parcel">
    ${mixHead(mixButton('sent',icon('mail')+' Sent · '+count,'Open demo outbox'))}
    <div class="mix-title"><h1>Send a little sip</h1><p>To ${roundsContact(to).user} · Demo only</p></div>
    ${mixFriends('to',to)}
    <div class="parcel-stage">
      <div class="parcel-envelope"></div>
      ${parcelArt(id,sticker)}
      ${mixButton('seal','', 'Change the sticker','','parcel-change')}
      <div class="parcel-flap"><div></div></div>
    </div>
    <div class="parcel-roll">
      ${flashSamples.map(drink=>mixButton('photo',mixPhoto(drink),'Use '+appLabel(drink)+' photo',mixChoice(drink,id))).join('')}
    </div>
    <div class="parcel-note"><input type="text" data-input="parcel-note" aria-label="Add a note" maxlength="80"
      value="${esc(v.blurb || '')}" placeholder="Add a note…" autocomplete="off">
      ${mixButton('seal',icon('sticker'),'Change sticker','','icon-button')}
    </div>
    ${mixButton('write',icon('send')+' Send to '+roundsContact(to).user.split(' ')[0]+' · Demo','Save photo note to the demo outbox','','mix-go')}
    ${mixFooter(id)}
  </section>`;
}
function parcelSheet(v,s) {
  const cards = v.outbox || [], card = cards[s.index];
  if (card) return {title:'Photo note',cls:'parcel-detail',body:`<h2 id="sheet-title-parcel">For ${roundsContact(card.to).user.split(' ')[0]}</h2>
    <p>Demo only. No message was sent.</p>
    ${parcelArt(card.id,card.sticker)}
    <blockquote>${esc(card.note || 'Thought you’d like this one.')}</blockquote>
    ${mixButton('sent','All sent notes','Back to demo outbox','','mix-go')}`};
  return {title:'Sent',body:`<h2 id="sheet-title-parcel">Sent · ${cards.length}</h2>
    <p>Notes stay in this demo. No one is contacted.</p>
    ${cards.map((entry,i)=>mixButton('view',`<span>${mixPhoto(entry.id)}</span>
      <div><strong>${roundsContact(entry.to).user} · ${appLabel(entry.id)}</strong><small>${esc(entry.note || 'Thought you’d like this one.')}</small></div>
      ${icon('arrow')}`,'Open note for '+roundsContact(entry.to).user,`data-page="${i}"`,'parcel-out')).join('')}
    ${mixButton('close',cards.length?'Write another':'Make a photo note','Return to composer','','mix-go')}`};
}
function parcelAction(name,button,v) {
  if (name==='to') v.to = button.dataset.choice;
  if (name==='photo') v.photoPick = button.dataset.choice;
  if (name==='seal') v.seal = ((v.seal||0)+1)%3;
  if (name==='sent') return openSheet('parcel','app-mix');
  if (name==='view') return openSheet('parcel','app-mix',{index:Number(button.dataset.page)});
  if (name==='close') return closeSheet();
  if (name==='write') {
    const cards = v.outbox ||= [];
    cards.unshift({to:v.to || 'MC',id:v.photoPick || 'orange',sticker:v.seal || 0,note:(v.blurb||'').trim()});
    v.blurb = '';
    return openSheet('parcel','app-mix',{index:0});
  }
  mixRender('parcel',null,name==='seal'?'.parcel-seal':'.parcel-paper');
}

// 54 · Booth. Each drink has its own three frames. The preview and output
// share the same focal points and zoom, including on user-selected photos.
const boothPapers = [['Ivory','#fff8e9'],['Rose','#ffc7cc'],['Blue','#acd9ff']];
const boothSamples = {
  matcha:['teaPhoto','matchaPhoto','teaPhoto'], oat:['coffeePhoto','pairPhoto','coffeePhoto'],
  diet:['sodaPhoto','sodaPhoto','sodaPhoto'], topo:['bottlePhoto','topoPhoto','bottlePhoto'],
  orange:['orangePhoto','orangePhoto','orangePhoto'],
};
function boothFrames(v) {
  const id = v.booth || 'matcha', custom = v.frames?.[id] || [];
  return boothSamples[id].map((sample,i)=>{
    const {photo,crop} = custom[i] || {};
    const zoom = crop ?? [0,1,2][i];
    const align = {sodaPhoto:.65,pairPhoto:.33};
    const heights = {teaPhoto:[.25,.51,.7],coffeePhoto:[.16,.48,.72],bottlePhoto:[.27,.52,.59]};
    return {
      src:photo || assets[sample], local:!!photo, zoom, scale:[1,1.47,2.1][zoom],
      x:photo ? .5 : (align[sample] || .5),
      y:photo ? .5 : (heights[sample]?.[zoom] ?? [.4,.48,.63][zoom]),
    };
  });
}
function mixUpload(kind,label,caption) {
  return `<label class="mix-file">${icon('picture')}<span>${caption}</span>
    <input type="file" data-input="${kind}-file" aria-label="${label}" accept="image/jpeg,image/png,image/webp,image/avif">
  </label>`;
}
function boothHome(v) {
  const id = v.booth || 'matcha', frame = v.frame || 0, paper = v.paper || 0;
  const frames = boothFrames(v), names = ['Wide','Closer','Detail'];
  return `<section class="mix-page booth">
    ${mixHead(`<span>BEV BOOTH / 03</span>`)}
    <div class="booth-heading">
      ${mixIcon('prev','back','Previous drink')}<h1>${appLabel(id)}</h1>${mixIcon('next','arrow','Next drink')}
    </div>
    <div class="booth-space">
      <div class="booth-print" style="--paper:${boothPapers[paper][1]}">
        ${frames.map(({src,x,y,scale},i)=>mixButton('frame',`<img draggable="false" src="${src}" alt="" style="object-position:${x*100}% ${y*100}%;transform-origin:${x*100}% ${y*100}%;transform:scale(${scale})">
          <i>${i+1}</i>`,'Edit frame '+(i+1),mixChoice(i,frame),'booth-frame')).join('')}
        <strong>bevi <small>PHOTO CLUB</small></strong>
      </div>
      <div class="booth-tools">
        <div><small>FRAME</small><strong>0${frame+1}</strong></div>
        ${mixButton('crop',icon('filter')+names[frames[frame].zoom],'Change crop on frame '+(frame+1))}
        ${mixUpload('booth','Use your own photo for frame '+(frame+1),'Photo')}
        ${mixButton('paper',`<i style="background:${boothPapers[paper][1]}"></i>Paper`,'Change paper color, '+boothPapers[paper][0])}
        ${mixButton('reset',icon('rewind')+'Reset','Reset current frame')}
      </div>
    </div>
    <p role="status" class="booth-message">${esc(v.fileError || 'Choose a frame to edit · Photos stay here')}</p>
    ${mixButton('print',icon('picture')+' Print &amp; rank','Use this strip on a ranking','','mix-go')}
    ${mixFooter(id)}
  </section>`;
}
function boothCustom(v) {
  const book = v.frames ||= {}, pages = book[v.booth || 'matcha'] ||= [];
  return pages[v.frame || 0] ||= {};
}
async function boothPrint(v,button) {
  const strip = button.closest('.booth').querySelector('.booth-print');
  const images = [...strip.querySelectorAll('img')], frames = boothFrames(v);
  button.disabled = true;
  try {
    await Promise.all(images.map(image=>image.decode()));
    if (!button.isConnected || v!==state.views.booth) return;
    const canvas = document.createElement('canvas'), width = 540, gap = 18;
    const height = Math.round(width*images[0].clientHeight/images[0].clientWidth);
    canvas.width = width+2*gap;
    canvas.height = 3*(height+gap)+78;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = boothPapers[v.paper || 0][1];
    ctx.fillRect(0,0,canvas.width,canvas.height);
    images.forEach((image,i)=>{
      const {x,y,scale} = frames[i];
      const factor = Math.max(width/image.naturalWidth,height/image.naturalHeight)*scale;
      const w = width/factor, h = height/factor;
      ctx.drawImage(image,(image.naturalWidth-w)*x,(image.naturalHeight-h)*y,w,h, gap,i*(height+gap)+gap,width,height);
    });
    ctx.fillStyle = '#281d19';
    ctx.font = '700 45px "DM Sans", sans-serif';
    ctx.fillText('bevi',gap,canvas.height-23);
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('PHOTO CLUB',canvas.width-gap,canvas.height-26);
    const photo = canvas.toDataURL('image/jpeg',.92);
    if (!photo.startsWith('data:image/jpeg')) throw Error('Print failed');
    mixRankPhoto('booth',v.booth || 'matcha',photo);
    state.sheet.stripPhoto = photo;
  } catch {
    if (!button.isConnected) return;
    v.fileError = 'Could not print the strip. Try a different photo.';
    mixRender('booth','[data-action=mix-print]');
  }
}
function boothAction(name,button,v) {
  v.fileError = '';
  if (name==='frame') v.frame = Number(button.dataset.choice);
  if (name==='crop') boothCustom(v).crop = (boothFrames(v)[v.frame || 0].zoom+1)%3;
  if (name==='paper') v.paper = ((v.paper||0)+1)%boothPapers.length;
  if (name==='reset') {
    const current = boothCustom(v);
    delete current.photo;
    delete current.crop;
  }
  if (name==='next' || name==='prev') {
    const keys = Object.keys(boothSamples), index = keys.indexOf(v.booth || 'matcha');
    v.booth = keys[(index+keys.length+(name==='next'?1:-1))%keys.length];
    v.frame = 0;
  }
  if (name==='print') return void boothPrint(v,button);
  mixRender('booth',null,name==='frame'?null:'.booth-print');
}

// Local imports use the same formats and size limit as Flash. The file is only
// applied if its original input is still mounted and the selection hasn't changed.
async function mixImport(input) {
  const file = input.files?.[0];
  if (!file) return;
  const kind = input.dataset.input==='booth-file'?'booth':'lens', v = view(kind);
  const current = ()=>input.isConnected && input.files?.[0]===file && state.views[kind]===v;
  try {
    if (!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type) || file.size>10*1024*1024) {
      throw Error('Choose a JPG, PNG, WebP or AVIF up to 10 MB.');
    }
    const data = await new Promise((resolve,reject)=>{
      const reader = new FileReader();
      reader.onload = ()=>resolve(reader.result);
      reader.onerror = ()=>reject(Error('Could not read the photo.'));
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = data;
    await image.decode();
    if (!current()) return;
    v.fileError = '';
    if (kind==='booth') Object.assign(boothCustom(v),{photo:data,crop:0});
    else { v.picture = data; v.reticle = [.5,.5]; v.sampled = null; }
  } catch (error) {
    if (!current()) return;
    v.fileError = error.name==='Error'?error.message:'Could not open that photo. Try another.';
  }
  mixRender(kind,v.fileError?'.mix-file input':kind==='booth'?'.booth-frame[aria-pressed=true]':'.lens-camera');
}

// 57 · Lens. Match an actual 5 × 5 patch of the displayed image. The palette
// is a set of illustrative label and drink colors, not an image classifier.
const lensPalette = [
  ['diet',[178,31,49],'Cola red'],['diet',[186,198,213],'Silver can'],
  ['matcha',[115,164,34],'Tea green'],['orange',[244,138,20],'Tangerine'],
  ['oat',[189,144,98],'Oat caramel'],['poppi',[243,105,180],'Berry pink'],
  ['horchata',[245,229,198],'Rice cream'],['topo',[51,165,164],'Mineral blue'],
  ['coldBrew',[56,34,30],'Dark roast'],
];
function lensClosest(rgb) {
  let best, distance = Infinity;
  for (const [id,color,label] of lensPalette) {
    const d = color.reduce((sum,x,i)=>sum+(x-rgb[i])**2,0);
    if (d<distance) { best = {id,label}; distance = d; }
  }
  return {...best,hex:'#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()};
}
function lensHome(v) {
  const history = v.swatches || [], [x,y] = v.reticle || [.22,.38];
  const hex = v.sampled?.hex || '#75B917';
  return `<section class="mix-page lens" style="--sample:${hex}">
    ${mixHead(mixButton('history',icon('history')+' Swatches · '+history.length,'Review color matches'))}
    <div class="mix-title"><h1>Color finder</h1><p>Move the target to sample a color.</p></div>
    <button class="lens-camera" type="button" aria-label="Sample a color. Tap the photo or use arrow keys to move and Enter to match.">
      <img draggable="false" alt="${v.picture?'Selected local photo':'Diet Coke against a green door'}" src="${v.picture || assets.sodaPhoto}" style="object-position:${v.picture?50:68}% center">
      <span class="lens-corners"></span>
      <span class="lens-ring" style="left:${x*100}%;top:${y*100}%"><i></i></span>
    </button>
    <div class="lens-toolbar">
      ${mixUpload('lens','Use your own photo','Photo')}
      ${mixButton('match',`<i></i><span>Match color<small>${hex}</small></span>`,'Match this color to a drink','','lens-match')}
      ${mixButton('reset',icon('rewind')+'Reset','Reset to the sample photo')}
    </div>
    ${v.fileError ? `<p class="lens-error" role="alert">${esc(v.fileError)}</p>` : ''}
    ${mixFooter('diet',v.picture?'Eli’s pick':'Photo by Eli')}
  </section>`;
}
function lensSheet(v,s) {
  const history = v.swatches || [], result = history[s.index];
  if (!result) return {title:'Swatches',body:`<h2 id="sheet-title-lens">Your swatches</h2>
    <p>${history.length?'The last six colors you matched.':'Tap Match color to start your swatch collection.'}</p>
    ${history.map(({hex,id},i)=>mixButton('view',`<i style="background:${hex}"></i><span>${hex}<strong>${appLabel(id)}</strong></span>${icon('arrow')}`,
      'Revisit '+hex,`data-page="${i}"`,'lens-chip')).join('')}
    ${history.length?mixButton('clear','Clear swatches','Clear sample matches','','secondary-button'):''}
    ${mixButton('again','Back to photo','Sample another color','','mix-go')}`};
  const {hex,label,id} = result;
  return {title:'Color match',body:`<h2 id="sheet-title-lens">${appLabel(id)}</h2>
    <div class="lens-result" style="--sample:${hex}">${everydayProduct(bev(id))}</div>
    <div class="lens-code"><i style="background:${hex}"></i><strong>${hex}</strong>${label}</div>
    <p>Closest color in the sample palette. Try it on a different part of the photo.</p>
    ${mixFooter(id)}
    ${appRank(id,'Rank this Bev','mix-go')}
    <div class="mix-pair">${mixButton('again','Try again','Return to photo') }${mixButton('history','Swatches','All matches')}</div>`};
}
const lensReader = document.createElement('canvas');
lensReader.width = lensReader.height = 5;
function lensSample(button,position) {
  if (!button?.isConnected) return;
  const img = button.querySelector('img'), device = button.closest('.device');
  if (!img.naturalWidth || !button.clientWidth || !button.clientHeight) return;
  const v = view('lens'), [x,y] = (position || v.reticle || [.22,.38]).map(n=>Math.min(.98,Math.max(.02,n)));
  const w = img.clientWidth, h = img.clientHeight;
  const scale = Math.max(w/img.naturalWidth,h/img.naturalHeight);
  // CSS object-fit: cover, with a centered position for local files.
  const align = v.picture ? .5 : .68;
  const u = ((img.naturalWidth*scale-w)*align + x*w)/scale;
  const t = ((img.naturalHeight*scale-h)*.5 + y*h)/scale;
  const ctx = lensReader.getContext('2d',{willReadFrequently:true});
  if (!ctx) return;
  ctx.fillStyle = '#1a1529';
  ctx.fillRect(0,0,5,5);
  const width = Math.min(5,img.naturalWidth), height = Math.min(5,img.naturalHeight);
  ctx.drawImage(img,Math.min(img.naturalWidth-width,Math.max(0,u-width/2)),
    Math.min(img.naturalHeight-height,Math.max(0,t-height/2)),width,height,0,0,5,5);
  const pixels = ctx.getImageData(0,0,5,5).data, totals = [0,0,0];
  for (let i=0;i<pixels.length;i+=4) for (let c=0;c<3;c++) totals[c]+=pixels[i+c];
  const sample = lensClosest(totals.map(n=>Math.round(n/25)));
  if (device.classList.contains('live-device')) { v.reticle = [x,y]; v.sampled = sample; }
  const ring = button.querySelector('.lens-ring');
  ring.style.left = x*100+'%';
  ring.style.top = y*100+'%';
  button.closest('.lens').style.setProperty('--sample',sample.hex);
  const match = device.querySelector('.lens-match');
  match.querySelector('small').textContent = sample.hex;
  match.setAttribute('aria-label','Match '+sample.hex+' to a drink');
  return sample;
}
function lensAction(name,button,v) {
  if (name==='match') {
    const chosen = lensSample(button.closest('.lens').querySelector('.lens-camera'));
    if (!chosen) return toast('Photo not ready yet. Try again.');
    v.swatches = [chosen,...(v.swatches || []).filter(item=>item.hex!==chosen.hex)].slice(0,6);
    return openSheet('lens','app-mix',{index:0});
  }
  if (name==='clear') v.swatches = [];
  if (name==='history' || name==='clear') return openSheet('lens','app-mix');
  if (name==='view') return openSheet('lens','app-mix',{index:Number(button.dataset.page)});
  if (name==='again') return closeSheet();
  if (name==='reset') {
    v.picture = v.reticle = v.sampled = null;
    v.fileError = '';
    mixRender('lens','.lens-camera');
  }
}
function installPhotoGestures() {
  root.addEventListener('input',e=>{
    const input = e.target;
    if (input.dataset.input==='ticker-cursor') tickerScrub(input);
    if (input.dataset.input==='parcel-note') view('parcel').blurb = input.value;
  });
  root.addEventListener('change',e=>{
    if (['booth-file','lens-file'].includes(e.target.dataset.input)) void mixImport(e.target);
  });
  root.addEventListener('load',e=>{
    const camera = e.target.closest('.lens-camera');
    if (camera) lensSample(camera);
  },true);
  const onResize = new ResizeObserver(()=>lensSample(root.querySelector('.live-device .lens-camera')));
  onResize.observe(root);
  root.addEventListener('pointerdown',e=>{
    const button = e.target.closest('.live-device .lens-camera');
    if (!button || e.button!==0 || !e.isPrimary) return;
    button.setPointerCapture(e.pointerId);
    function track(ev) {
      if (ev.pointerId!==e.pointerId) return;
      const r = button.getBoundingClientRect();
      lensSample(button,[(ev.clientX-r.left)/r.width,(ev.clientY-r.top)/r.height]);
    }
    track(e);
    button.onpointermove = track;
    button.onlostpointercapture = ev=>{
      if (ev.pointerId===e.pointerId) button.onpointermove = button.onlostpointercapture = null;
    };
  });
  root.addEventListener('keydown',e=>{
    const button = e.target;
    if (!button.matches('.live-device .lens-camera')) return;
    const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if (!delta) return;
    e.preventDefault();
    const position = view('lens').reticle || [.22,.38];
    lensSample(button,position.map((n,i)=>n+delta[i]*(e.shiftKey ? .1 : .025)));
  });
  root.addEventListener('click',e=>{
    if (e.detail===0 && e.target.matches('.live-device .lens-camera')) e.target.closest('.lens').querySelector('.lens-match').click();
  });
}
Object.assign(mixHomes,{ticker:tickerHome,parcel:parcelHome,booth:boothHome,lens:lensHome});
Object.assign(mixActions,{ticker:tickerAction,parcel:parcelAction,booth:boothAction,lens:lensAction});
Object.assign(mixSheets,{parcel:parcelSheet,lens:lensSheet});
