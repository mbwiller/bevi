function appSubhead(title) {
  return `<header class="app-subhead">${appBrand()}<span>${title}</span>${appMenu()}</header>`;
}
function appVisual(id, photo) {
  return photo && appPhotos[id]
    ? `<img class="app-thumb" src="${assets[appPhotos[id]]}" alt="">` : art(bev(id));
}
function appLibraryCard(d, item, mode) {
  const { id, name, brand, color } = item;
  const main = `<span class="lib-art">${appVisual(id, true)}</span>
    <span class="lib-copy"><strong>${name}</strong><small>${brand}</small></span>`;
  return `<article class="lib-item" style="--drink:${color}">
    ${action('detail', main, 'View ' + name, `data-bev="${id}"`, 'lib-open')}
    <div class="lib-info">
      ${mode === 'saved' ? appRank(id, 'Rank', 'lib-rank') : drinkMark({ bev: id, score: item.score })}
      ${appBookmark(id)}
    </div>
  </article>`;
}
function discover(d) {
  const v = view(d.id);
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
  const query = normalize(v.query);
  const items = gatherCatalog.filter(item => (v.category === 'All' || item.category === v.category)
    && normalize([item.name, item.brand, item.category].join(' ')).includes(query));
  return `${appSubhead('Discover')}
    <section class="app-library">
      <h1>Find a Bev</h1>
      <label class="search-field">${icon('search')}
        <input type="search" data-input="search" placeholder="Drink, brand or category" aria-label="Search Bevs" value="${esc(v.query)}" autocomplete="off">
        ${v.query ? iconButton('clear-search', 'close', 'Clear search') : ''}</label>
      ${categoryChips(d)}
      ${items.length ? `<div class="lib-label">Community ratings <span>${items.length} ${items.length === 1 ? 'drink' : 'drinks'}</span></div>
        <div class="discovery-grid app-library-items">
          ${items.map(item => appLibraryCard(d, item, 'discover')).join('')}</div>` :
        `<div class="empty-state">${icon('search')}<h2>No matches in this sample</h2>
          <p>In Bevi you can add a missing drink and rank it.</p>
          ${action('clear-filters', 'Clear filters', 'Clear all filters', '', 'secondary-button')}</div>`}
    </section>`;
}
