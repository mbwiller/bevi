// Only Gather uses this palette. No posts or other sample data go in the URL.
const gatherThemes = [
  { id: 'chai', name: 'Chai', description: 'Cream & terracotta' },
  { id: 'matcha', name: 'Matcha', description: 'Sage & lime' },
  { id: 'blueberry', name: 'Blueberry', description: 'Sky & cobalt' },
  { id: 'hibiscus', name: 'Hibiscus', description: 'Blush & berry' },
  { id: 'ube', name: 'Ube', description: 'Lilac & plum' },
  { id: 'midnight', name: 'Midnight', description: 'Ink & mint' },
];
let chosenGatherTheme = null;
function gatherPalette() { return chosenGatherTheme || gatherThemes[0]; }
function withGatherTheme(hash, ids) {
  return ids.includes('gather') && chosenGatherTheme ? hash + '/' + chosenGatherTheme.id : hash;
}
function syncGatherLink() {
  // Use the preview's location even when a hosting page provides a different base URL.
  const url = new URL(location.href);
  url.hash = routeHash(state.route);
  if (url.hash === location.hash) return;
  try { history.replaceState(history.state, '', url); }
  catch { location.hash = url.hash; }
}
function readGatherTheme() {
  const { ids, mode } = state.route;
  if (!ids.includes('gather')) return false;
  const parts = location.hash.slice(1).split('/');
  const id = parts[mode === 'compare' ? 3 : 2];
  const theme = gatherThemes.find(option => option.id === id);
  if (theme) chosenGatherTheme = theme;
  // A plain Gather link asks once per tab. The explicit picker link always
  // shows all six choices, and a themed link opens the requested screen.
  if (mode === 'single' && (parts[1] === 'themes' || !chosenGatherTheme || (id && !theme))) return true;
  if (chosenGatherTheme) syncGatherLink();
  return false;
}
function gatherSwatches() {
  return '<span class="gather-swatches" aria-hidden="true"><i></i><i></i><i></i></span>';
}
function gatherThemeButton(notes = false) {
  const { id, name } = gatherPalette();
  const label = notes ? name + ' ' + icon('down') : 'Themes';
  return action('gather-themes', gatherSwatches() + label, 'Change Gather theme, currently ' + name,
    `aria-haspopup="dialog" data-gather-theme="${id}" data-control="${notes ? 'palette' : 'themes'}"`,
    notes ? 'gather-palette-button' : 'site-button gather-themes');
}

// A drink illustration and score bars use the same colors as the live UI.
function gatherThemeSample() {
  return `<span class="gather-sample" aria-hidden="true">
    <svg viewBox="0 0 85 94" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path d="M50 40 68 6" stroke="var(--ink)" stroke-width="8"/>
      <path d="M50 40 68 6" stroke="var(--pop)" stroke-width="4"/>
      <path d="M12 28h61l-6 52q-1 6-24 6t-25-6Z" fill="var(--pour)" stroke="var(--ink)" stroke-width="2"/>
      <path d="M16 52q10-12 24 0 13 12 29-3l-3 30q-1 5-23 5t-24-5Z" fill="var(--pop)"/>
      <path d="m23 37 13-2 2 10-12 2zm23 6 13-7 5 9-13 7z" fill="white" opacity=".55"/>
      <path d="M23 50 26 73" stroke="white" stroke-width="3" opacity=".56"/>
      <path d="M10 23q0-3 4-3h57q4 0 4 3l2 7H8Z" fill="var(--paper)" stroke="var(--ink)" stroke-width="2"/>
      <text x="43" y="71" fill="var(--ink)" font-size="16" text-anchor="middle" letter-spacing="-1" font-weight="700">bevi</text>
    </svg>
    <span class="gather-sample-chart"><i></i><i></i><i></i><i></i><i></i></span>
  </span>`;
}

function openGatherThemes(trigger) {
  if (document.querySelector('.gather-theme-dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'gather-theme-dialog';
  dialog.setAttribute('aria-labelledby', 'theme-title');
  dialog.setAttribute('aria-describedby', 'theme-hint');
  dialog.innerHTML = `<div class="gather-picker">
    <header>
      <div><span class="gather-kicker"><b>bevi</b> Gather</span>
        <h2 id="theme-title" tabindex="-1" ${chosenGatherTheme ? '' : 'autofocus'}>Choose a theme</h2></div>
    </header>
    <p id="theme-hint">One palette for Feed, Shelves, and You.</p>
    <div class="gather-options">
      ${gatherThemes.map(theme => {
        const current = theme === chosenGatherTheme;
        return `<button type="button" class="gather-option" data-gather-theme="${theme.id}" aria-pressed="${current}"
          aria-label="${theme.name}, ${theme.description}" ${current ? 'autofocus' : ''}>
          ${gatherThemeSample()}
          <span class="gather-option-info">
            <strong>${theme.name}</strong><small>${theme.description}</small>
            <span class="gather-choose-icon">${icon(current ? 'check' : 'arrow')}</span>
          </span>
        </button>`;
      }).join('')}
    </div>
    <p class="gather-picker-foot">Use <strong>Themes</strong> to switch or <strong>Copy link</strong> to share.</p>
    <button class="icon-button" type="button" aria-label="Close theme picker" data-dismiss>${icon('close')}</button>
  </div>`;
  document.body.append(dialog);
  function finish(theme) {
    dialog.close();
    dialog.remove();
    chosenGatherTheme = theme;
    syncGatherLink();
    render({ focus: focusDescriptor(trigger || null) || { selector: '.site-actions .gather-themes' } });
  }
  dialog.addEventListener('click', event => {
    const id = event.target.closest('.gather-option')?.dataset.gatherTheme;
    const selection = gatherThemes.find(theme => theme.id === id);
    if (selection) finish(selection);
    else if (event.target === dialog || event.target.closest('[data-dismiss]')) finish(gatherPalette());
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); finish(gatherPalette()); });
  dialog.showModal();
}
