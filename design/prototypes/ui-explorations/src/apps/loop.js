// 37 · Loop. A story is a view of a post, so its interactions stay in sync.
function loopFeed() {
  return [...state.posts, ...fusionPosts.map(post => appFriend(post.bev))];
}
function loopPeople() {
  const feed = loopFeed();
  return [demoMe, ...seedPosts].map(person => ({
    ...person, posts: feed.filter(post => person.initials === post.initials),
  }));
}
function loopMedia(post) {
  const item = bev(post.bev);
  return post.photo
    ? `<img src="${post.photo}" class="personal-photo${post.photoStrip?' loop-print':''}" alt="${esc(post.user)}’s photo of ${item.name}">`
    : `<span class="loop-art" style="--drink:${item.color}">${art(item, '', post.servedImage)}</span>`;
}
function loopByline(post) {
  return action(post.initials === 'AL' ? 'screen' : 'person',
    `${portrait(post)}<span><strong>${post.user}</strong><small>${post.place} · ${postTime(post)}</small></span>`,
    'Open ' + post.user, post.initials === 'AL' ? 'data-screen="profile"' : `data-post="${post.id}"`, 'loop-byline');
}
function loopHome() {
  const seen = view('loop').seen || [];
  const posts = loopFeed();
  return `<header class="loop-head">${appBrand()}${iconButton('notifications','bell','Open activity')}${appMenu()}</header>
    <nav class="loop-strip" aria-label="Drink stories">
      ${loopPeople().map(({user, initials, posts}, index) => {
        const first = posts.find(post => !seen.includes(post.id)) || posts[0];
        const name = index ? user.split(' ')[0] : 'Your story';
        const empty = !posts.length, caughtUp = posts.every(post => seen.includes(post.id));
        return action(empty ? 'rank-start' : 'loop-story',
          `<span class="loop-ring">${portrait({initials})}${empty ? icon('plus') : ''}</span><span>${name}</span>`,
          empty ? 'Rank a Bev to add your story' : 'Open stories by ' + user, first ? `data-post="${first.id}" data-id="${initials}"` : '',
          caughtUp ? 'loop-seen' : '');
      }).join('')}
    </nav>
    <section class="loop-feed" aria-label="Latest tastings">
      ${posts.map(post => `<article class="loop-post" data-entry="${post.id}">
        <div>${loopByline(post)}${iconButton('detail','cup','Drink details for ' + appLabel(post.bev), `data-bev="${post.bev}"`)}</div>
        ${action('loop-love', `${loopMedia(post)}${icon('heart','loop-burst')}`, 'Like ' + post.user + '’s post', `data-post="${post.id}" data-bev="${post.bev}"`, 'loop-media')}
        ${action('detail', `<strong>${appLabel(post.bev)}</strong>${drinkMark(post)}`, 'View ' + appLabel(post.bev), `data-bev="${post.bev}"`, 'loop-tag')}
        ${postActions(post)}
        ${post.caption ? `<p class="caption"><strong>${post.user.split(' ')[0]}</strong> ${esc(post.caption)}</p>` : ''}
        ${state.comments[post.id]?.length ? `<p class="caption loop-reply"><strong>You</strong> ${esc(state.comments[post.id].at(-1))}</p>` : ''}
      </article>`).join('')}
    </section>`;
}
function loopStory(d, s) {
  const people = loopPeople();
  const person = people.find(friend => friend.posts.some(post => post.id === s.post));
  const post = person.posts.find(entry => entry.id === s.post);
  const index = person.posts.indexOf(post);
  const other = people.filter(friend => friend.posts.length);
  const next = person.posts[index + 1] || other[other.findIndex(f => f.initials === person.initials) + 1]?.posts[0];
  const previous = person.posts[index - 1];
  const step = (to, symbol, label) => iconButton(to ? 'loop-story' : 'close-sheet', symbol, label,
    `data-control="${symbol}" ${to ? `data-post="${to.id}"` : ''}`, 'loop-step');
  return {
    title: 'Story', cls: 'loop-story-sheet',
    body: `<section class="loop-story" data-bev="${post.bev}" data-entry="${post.id}">
      ${loopMedia(post)}
      <header>
        <div class="loop-progress">${person.posts.map((_, i) => `<i class="${i <= index ? 'seen' : ''}"></i>`).join('')}</div>
        ${loopByline(post)}
      </header>
      ${previous ? step(previous, 'back', 'Previous tasting') : ''}
      ${step(next, next ? 'arrow' : 'check', next ? 'Next tasting' : 'Finish stories')}
      <div class="loop-note">
        <div><h2 id="sheet-title-${d.id}">${appLabel(post.bev)}</h2>${drinkMark(post)}</div>
        <p>${esc(post.caption)}</p>
        <div>${action('comments', `Reply to ${person.initials === 'AL' ? 'your post' : person.user.split(' ')[0]}… ${icon('send')}`,
          'Reply to this story', `data-post="${post.id}" data-control="reply"`, 'loop-answer')}
        ${postActions(post, true)}</div>
      </div>
    </section>`,
  };
}
function loopAction(name, button, v, dir = 'loop') {
  const post = button.dataset.post;
  if (name === 'loop-story') {
    if (!(v.seen ||= []).includes(post)) v.seen.push(post);
    // The next unread post changes as a story opens. Return to the same person.
    const friend = button.dataset.id;
    openSheet(dir, 'app-story', { post });
    if (friend) state.focusReturn = {direction:'loop', selector:`.loop-strip [data-id="${friend}"]`};
  } else if (name === 'loop-love') {
    state.likes.add(post);
    render();
    appMotion(`.loop-post[data-entry="${post}"] .loop-burst`, [
      { opacity: 0, transform: 'scale(.35)' }, { opacity: 1, transform: 'scale(1.12)', offset: .24 },
      { opacity: 1, transform: 'scale(1)', offset: .6 }, { opacity: 0, transform: 'scale(.8)' },
    ], 520);
  }
}
