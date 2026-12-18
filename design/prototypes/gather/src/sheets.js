function comparisonDrink(item) {
  const others = gatherRanked().filter(other => other.id !== item.id);
  const sparkling = id => ['diet','topo','poppi'].includes(id);
  return others.find(other => other.category === item.category)
    || (sparkling(item.id) && others.find(other => sparkling(other.id))) || others[0];
}
function samplePhotos(d, item) {
  const options = { coffeePhoto: 'Iced coffee', matchaPhoto: 'Matcha', orangePhoto: 'Orange juice',
    sodaPhoto: 'Diet Coke', bottlePhoto: 'Topo Chico' };
  const photos = [item.photo || appPhotos[item.id]].filter(Boolean);
  if (!photos.length) return '';
  return `<div class="sample-photo-row"><span>Or try a sample</span>${photos.map(key =>
    action('sample-photo', `<img src="${assets[key]}" alt="${options[key]} sample">`, `Use sample ${options[key]} photo`,
      `data-photo="${key}"`, 'sample-photo')).join('')}</div>`;
}

function sheet(d) {
  const s = state.sheet;
  if (!s || s.direction !== d.id) return '';
  let body = '', title = '', cls = '';
  if (s.kind === 'app-story') {
    ({ body, title, cls } = loopStory(d, s));
  } else if (s.kind === 'app-stops') {
    ({ body, title, cls } = detourStops(d));
  } else if (s.kind === 'app-mix') {
    ({ body, title, cls } = gatherSheet(view(d.id), s));
  } else if (s.kind === 'study-menu') {
    title = 'Gather';
    body = `<p class="eyebrow">BEVI / GATHER</p><h2 id="sheet-title-gather">Make yourself<br>at home.</h2>
      <div class="study-menu-grid">
        ${screens.map(({id,label,icon:symbol}) => action('screen', `${icon(symbol)}<span>${label}</span>${icon('arrow')}`,
          'Open '+label, `data-screen="${id}"`, 'study-menu-item')).join('')}
        ${action('rank-start', `${icon('plus')}<span>Rank a Bev</span>${icon('arrow')}`, 'Start a new ranking', '', 'study-menu-item')}
      </div>`;
  } else if (s.kind === 'detail') {
    const item = bev(s.bev), saved = state.saved.has(item.id);
    title = item.name;
    body = `<div class="detail-hero" style="--bev-bg:${item.color}">${art(item)}</div><p class="eyebrow">${esc(item.category)} · ${esc(item.brand)}</p><h2 id="sheet-title-${d.id}">${item.name}</h2><p class="detail-note">${item.note}</p><div class="detail-score"><span>${drinkMark({ bev: item.id, score: item.score })}<small>Community score</small></span><span>${icon('spark')}<small>${item.reason}</small></span></div>${gatherPersonalScore(item.id)}<div class="sheet-button-row">${action('rank-start', `${icon('plus')} Rank this Bev`, `Rank ${item.name}`, `data-bev="${item.id}"`, 'primary-button')}${action('save', `${icon(saved ? 'check' : 'bookmark')} ${saved ? 'Saved' : 'Want to Try'}`, `${saved ? 'Remove' : 'Save'} ${item.name}`, `data-bev="${item.id}" aria-pressed="${saved}"`, 'secondary-button')}</div>`;
  } else if (s.kind === 'rank') {
    title = 'Rank a Bev'; cls = 'rank-sheet';
    const item = bev(s.bev);
    const step = s.step || 'select';
    if (step === 'select') body = `<p class="eyebrow">MAKE IT A MOMENT</p><h2 id="sheet-title-${d.id}">What did you sip?</h2><p>Choose a Bev to add to your list.</p><div class="rank-choices">${gatherCatalog.map(item => action('rank-select', `${art(item)}<span><strong>${item.name}</strong><small>${item.brand}</small></span>${icon('chevron')}`, `Rank ${item.name}`, `data-bev="${item.id}"`, 'rank-choice')).join('')}</div>`;
    else if (step === 'gut') body = `<div class="step-indicator"><i class="active"></i><i></i><i></i></div><div class="rank-hero">${art(item)}</div><p class="eyebrow">${item.name}</p><h2 id="sheet-title-${d.id}">How was it?</h2><p>Start with your first impression.</p><div class="bucket-choices">${[['loved', 'Loved it', 'heart'], ['okay', 'It was okay', 'check'], ['not', 'Not for me', 'close']].map(([id, label, symbol]) => action('rank-bucket', `${icon(symbol)}<strong>${label}</strong>${icon('chevron')}`, label, `data-bucket="${id}"`, 'bucket-choice')).join('')}</div>`;
    else if (step === 'compare') {
      const other = comparisonDrink(item);
      body = `<div class="step-indicator"><i></i><i class="active"></i><i></i></div><p class="eyebrow">A LITTLE PERSPECTIVE</p><h2 id="sheet-title-${d.id}">Which was better?</h2><p>Go with your gut.</p><div class="comparison-pair">${[item, other].map(choice => action('rank-compare', `${art(choice)}<strong>${choice.name}</strong><small>${choice.brand}</small>`, `Choose ${choice.name}`, `data-choice="${choice.id}"`, 'comparison-choice')).join('')}<span class="versus">or</span></div>${action('rank-compare', 'Too close to call', 'These Bevs are too close to call', 'data-choice="tie"', 'secondary-button wide')}`;
    } else if (step === 'note') body = `<div class="step-indicator"><i></i><i></i><i class="active"></i></div><div class="rank-result-inline">${art(item)}${score(s.score)}</div><p class="eyebrow">${item.name}</p><h2 id="sheet-title-${d.id}">Make it yours.</h2><p>A photo and a few words, if you like.</p><div class="photo-picker">${s.photo ? `<img src="${s.photo}" alt="Your selected post photo">${iconButton('remove-photo', 'close', 'Remove selected photo')}` : `<label class="photo-upload">${icon('camera')}<strong>Add your photo</strong><span>Choose from your device</span><input type="file" data-input="photo" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" aria-label="Choose a photo for your post"></label>`}</div>${samplePhotos(d, item)}<label class="caption-field">A few words<textarea data-input="caption" maxlength="280" placeholder="What made this one memorable?" rows="2">${esc(s.caption || '')}</textarea></label><p class="photo-error" role="alert">${esc(s.error || '')}</p>${action('rank-submit', 'Post your Bev', 'Post this ranking to the sample feed', '', 'primary-button wide')}`;
    else body = `<div class="success-mark">${icon('check')}</div><p class="eyebrow">A GOOD MOMENT, KEPT</p><h2 id="sheet-title-${d.id}">Consider it Bev’d.</h2><div class="rank-result-inline">${art(item)}${score(s.score)}</div><p>${item.name} is on your list.<br>Your moment is in the feed.</p>${action('rank-done', `See your post ${icon('arrow')}`, 'View your new feed post', '', 'primary-button wide')}${action('rank-start', 'Rank another Bev', 'Start another ranking', '', 'text-link wide')}`;
  } else if (s.kind === 'comments') {
    const post = samplePost(s.post); title = 'The conversation';
    const comments = [...[{name: 'Nina', text: 'Adding this to my list.'}, {name: 'Eli', text: 'This looks like a very good afternoon.'}].slice(0, post.comments), ...(state.comments[post.id] || []).map(text => ({name: 'You', text}))];
    body = `<p class="eyebrow">${esc(bev(post.bev).name)}</p><h2 id="sheet-title-${d.id}">The conversation</h2><div class="comment-list">${comments.length ? comments.map(c => `<div class="comment"><span class="avatar sand">${c.name[0]}</span><div><strong>${esc(c.name)}</strong><p>${esc(c.text)}</p></div></div>`).join('') : '<p>Be the first to leave a little note.</p>'}</div><form data-form="comment"><label class="caption-field">Your comment<textarea name="comment" placeholder="Say something kind…" maxlength="240" required rows="2"></textarea></label><button type="submit" class="primary-button wide">Add comment</button></form>`;
  } else if (s.kind === 'person') {
    const post = samplePost(s.post); title = post.user;
    body = `<div class="person-sheet">${avatar(post, true)}<p class="eyebrow">IN YOUR CIRCLE</p><h2 id="sheet-title-${d.id}">${esc(post.user)}</h2><p>Finding the good in everyday Bevs.</p><div class="profile-stats"><span><strong>36</strong>Bev’d</span><span><strong>21</strong>Following</span></div><h3>A recent favorite</h3>${compactRow(bev(post.bev), 0)}</div>`;
  } else {
    title = 'A little activity';
    body = `<p class="eyebrow">FROM YOUR CIRCLE</p><h2 id="sheet-title-${d.id}">A little activity.</h2>${seedPosts.slice(0, 3).map(post => action('person', `${avatar(post)}<span><strong>${post.user.split(' ')[0]}</strong> Bev’d ${bev(post.bev).name}.<small>${post.time} ago</small></span>${icon('chevron')}`, `View ${post.user}`, `data-post="${post.id}"`, 'notification-row')).join('')}`;
  }
  return `<div class="sheet-backdrop" data-action="sheet-background"><section class="app-sheet ${cls}" role="dialog" aria-modal="true" aria-labelledby="sheet-title-${d.id}" tabindex="-1"><div class="sheet-handle" aria-hidden="true"></div><div class="sheet-top"><span>${s.kind === 'rank' ? 'A NEW BEV' : 'BEVI'}</span>${iconButton('close-sheet', 'close', `Close ${title}`)}</div><div class="sheet-body">${body}</div></section></div>`;
}
