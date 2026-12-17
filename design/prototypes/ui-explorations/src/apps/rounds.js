// 43 · Rounds. Outgoing notes only live in this tab's Sent view.
const roundsActivity = [
  { from: 'EB', to: 'AL', bev:'diet', body:'You know what goes with those fries.', time:'8m' },
  { from: 'MC', to: 'AL', request:'morning', body:'What should I get on the way to campus?', time:'24m' },
  { from: 'TP', to: 'NB', bev:'matcha', body:'Less sweet than the one we tried last week.', time:'42m' },
  { from: 'NB', to: 'AL', bev:'topo', body:'The glass bottle makes all the difference.', time:'1h' },
  { from: 'MC', to: 'TP', bev:'orange', body:'Brunch on Sunday?', time:'2h' },
];
function roundsContact(initials) {
  return initials === 'AL' ? demoMe : seedPosts.find(post=>post.initials === initials);
}
function roundsEntry(entry, sent) {
  const {from, to, body, time, request, bev:id} = entry;
  const sender = roundsContact(from), recipient = roundsContact(to);
  const self = from === 'AL', addressed = to === 'AL';
  const linked = id && !self ? appFriend(id) : null;
  const response = request && sent.find(item=>item.reply === request);
  const actionText = request ? 'asked' : icon('arrow');
  const header = `${portrait(sender)}
    <span><strong>${self ? 'You' : sender.user.split(' ')[0]} ${actionText} ${addressed ? 'you' : recipient.user.split(' ')[0]}</strong>
      <small>${request ? 'Request' : 'Recommendation'} · ${time}</small></span>`;
  return `<article class="rounds-entry">
    <div class="rounds-summary">
      ${action(self ? 'screen':'person',header,'Open ' + sender.user,self ? 'data-screen="profile"' : `data-post="${sender.id}"`)}
      ${id ? action('detail',linked ? drinkMark(linked) : everydayProduct(bev(id)),
        'View ' + appLabel(id),`data-bev="${id}"`) : icon('comment')}
    </div>
    <div class="rounds-body">
      ${id ? action('detail',appLabel(id),'View ' + appLabel(id), `data-bev="${id}"`, 'rounds-link') : ''}
      ${body ? `<p>${esc(body)}</p>` : ''}
      ${linked ? postActions(linked,true) : ''}
      ${request && addressed ? response
        ? action('rounds-tab', `${icon('check')} You picked ${appLabel(response.bev)}`,'View your reply','data-tab="sent"', 'rounds-reply')
        : action('rounds-write',`${icon('send')} Send a pick`,'Reply to ' + sender.user, `data-id="${from}" data-choice="${request}"`,'rounds-reply') : ''}
    </div>
  </article>`;
}
function roundsHome(d) {
  const v = view(d.id), filter = v.mailbox || 'friends', sent = v.sent || [];
  const messages = filter === 'sent' ? sent : roundsActivity.filter(entry=>filter === 'friends' || entry.to === 'AL');
  return `<section class="rounds">
    <section class="rounds-blue">
      <header>${appBrand()}${appProfile()}${appMenu()}</header>
      <h1>Pass it on</h1>
      <div class="rounds-compose">
        ${action('rounds-write',`${icon('send')} Send a pick`, 'Recommend a drink to a friend')}
        ${action('rounds-write',`${icon('comment')} Ask a friend`,'Ask for a recommendation','data-control="ask"')}
      </div>
    </section>
    <div class="rounds-shortcuts">
      ${seedPosts.map(friend=>action('rounds-write', `${portrait(friend)}${friend.user.split(' ')[0]}`,
        'Recommend a Bev to ' + friend.user, `data-id="${friend.initials}"`)).join('')}
    </div>
    ${studySegment('rounds-tab',[['friends','Friends'],['inbox','For me'],['sent','Sent']],filter,'tab')}
    <section aria-label="Recommendations" class="rounds-messages">
      ${filter === 'sent' && sent.length ? '<p class="rounds-local">Only visible in this demo.</p>' : ''}
      ${messages.length ? messages.map(entry=>roundsEntry(entry,sent)).join('') :
        `<div class="empty-state">${icon('send')}<h2>No picks sent yet</h2><p>Try sending a favorite. It stays in this demo.</p>
          ${action('rounds-write','Pick a drink','Recommend a drink','','primary-button')}</div>`}
    </section>
  </section>`;
}
function roundsComposer(d,s) {
  const original = roundsActivity.find(entry=>entry.request && entry.request === s.reply);
  const title = s.ask ? 'Ask a friend' : original ? 'Reply to Maya' : 'Send a pick';
  return { title, cls: 'rounds-sheet', body: `<h2 id="sheet-title-rounds">${title}</h2>
    <p>Only you can see this demo. No one will be contacted.</p>
    ${original ? `<blockquote>${original.body}</blockquote>` : ''}
    <form data-form="recommendation">
      <label>To
        <select name="recipient" required ${original ? 'disabled' : ''}>
          <option disabled value="" ${s.recipient ? '' : 'selected'}>Choose a friend</option>
          ${seedPosts.map(p=>`<option value="${p.initials}" ${p.initials === s.recipient ? 'selected' : ''}>${p.user}</option>`).join('')}
        </select>
      </label>
      ${s.ask ? '' : `<label>Drink<select name="drink" required>
        <option value="" disabled selected>Choose a Bev</option>
        ${bevs.map(item => `<option value="${item.id}">${item.name} · ${item.brand}</option>`).join('')}
      </select></label>`}
      <label>${s.ask ? 'What would you like to try?' : 'Add a note (optional)'}
        <textarea name="note" maxlength="180" rows="3" ${s.ask ? 'required' : ''}
          placeholder="${s.ask ? 'Any ideas for a fizzy drink?' : 'Why would they like it?'}"></textarea>
      </label>
      <button type="submit" class="primary-button wide" aria-label="Add to demo Sent list">${s.ask ? 'Ask' : 'Send'} in demo ${icon('send')}</button>
    </form>` };
}
function submitRecommendation(event) {
  event.preventDefault();
  const form = event.target, s = state.sheet;
  if (s?.kind !== 'app-recommendation') return;
  const v = view('rounds'), note = form.elements.note, body = note.value.trim();
  if (s.ask && !body) {
    note.setCustomValidity('Enter a question.');
    note.oninput = () => note.setCustomValidity('');
    note.reportValidity();
    return;
  }
  const to = form.elements.recipient.value;
  const id = form.elements.drink?.value;
  if (!roundsContact(to) || !s.ask && !bevs.some(item=>item.id === id)) return;
  (v.sent ||= []).unshift({from:'AL', to, body:body.slice(0,180), time:'Just now', request:s.ask, bev:id, reply:s.reply});
  v.mailbox = 'sent';
  state.sheet = null;
  render({focus:{direction:'rounds',selector:'[data-action=rounds-tab][data-tab=sent]'}});
  root.querySelector('.live-device .rounds').parentElement.scrollTop = 0;
  toast('Added to Sent in this demo.');
}
function roundsAction(name, button, v) {
  if (name === 'rounds-write') {
    const {id,control,choice} = button.dataset;
    openSheet('rounds','app-recommendation',{recipient:id, ask:control==='ask', reply:choice});
    return;
  }
  v.mailbox = button.dataset.tab;
  render();
}
