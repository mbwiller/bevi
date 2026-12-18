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
    ? `<img src="${post.photo}" class="personal-photo" alt="${esc(post.user)}’s photo of ${item.name}">`
    : `<span class="loop-art" style="--drink:${item.color}">${art(item)}</span>`;
}
function loopByline(post) {
  return action(post.initials === 'AL' ? 'screen' : 'person',
    `${portrait(post)}<span><strong>${post.user}</strong><small>${post.place} · ${postTime(post)}</small></span>`,
    'Open ' + post.user, post.initials === 'AL' ? 'data-screen="profile"' : `data-post="${post.id}"`, 'loop-byline');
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
