// GitHub authenticates each public comment. The standalone preview never signs
// anyone in, stores credentials or submits a ballot on someone's behalf.
const ballotIssue = 408;
const ballotPage = `https://github.com/mbwiller/bevi/issues/${ballotIssue}`;
const ballotAPI = `https://api.github.com/repos/mbwiller/bevi/issues/${ballotIssue}/comments`;

function voteButton(d, style = 'vote-choice') {
  return action('vote', `${icon('vote')} Vote`, d ? `Vote for ${d.name}` : 'Vote for a design',
    `aria-haspopup="dialog"${d ? ` data-id="${d.id}"` : ''}`, style);
}

function voteText(design) {
  return `Vote ${design.name}`;
}

function tallyBallots(comments) {
  const choices = new Map();
  for (const d of directions) {
    for (const value of [d.name.toLowerCase(), d.number, String(Number(d.number))]) {
      choices.set(value, d.id);
    }
  }
  const latest = new Map();
  for (const { id, user, body } of comments) {
    if (user?.type !== 'User' || !Number.isSafeInteger(user.id) || user.id < 1 ||
        !Number.isSafeInteger(id) || id < 1 || typeof body !== 'string') continue;
    const match = /^vote[ \t]+([a-z]+|\d{1,2})$/i.exec(body.trim());
    const design = match && choices.get(match[1].toLowerCase());
    // Use the immutable account ID and publication order, across every page.
    // Editing an older comment cannot supersede a newer valid choice.
    if (design && id > (latest.get(user.id)?.id ?? 0)) latest.set(user.id, { id, design });
  }
  const counts = new Map(directions.map(d => [d.id, 0]));
  for (const { design } of latest.values()) counts.set(design, counts.get(design) + 1);
  return { total: latest.size, counts };
}

async function readBallots(signal) {
  const comments = [];
  for (let page = 1; ; page++) {
    const response = await fetch(`${ballotAPI}?per_page=100&page=${page}`, {
      signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    });
    if (!response.ok) {
      const error = new Error(`GitHub returned ${response.status}`);
      const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
      if (response.headers.get('x-ratelimit-remaining') === '0' && reset > Date.now()) {
        error.retryAt = new Date(reset);
      }
      throw error;
    }
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Missing GitHub comments');
    comments.push(...rows);
    if (!response.headers.get('link')?.includes('rel="next"')) break;
  }
  return tallyBallots(comments);
}

function resultsMarkup({ total, counts }) {
  if (!total) return '<p class="empty-ballot">No votes yet. Be the first to pick a design.</p>';
  const ordered = [...directions].sort((a, b) => counts.get(b.id) - counts.get(a.id));
  return `<p class="ballot-total">${total} ${total === 1 ? 'vote' : 'votes'} across both collections</p>
    <ol class="ballot-ranking">${ordered.map(d => {
      const count = counts.get(d.id);
      return `<li data-result="${d.id}">
        <span class="ballot-index">${d.number}</span>
        <span class="ballot-name">${d.name}</span>
        <span class="ballot-track" aria-hidden="true"><span style="width:${count / total * 100}%"></span></span>
        <span class="ballot-count">${count}</span>
      </li>`;
    }).join('')}</ol>`;
}

function openBallot(initialId, resultsOnly = false) {
  const dialog = document.createElement('dialog');
  dialog.className = 'ballot';
  dialog.setAttribute('aria-labelledby', 'ballot-title');
  dialog.innerHTML = `
    <div class="ballot-top">
      <span class="overline">Bevi design vote</span>
      <button class="icon-button" type="button" aria-label="Close voting" data-close>${icon('close')}</button>
    </div>
    <h2 id="ballot-title" tabindex="-1" autofocus></h2>
    <div class="ballot-pick">
      <p>One vote per GitHub account. A new vote replaces your previous pick, even on another device.</p>
      <label for="ballot-design">Your favorite</label>
      <select id="ballot-design">
        <option value="">Choose one of 20 designs</option>${directionOptions(initialId)}
      </select>
      <section class="ballot-next" hidden>
        <p>Paste this line into a <strong>public comment</strong> on GitHub and select <strong>Comment</strong> to cast your vote.</p>
        <div class="ballot-line"><code></code><button type="button" data-copy>${icon('copy')} Copy</button></div>
        <a class="site-button solid control" href="${ballotPage}" target="_blank" rel="noopener noreferrer" data-cast>Copy &amp; open GitHub ${icon('external')}</a>
        <p role="status" data-copy-status></p>
      </section>
    </div>
    <div class="ballot-results" hidden>
      <div class="ballot-status" role="status"></div>
      <div class="ballot-body" tabindex="0" aria-label="Vote totals by design"></div>
      <div class="ballot-tools">
        <a href="${ballotPage}" class="control" target="_blank" rel="noopener noreferrer">See public votes ${icon('external')}</a>
        <button type="button" data-refresh>Refresh</button>
      </div>
    </div>
    <button type="button" class="ballot-switch"></button>`;
  document.body.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const title = get('h2');
  const select = get('select');
  const code = get('code');
  const feedback = get('[data-copy-status]');
  const change = get('.ballot-switch');
  const status = get('.ballot-status');
  const results = get('.ballot-body');
  const refresh = get('[data-refresh]');
  let pending;

  function updatePick() {
    const picked = directions.find(d => d.id === select.value);
    get('.ballot-next').hidden = !picked;
    code.textContent = picked ? voteText(picked) : '';
    feedback.textContent = '';
  }
  async function copyPick() {
    const line = code.textContent;
    try {
      await navigator.clipboard.writeText(line);
      if (code.textContent === line) feedback.textContent = 'Copied. Paste it on GitHub and select Comment.';
    } catch {
      if (code.textContent === line) feedback.textContent = `Type “${line}” on GitHub and select Comment.`;
    }
  }
  async function refreshResults() {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    const timer = setTimeout(() => request.abort(), 12000);
    refresh.disabled = true;
    status.textContent = 'Checking votes on GitHub…';
    results.replaceChildren();
    try {
      const tally = await readBallots(request.signal);
      if (pending !== request) return;
      status.textContent = '';
      results.innerHTML = resultsMarkup(tally);
      results.scrollTop = 0;
    } catch (error) {
      if (pending !== request) return;
      status.textContent = error.retryAt
        ? `GitHub has paused results. Try again after ${error.retryAt.toLocaleTimeString()} or see the public votes below.`
        : 'Couldn’t load all votes. Refresh or check the public votes on GitHub.';
    } finally {
      clearTimeout(timer);
      if (pending === request) refresh.disabled = false;
    }
  }
  function showPanel(showResults) {
    pending?.abort();
    pending = null;
    get('.ballot-pick').hidden = showResults;
    get('.ballot-results').hidden = !showResults;
    title.textContent = showResults ? 'Voting results' : 'Pick your favorite';
    change.innerHTML = showResults ? `${icon('back')} Back to voting` : `${icon('chart')} View results`;
    if (dialog.open) title.focus();
    if (showResults) void refreshResults();
  }

  select.addEventListener('change', updatePick);
  get('[data-copy]').addEventListener('click', copyPick);
  get('[data-cast]').addEventListener('click', copyPick);
  refresh.addEventListener('click', refreshResults);
  change.addEventListener('click', () => showPanel(get('.ballot-results').hidden));
  get('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    pending?.abort();
    dialog.remove();
  }, { once: true });
  updatePick();
  showPanel(resultsOnly);
  dialog.showModal();
}
