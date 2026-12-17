// The shared poll handles single-choice votes and remembers changes in the
// voter's browser. Keep the organizer link and individual votes out of this page.
const ballotPage = 'https://bitibybit.com/s/wily-tally-rzgcfvgv2jj9ww';

// The existing external ballot stops at Brief. Keep its votes and its
// choice labels intact as later collections are added to the gallery.
const ballotDesigns = directions.filter(d => Number(d.number) <= 30);
function voteButton(d, style = 'vote-choice') {
  if (d && !ballotDesigns.includes(d)) return '';
  return action('vote', `${icon('vote')} Vote`, d ? `Vote for ${d.name}` : 'Vote for a design',
    `aria-haspopup="dialog"${d ? ` data-id="${d.id}"` : ''}`, style);
}

function openBallot(initialId, resultsOnly = false) {
  const design = ballotDesigns.find(d => d.id === initialId);
  const title = resultsOnly ? 'Voting results' : design ? `Vote for ${design.name}` : 'Pick one favorite';
  const hint = resultsOnly
    ? 'For totals before you vote, tap <strong>Peek at the results without voting</strong>.'
    : `Select ${design ? `<strong>${design.number} · ${design.name}</strong>` : 'one design'}, then tap <strong>Cast my vote</strong> at the end of the list.`;
  const dialog = document.createElement('dialog');
  dialog.className = 'ballot';
  dialog.setAttribute('aria-labelledby', 'ballot-title');
  dialog.setAttribute('aria-describedby', 'ballot-hint');
  dialog.innerHTML = `
    <header class="ballot-top">
      <div>
        <span class="overline">Bevi design vote · 01–30</span>
        <h2 id="ballot-title" tabindex="-1" autofocus>${title}</h2>
      </div>
      <button class="icon-button" type="button" aria-label="Close voting" data-close>${icon('close')}</button>
    </header>
    <p id="ballot-hint">${hint}</p>
    <div class="ballot-panel"><p role="status">Loading the ballot…</p></div>
    <footer class="ballot-bottom">
      <p>One vote per person. Use <strong>Change my vote</strong> in this browser to switch.</p>
      <details>
        <summary>Ballot not loading?</summary>
        <p>Check your connection or <a href="${ballotPage}" target="_blank" rel="noopener noreferrer">open the poll on biti by bit ${icon('external')}</a>. Only vote once. A separate tab may not recognize a vote from this page.</p>
      </details>
    </footer>`;
  document.body.append(dialog);
  const panel = dialog.querySelector('.ballot-panel');
  const status = panel.querySelector('[role=status]');
  const help = dialog.querySelector('details');
  const lifetime = new AbortController();
  const closed = new Promise(resolve => dialog.addEventListener('close', () => {
    lifetime.abort();
    dialog.remove();
    resolve();
  }, { once: true }));
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.showModal();

  function loadPoll() {
    if (!dialog.open) return;
    status.textContent = 'Loading the ballot…';
    help.hidden = false;
    const frame = document.createElement('iframe');
    frame.title = 'Bevi design ballot and shared results on biti by bit';
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-same-origin');
    frame.addEventListener('load', () => status.remove(), { once: true });
    // A first-time voter can reveal the totals just below the submit button.
    // Returning voters see their existing choice and results automatically.
    frame.src = resultsOnly ? ballotPage + '#voteBtn' : ballotPage;
    panel.append(frame);
    return closed;
  }

  // Two tabs opened before either vote is submitted could both look like new
  // voters. Wait for the first tab to close, then load the current ballot.
  if (navigator.locks) {
    status.textContent = 'Close voting in your other Bevi tab to continue here.';
    help.hidden = true;
    navigator.locks.request('bevi-design-vote:' + ballotPage, { signal: lifetime.signal }, loadPoll)
      .catch(() => {
        // The browser can deny Web Locks in restrictive storage modes.
        if (dialog.open && !panel.querySelector('iframe')) loadPoll();
      });
  } else {
    loadPoll();
  }
}
