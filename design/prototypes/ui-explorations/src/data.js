const directions = [
  { id: 'quiet', name: 'Quiet', number: '01', tone: 'light', color: '#f4f2ec', ink: '#282b27', accent: '#444b40', font: 'Inter', size: '29 / 12', label: 'Less, with intention.', description: 'A calm, familiar daily feed. Fine rules, open space and a single neutral accent let the drink do the talking.', structure: 'Spacious single column', navigation: 'Understated five-tab bar', signature: 'A familiar feed with room to breathe.', tradeoff: 'Easy to learn; fewer posts visible at once.', tags: ['Warm neutral', 'Fine rules', 'Open space'] },
  { id: 'field', name: 'Field', number: '02', tone: 'light', color: '#e5ecdf', ink: '#273e2e', accent: '#496347', font: 'DM Sans', size: '35 / 13', label: 'A small daily ritual.', description: 'Sage, cream and a relaxed rhythm. A personal tasting journal that feels collected over time.', structure: 'Dated journal entries', navigation: 'Soft, grounded navigation', signature: 'A quieter, more personal way to follow friends.', tradeoff: 'Gentler hierarchy; less information at a glance.', tags: ['Sage', 'Humanist', 'Journal'] },
  { id: 'journal', name: 'Journal', number: '03', tone: 'light', color: '#ede8df', ink: '#302c27', accent: '#7d4d36', font: 'Georgia + Inter', size: '34 / 15', label: 'For people with taste.', description: 'An editorial take on Bevi. Serif headlines, thoughtful captions and a clear hierarchy turn each post into a little story.', structure: 'Editorial lead story', navigation: 'Ruled, text-led tabs', signature: 'Photography and words share the spotlight.', tradeoff: 'More character; longer headlines take more room.', tags: ['Editorial', 'Serif', 'Warm paper'] },
  { id: 'index', name: 'Index', number: '04', tone: 'light', color: '#ebebe8', ink: '#252724', accent: '#565b25', font: 'Inter + mono', size: '40 / 11', label: 'Good taste. On record.', description: 'A precise, compact record of what people are drinking. Aligned scores and clear rows make comparison immediate.', structure: 'Numbered tasting ledger', navigation: 'Compact labels and icons', signature: 'Scores become the visual anchor.', tradeoff: 'Fast to scan; photos feel less immersive.', tags: ['Monochrome', 'Tabular', 'Compact'] },
  { id: 'studio', name: 'Studio', number: '05', tone: 'light', color: '#e6e4e1', ink: '#262525', accent: '#454545', font: 'Inter', size: '25 / 13', label: 'Let the moment speak.', description: 'Large personal photos, quiet metadata and a small drink icon beside the score. Built around the moments behind a ranking.', structure: 'Immersive photo stream', navigation: 'Minimal icon-and-label bar', signature: 'The user’s photo is unmistakably the hero.', tradeoff: 'Strong expression; more scrolling between posts.', tags: ['Photo first', 'Neutral', 'Immersive'] },
  { id: 'afterhours', name: 'Afterhours', number: '06', tone: 'dark', color: '#292d2c', ink: '#f0f2e9', accent: '#d5edac', font: 'DM Sans', size: '40 / 12', label: 'A different kind of glow.', description: 'Graphite surfaces, clear white type and one soft lime accent. A dark direction with comfortable contrast and very little noise.', structure: 'Dark feature and compact rows', navigation: 'Low-profile dark tab bar', signature: 'A strong score paired with a restrained dark palette.', tradeoff: 'Distinct mood; photos need careful contrast.', tags: ['Graphite', 'Soft lime', 'High contrast'] },
  { id: 'pebble', name: 'Pebble', number: '07', tone: 'light', color: '#eee8f4', ink: '#382b43', accent: '#735391', font: 'DM Sans', size: '36 / 13', label: 'A softer social space.', description: 'Pale lilac, generous rounded cards and friendly typography. A little more warmth without adding visual clutter.', structure: 'Comfortable rounded cards', navigation: 'Floating pill-shaped dock', signature: 'Tactile cards and an easy-to-reach ranking button.', tradeoff: 'Approachable; cards use more vertical space.', tags: ['Soft lilac', 'Round', 'Generous'] },
  { id: 'cobalt', name: 'Cobalt', number: '08', tone: 'light', color: '#e4eaf7', ink: '#2345b4', accent: '#2854d4', font: 'Inter', size: '36 / 10', label: 'Discovery, in good order.', description: 'One clear blue accent and a tidy two-column grid. More drinks on screen, with just enough detail to invite a closer look.', structure: 'Two-column discovery grid', navigation: 'Crisp, active blue tabs', signature: 'Browse several Bevs without losing the social context.', tradeoff: 'More variety; captions are secondary.', tags: ['Cobalt', 'Grid', 'Crisp'] },
  { id: 'social', name: 'Social', number: '09', tone: 'light', color: '#f1e6df', ink: '#593b2e', accent: '#995139', font: 'DM Sans', size: '38 / 12', label: 'Good taste travels.', description: 'People lead, drinks follow. A warm timeline connects each friend’s discovery to a photo, a score and a conversation.', structure: 'People-first activity timeline', navigation: 'Simple, familiar tab bar', signature: 'Names and conversations feel more important than metrics.', tradeoff: 'Strong social context; less focus on score comparison.', tags: ['Clay', 'People first', 'Timeline'] },
  { id: 'focus', name: 'Focus', number: '10', tone: 'light', color: '#eae9e3', ink: '#34352e', accent: '#63683f', font: 'DM Sans', size: '44 / 14', label: 'One good thing at a time.', description: 'A deliberate, one-post-at-a-time experience. Oversized type, one photo and a handful of clear actions remove the urge to scan.', structure: 'One-post reading view', navigation: 'Next/previous plus a quiet dock', signature: 'A single drink gets your full attention.', tradeoff: 'The least clutter; slower to catch up on the feed.', tags: ['Large type', 'Single focus', 'Restrained'] },
  { id: 'cabinet', name: 'Cabinet', number: '11', batch: 2, tone: 'light', color: '#e9dfcf', ink: '#43382b', accent: '#765d3c', font: 'Georgia + DM Sans', size: '35 / 14', label: 'Good taste, collected.', description: 'Bevi as a personal collection. Drinks live on shelves, small collections become the main destination, and recent social moments sit below the shelves.', structure: 'A collection of illustrated shelves', navigation: 'Cabinet / saved / add, plus a menu', signature: 'The collection is the home screen.', tradeoff: 'A strong sense of ownership; activity takes a secondary place.', interaction: 'Switch shelves, open a drink, then save or rank it.', tags: ['Collection first', 'Shelves', 'Warm paper'] },
  { id: 'orbit', name: 'Orbit', number: '12', batch: 2, tone: 'light', color: '#dfebe5', ink: '#25483e', accent: '#386b59', font: 'DM Sans', size: '34 / 14', label: 'Find your taste’s orbit.', description: 'A spatial taste constellation. Pick a drink around your orbit to inspect a new direction, with a search command and a compact tasting log within reach.', structure: 'Interactive constellation and inspector', navigation: 'Floating search command and a log button', signature: 'Discovery happens in a spatial canvas.', tradeoff: 'Invites exploration; less efficient for scanning a long catalog.', interaction: 'Select a node to change the drink inspector below it.', tags: ['Spatial', 'Constellation', 'Sage ink'] },
  { id: 'daybook', name: 'Daybook', number: '13', batch: 2, tone: 'light', color: '#e5ebf1', ink: '#344655', accent: '#47647c', font: 'DM Sans + mono', size: '64 / 14', label: 'A day, remembered in sips.', description: 'A calendar-led tasting diary. A day selector, time stamps and a photo journal organize moments by when they happened, with a quiet three-part navigation strip.', structure: 'Week selector and dated journal', navigation: 'Journal / collection / record', signature: 'Time gives the app its structure.', tradeoff: 'Easy to revisit a day; discovering unfamiliar drinks needs a separate view.', interaction: 'Choose a day to browse its moments.', tags: ['Calendar first', 'Diary', 'Blue grey'] },
  { id: 'flight', name: 'Flight', number: '14', batch: 2, tone: 'dark', color: '#202b3c', ink: '#f1f0e9', accent: '#c7dbf2', font: 'Inter', size: '38 / 14', label: 'Trust your taste.', description: 'An interactive tasting bench. Two drinks take the stage, a choice reveals your preference, and a single action starts a fresh ranking. It explores comparison as the home screen.', structure: 'Head-to-head tasting bench', navigation: 'One primary tasting action and a menu', signature: 'An active decision replaces passive scrolling.', tradeoff: 'Direct and engaging; less useful when you only want to browse.', interaction: 'Pick a drink on the bench, then switch to the next pairing.', tags: ['Comparison first', 'Midnight blue', 'Tasting bench'] },
  { id: 'palette', name: 'Palette', number: '15', batch: 2, tone: 'light', color: '#f1e4d9', ink: '#583c2d', accent: '#985633', font: 'DM Sans', size: '40 / 14', label: 'Start with a feeling.', description: 'A mood-led entry point built from large, quiet color fields. Choose bright, comforting, crisp or bold and explore the corresponding sample selection.', structure: 'Four mood tiles and a changing selection', navigation: 'Mood / saved / log', signature: 'A feeling is the first decision.', tradeoff: 'Welcoming for an undecided user; mood labels are less precise than categories.', interaction: 'Change the mood to reveal a different set of Bevs.', tags: ['Mood first', 'Color fields', 'Soft terracotta'] },
  { id: 'atlas', name: 'Atlas', number: '16', batch: 2, tone: 'light', color: '#dce8e5', ink: '#2c4f49', accent: '#356a60', font: 'Inter', size: '28 / 13', label: 'Take the scenic sip.', description: 'Places form the canvas. A neighborhood map, a short tasting route and an attached place card make discovery geographic, with collection and profile one tap away.', structure: 'Full-height map with a place inspector', navigation: 'Map / collection / you, with a separate add action', signature: 'The map is the main product surface.', tradeoff: 'Strong for out-of-home drinking; less relevant for packaged Bevs at home.', interaction: 'Tap the three venue pins to change the attached place card.', tags: ['Map first', 'Tasting route', 'Sea glass'] },
  { id: 'commons', name: 'Commons', number: '17', batch: 2, tone: 'dark', color: '#382c36', ink: '#f6eee9', accent: '#edc2b5', font: 'DM Sans', size: '33 / 14', label: 'Pull up a chair.', description: 'A small tasting room for your people. Topic tabs, conversational notes and a communal table center the group, with an invitation to share a Bev in place of a tab bar.', structure: 'Topic rooms and a shared tasting table', navigation: 'Room selector and a full-width share action', signature: 'Conversation is the organizing principle.', tradeoff: 'Feels intimate; needs active groups to stay useful.', interaction: 'Switch between the coffee and tea rooms, then join the conversation.', tags: ['Group first', 'Conversation', 'Plum'] },
  { id: 'dispatch', name: 'Dispatch', number: '18', batch: 2, tone: 'light', color: '#eee5b5', ink: '#2f342a', accent: '#515c35', font: 'Inter + Georgia', size: '59 / 15', label: 'A finite little edition.', description: 'A daily issue instead of an endless feed. Start with a typographic cover, open the contents and move through a finite set of illustrated stories.', structure: 'Cover, contents and paged stories', navigation: 'Contents / previous / next', signature: 'There is a beginning and an end.', tradeoff: 'A deliberate reading rhythm; jumping between people takes more taps.', interaction: 'Open the edition and move between its four stories.', tags: ['Issue first', 'Paged stories', 'Newsprint'] },
  { id: 'mosaic', name: 'Mosaic', number: '19', batch: 2, tone: 'light', color: '#ece5dc', ink: '#4b3e31', accent: '#a74e35', font: 'Georgia + DM Sans', size: '34 / 14', label: 'Keep the little moments.', description: 'A personal scrapbook canvas. Photo prints, drink cutouts and tiny notes form an asymmetric board; a layout switch rearranges the composition without a conventional feed.', structure: 'Interactive photo-and-drink collage', navigation: 'Board / pins with a floating moment action', signature: 'A canvas replaces the scrolling activity list.', tradeoff: 'Expressive and personal; chronological order is less obvious.', interaction: 'Rearrange the board, open a photo and save a Bev to your pins.', tags: ['Canvas first', 'Collage', 'Tactile paper'] },
  { id: 'meter', name: 'Meter', number: '20', batch: 2, tone: 'light', color: '#e5e8dc', ink: '#333c2c', accent: '#596a37', font: 'Inter + mono', size: '76 / 13', label: 'See your taste take shape.', description: 'A personal taste dashboard. A large tasting count, category bars and a small daily rhythm chart surface patterns before individual posts.', structure: 'Personal metrics and interactive category bars', navigation: 'Overview / history / explore', signature: 'Self-discovery leads the experience.', tradeoff: 'Useful after several rankings; a new user has fewer patterns to explore.', interaction: 'Choose a category bar to filter your collection.', tags: ['Insights first', 'Taste dashboard', 'Olive'] },
  {
    id: 'halo', name: 'Halo', number: '21', batch: 3, mix: ['focus', 'orbit'],
    tone: 'light', color: '#e9ecdf', ink: '#33362b', accent: '#656d3d', font: 'DM Sans', size: '44 / 14',
    label: 'A closer look at your circle.', description: 'Focus gives one drink the whole page. Orbit places four drinks around a friend’s photo. The score travels with the drink icon.',
    structure: 'One photo inside a ring of drinks', signature: 'One friend’s photo at the center of a drink constellation.',
    tradeoff: 'Easy to linger on a post. Fewer updates fit on screen.',
    interaction: 'Tap a drink on the ring. Watch the photo, score, author and note change together.', tags: ['Warm olive'],
  },
  {
    id: 'folio', name: 'Folio', number: '22', batch: 3, mix: ['journal', 'daybook'],
    tone: 'light', color: '#ede3d6', ink: '#302b26', accent: '#825438', font: 'Georgia + Inter', size: '38 / 14',
    label: 'A week in tasting notes.', description: 'Journal’s serif headlines and fine rules frame Daybook’s calendar. Pick a day to see a friend’s drink, score and tasting note.',
    structure: 'Dated editorial page', signature: 'A day strip turns seven tasting notes into a small photo journal.',
    tradeoff: 'Dates make it easy to revisit a moment if you remember when it happened.',
    interaction: 'Choose another date, then open the drink or comment on that day’s entry.', tags: ['Warm paper'],
  },
  {
    id: 'nightcap', name: 'Nightcap', number: '23', batch: 3, mix: ['afterhours', 'flight'],
    tone: 'dark', color: '#272f2a', ink: '#f2f2e9', accent: '#d5edac', font: 'DM Sans', size: '40 / 13',
    label: 'Pick the one you’d order again.', description: 'Afterhours brings graphite and lime to Flight’s tasting bench. Your pick stays for the next round. A final card lets you rank the drink you kept.',
    structure: 'Two photos and a returning favorite', signature: 'A three-round tasting with a single returning favorite.',
    tradeoff: 'A quick way to choose between drinks. It gives less room to long captions.',
    interaction: 'Pick a winner in three rounds. Try ranking your last pick or play again.', tags: ['Graphite & lime'],
  },
  {
    id: 'trail', name: 'Trail', number: '24', batch: 3, mix: ['field', 'atlas'],
    tone: 'light', color: '#e1e9d9', ink: '#293c2c', accent: '#46613e', font: 'DM Sans', size: '34 / 13',
    label: 'Three stops by the river.', description: 'Field’s sage notebook unfolds into an Atlas route. Each numbered map stop opens a friend’s photo, drink and score in the journal below.',
    structure: 'Folded map and tasting log', signature: 'Three connected pins turn a walk into a tasting journal.',
    tradeoff: 'The route is easy to follow. Only one stop gets a full note at a time.',
    interaction: 'Tap a numbered stop or advance along the route. Open Places to see the same selection.', tags: ['Sage'],
  },
  {
    id: 'tint', name: 'Tint', number: '25', batch: 3, mix: ['pebble', 'palette'],
    tone: 'light', color: '#ebe4f3', ink: '#403449', accent: '#745092', font: 'DM Sans', size: '36 / 14',
    label: 'Choose a mood, then a sip.', description: 'Pebble’s soft corners and floating dock meet Palette’s four moods. A row of swatches changes the featured drink and its companion.',
    structure: 'Color swatches and a rounded showcase', signature: 'Each mood opens a pair of illustrated drinks.',
    tradeoff: 'Easy to browse by feeling. People looking for a specific brand may prefer search.',
    interaction: 'Switch moods, swap the two drinks and save one to Want to Try.', tags: ['Lilac & pastels'],
  },
  {
    id: 'signal', name: 'Signal', number: '26', batch: 3, mix: ['index', 'meter'],
    tone: 'light', color: '#e7e9df', ink: '#232723', accent: '#454d20', font: 'Inter + mono', size: '48 / 13',
    label: 'Your scores, side by side.', description: 'Index’s compact rows meet Meter’s visual summaries. A chart turns your top six sample rankings into a drink selector with a matching detail line.',
    structure: 'Rank chart and numbered rows', signature: 'Choose a drink in the chart or its row to inspect that score.',
    tradeoff: 'Fast comparisons for frequent rankers. Less context for a first visit.',
    interaction: 'Select a bar, then a row. Re-rank a drink to see your chart update.', tags: ['Ink & olive'],
  },
  {
    id: 'crate', name: 'Crate', number: '27', batch: 3, mix: ['cobalt', 'cabinet'],
    tone: 'light', color: '#dee7fb', ink: '#25355b', accent: '#2853cf', font: 'Inter', size: '35 / 13',
    label: 'A shelf for every craving.', description: 'Cobalt’s blue two-column grid gives Cabinet’s collection a set of numbered compartments. Switch shelves or open a bottle without leaving the collection.',
    structure: 'Two-column shelving', signature: 'An illustrated cabinet with a shelf for saved drinks.',
    tradeoff: 'Good for browsing a collection. Full photos sit below the shelf.',
    interaction: 'Browse favorites and coffee, then save a drink and find it on the saved shelf.', tags: ['Cobalt'],
  },
  {
    id: 'frame', name: 'Frame', number: '28', batch: 3, mix: ['studio', 'mosaic'],
    tone: 'dark', color: '#30302e', ink: '#f6f4ee', accent: '#f3c887', font: 'Inter + mono', size: '26 / 13',
    label: 'The day in pictures.', description: 'Studio’s full-size photos meet Mosaic’s cutouts in a contact sheet. Pick a frame to enlarge it, with its score and icon kept together in the corner.',
    structure: 'Large print and filmstrip', signature: 'A row of miniature prints controls one full-size photo.',
    tradeoff: 'Photos get room to breathe. Reading a few captions takes a few taps.',
    interaction: 'Choose a thumbnail, then try the arrows. Add a tasting photo and find it in the first frame.', tags: ['Charcoal & amber'],
  },
  {
    id: 'club', name: 'Club', number: '29', batch: 3, mix: ['social', 'commons'],
    tone: 'light', color: '#f3e3d7', ink: '#49392f', accent: '#9d533d', font: 'DM Sans', size: '34 / 14',
    label: 'Pull up a chair.', description: 'Social’s friend strip joins Commons’ group conversation. Choose a friend to see their drink and reply directly to the post at the table.',
    structure: 'Friend picker and conversation', signature: 'A friend’s drink starts a conversation at a shared table.',
    tradeoff: 'Great for a small circle. Larger groups would need a way to find people.',
    interaction: 'Switch friends and reply to one person. Return to their seat to see your message.', tags: ['Clay'],
  },
  {
    id: 'brief', name: 'Brief', number: '30', batch: 3, mix: ['quiet', 'dispatch'],
    tone: 'light', color: '#f1f1ec', ink: '#2a2c28', accent: '#47533c', font: 'Inter', size: '30 / 13',
    label: 'A short read over coffee.', description: 'Quiet’s open layout and fine dividers turn Dispatch into a finite reading list. Expand a story, mark it read and pick up where you left off.',
    structure: 'Expandable daily reading list', signature: 'A daily issue with a visible end and one story open at a time.',
    tradeoff: 'Easy to finish. Readers who like a continuous feed may want more.',
    interaction: 'Open a headline, then mark it read. Finish the edition or revisit a story.', tags: ['Warm white'],
  },
  {
    id: 'pour', name: 'Pour', number: '31', batch: 4, tone: 'light',
    color: '#fae2ac', ink: '#432617', accent: '#833819', font: 'DM Sans', size: '37 / 14',
    label: 'Build your usual, down to the ice.',
    description: 'An illustrated order builder. Change the glass, ice and sweetness, then bring that exact order into your tasting note.',
    structure: 'A live drink illustration and an order slip',
    signature: 'The drink changes with every adjustment.',
    tradeoff: 'Easy to remember an order. This study focuses on three café drinks.',
    interaction: 'Switch drinks with the arrows. Try less ice and extra syrup, then rank the order and check the editable note.',
    tags: ['Butter yellow', 'Custom orders', 'Illustration'],
  },
  {
    id: 'pour-everyday', name: 'Pour Everyday', number: '31B', batch: 4, variantOf: 'pour', tone: 'light',
    color: '#fae2ac', ink: '#432617', accent: '#833819', font: 'DM Sans', size: '37 / 14',
    label: 'A quick taste, from can to cup.',
    description: 'Pick a drink and tap how you felt about it. The same shelf holds a can of Diet Coke, bottled cold brew and a made-to-order latte.',
    structure: 'Drink shelf, optional details and three reactions',
    signature: 'Start a ranking with one tap. Add serving details only when they matter.',
    tradeoff: 'Five drinks fit on the shelf at a time. Search finds the rest.',
    interaction: 'Try Diet Coke from a fountain, then choose the latte and customize it. Tap a reaction to compare and edit your note.',
    tags: ['Butter yellow', 'Quick ranking', 'Illustration'],
  },
  {
    id: 'dial', name: 'Dial', number: '32', batch: 4, tone: 'dark',
    color: '#282826', ink: '#fff8ed', accent: '#ff8855', font: 'Inter + mono', size: '55 / 14',
    label: 'Tune in to a flavor.',
    description: 'An analog tuner takes you from a dark roast to sparkling water. Each station pairs a friend’s tasting note with a record sleeve.',
    structure: 'Record sleeve and a draggable tuning scale',
    signature: 'One sweep of the dial previews five different drinks.',
    tradeoff: 'Good for browsing a range of flavors. Exact drink names are easier to find in search.',
    interaction: 'Drag the tuner or use the arrow keys. Open a sleeve, save its Bev or reply to the person who picked it.',
    tags: ['Carbon & orange', 'Tuning scale', 'Photography'],
  },
  {
    id: 'postcard', name: 'Postcard', number: '33', batch: 4, tone: 'light',
    color: '#d2e1ef', ink: '#1b3856', accent: '#ad342e', font: 'Georgia + DM Sans', size: '42 / 15',
    label: 'A note from your favorite people.',
    description: 'Each photo arrives as a two-sided postcard. The front shows where a friend stopped. The back holds their message and your reply.',
    structure: 'A stack of reversible photo postcards',
    signature: 'Flip the photograph to read the story behind it.',
    tradeoff: 'Feels personal. The note takes one extra tap to read.',
    interaction: 'Turn a card over, reply, then browse the next card. Post a photo of your own to put it on top of the stack.',
    tags: ['Air mail', 'Two-sided', 'Photo notes'],
  },
  {
    id: 'junction', name: 'Junction', number: '34', batch: 4, tone: 'light',
    color: '#e2e4df', ink: '#171d25', accent: '#1252ab', font: 'Inter', size: '41 / 13',
    label: 'Hop between flavors.',
    description: 'Explore drink recommendations on a transit diagram. Three lines connect drinks by taste. At a shared stop, switch lines to change where you go next.',
    structure: 'Three intersecting lines and a stop guide',
    signature: 'A familiar drink can be a transfer to something different.',
    tradeoff: 'Useful for finding related drinks. These lines describe flavors, not distances.',
    interaction: 'Start at the oat latte. Switch from Rich to Sweet, then take the next stop. Tap any station to jump there.',
    tags: ['Transit colors', 'Taste routes', 'Wayfinding'],
  },
  {
    id: 'bloom', name: 'Bloom', number: '35', batch: 4, tone: 'light',
    color: '#e7e8d1', ink: '#273d2b', accent: '#355a38', font: 'Georgia + DM Sans', size: '45 / 14',
    label: 'One flower for every first taste.',
    description: 'Your tasting collection grows in an illustrated meadow. Each new Bev opens a bud. Select a flower to revisit your own score or see a friend’s pick.',
    structure: 'A growing garden with eight selectable plants',
    signature: 'A new ranking opens a flower in the garden.',
    tradeoff: 'Progress feels tangible. A larger collection would need more garden beds.',
    interaction: 'Select a closed bud and rank its Bev. Return home to see it bloom. Re-ranking the same Bev keeps one flower.',
    tags: ['Botanical', 'Growth', 'Personal collection'],
  },
  {
    id: 'roundtable', name: 'Roundtable', number: '36', batch: 4, mix: ['commons', 'orbit'], tone: 'dark',
    color: '#402e40', ink: '#fff4ef', accent: '#ffc7b5', font: 'DM Sans', size: '35 / 14',
    label: 'A tasting room in orbit.',
    description: 'Commons’ plum tasting rooms meet Orbit’s constellation. Friends sit around a shared table. Pick a seat to bring that person’s drink, score and conversation into focus.',
    structure: 'Topic rooms with orbiting seats',
    signature: 'The people around the table control the conversation at its center.',
    tradeoff: 'Easy to follow a few friends. A full room leaves little space for extra seats.',
    interaction: 'Tap a friend, reply to their post and try another room. Come back to find your seat and reply. Share a Bev to join the friends’ table.',
    tags: ['Plum & peach'],
  },
  {
    id: 'loop', name: 'Loop', number: '37', batch: 5, inspiration: 'Instagram', pair: 'flash',
    tone: 'light', color: '#f3e3dc', ink: '#191819', accent: '#c02d4c', font: 'Inter + DM Sans', size: '32 / 14',
    label: 'See what your friends are sipping.',
    description: 'A roll of friends sits above an edge-to-edge photo feed. The drink and its score travel together, including on posts without a photo.',
    structure: 'Portraits, tap-through stories and a photo feed',
    signature: 'One friend’s day in drinks, one photo at a time.',
    tradeoff: 'Great for catching up with people. Finding a specific drink takes a search.',
    interaction: 'Open Maya’s circle and step through her drinks. Reply to one, then find the same conversation in the feed.',
    tags: ['Warm white', 'Stories', 'Photo feed'],
  },
  {
    id: 'detour', name: 'Detour', number: '38', batch: 5, inspiration: 'Lyft / Uber', pair: 'crush',
    tone: 'light', color: '#e3e7df', ink: '#191820', accent: '#af1677', font: 'Inter', size: '26 / 14',
    label: 'How far would you walk for a Bev?',
    description: 'Pick a nearby drink by walking time. The route, storefront and friend’s recommendation change together on an illustrated neighborhood map.',
    structure: 'Map pins above a route preview',
    signature: 'Compare destinations without losing sight of the map.',
    tradeoff: 'This sample neighborhood uses fictional routes and never asks for your location.',
    interaction: 'Choose a different pin or open the list of stops. Preview a walk and step through the route.',
    tags: ['Berry pink', 'Walking time', 'Places'],
  },
  {
    id: 'crush', name: 'Crush', number: '39', batch: 5, inspiration: 'Tinder', pair: 'echo',
    tone: 'light', color: '#ffd8bf', ink: '#33192a', accent: '#c32b52', font: 'DM Sans', size: '36 / 14',
    label: 'Swipe your way to a shortlist.',
    description: 'Each card gives one drink the whole stage. Pass left or save right to build a Want to Try list. Only ranking changes your score.',
    structure: 'Draggable deck with a reversible decision',
    signature: 'A quick yes or no without pretending you’ve tasted it.',
    tradeoff: 'One clear decision per drink. Comparing several labels at once is harder.',
    interaction: 'Drag a drink left or right, or use the buttons below. Try Undo, then check your saved list.',
    tags: ['Citrus', 'Swipe deck', 'Undo'],
  },
  {
    id: 'echo', name: 'Echo', number: '40', batch: 5, inspiration: 'Shazam', pair: 'crush',
    tone: 'dark', color: '#142861', ink: '#f7fdff', accent: '#7cfff5', font: 'DM Sans', size: '34 / 15',
    label: 'One tap, one drink to try.',
    description: 'Choose what you feel like and tap the glowing drop. A sample pick comes back with a reason, a friend’s score and a way to save it.',
    structure: 'One central button and a match history',
    signature: 'A short path from a craving to a specific drink.',
    tradeoff: 'It suggests one sample at a time. No microphone, label scanning or live model is involved.',
    interaction: 'Try Fizzy and tap the drop. Choose Another for a second pick. Open History to pull up the first one again.',
    tags: ['Electric blue', 'One tap', 'Matches'],
  },
  {
    id: 'pulse', name: 'Pulse', number: '41', batch: 5, inspiration: 'Robinhood', pair: 'signal',
    tone: 'dark', color: '#212722', ink: '#f8fbf6', accent: '#74e39b', font: 'Inter', size: '54 / 14',
    label: 'Follow a drink’s score over time.',
    description: 'A line chart puts a community rating in context. Slide across a sample history or select another drink from the list to bring its trend into focus.',
    structure: 'Interactive chart, time ranges and small trend lines',
    signature: 'Scrub the line to see when opinion shifted.',
    tradeoff: 'The chart needs enough ratings to be meaningful. All history here is illustrative.',
    interaction: 'Change the time range, drag across the chart and switch from Topo Chico to Diet Coke. Arrow keys work too.',
    tags: ['Mint on black', 'History', 'Trends'],
  },
  {
    id: 'flash', name: 'Flash', number: '42', batch: 5, inspiration: 'Snapchat', pair: 'loop',
    tone: 'dark', color: '#20221e', ink: '#fcfcfa', accent: '#ffeb51', font: 'Inter + DM Sans', size: '26 / 14',
    label: 'Take the photo first.',
    description: 'Start with a sample frame or a picture from your device. Add a sticker, pick a look and use the shutter to take that photo into ranking.',
    structure: 'Viewfinder, editing tools and a shutter',
    signature: 'The photo you frame becomes the image on your post.',
    tradeoff: 'This is a local photo demo. It never opens a live camera or uploads a photo.',
    interaction: 'Drag the sticker, change the filter and press the shutter. Retake it or rank the drink and see the finished post.',
    tags: ['Lemon yellow', 'Camera', 'Stickers'],
  },
  {
    id: 'rounds', name: 'Rounds', number: '43', batch: 5, inspiration: 'Venmo', pair: 'loop',
    tone: 'light', color: '#d7e8ff', ink: '#161d30', accent: '#1256ca', font: 'Inter', size: '29 / 14',
    label: 'Trade drink tips with friends.',
    description: 'A recommendation has a sender, a recipient and a reason. See what friends picked for you or ask a particular person what to try.',
    structure: 'Quick actions and a people-first inbox',
    signature: 'A drink pick goes to one person, with a note attached.',
    tradeoff: 'Needs an active circle. Everything stays in this demo, including messages.',
    interaction: 'Answer a friend’s request, then check Sent. Try asking another friend for a pick.',
    tags: ['Pool blue', 'Direct picks', 'Requests'],
  },
  {
    id: 'quest', name: 'Quest', number: '44', batch: 5, inspiration: 'Duolingo', pair: 'bloom',
    tone: 'light', color: '#dbf2c9', ink: '#143e30', accent: '#16754b', font: 'DM Sans', size: '28 / 15',
    label: 'Learn your way around the shelf.',
    description: 'Meet Zest, a lemonade cup leading four short flavor challenges. Match a clue with a drink, get a hint when you miss and collect a badge.',
    structure: 'Illustrated path with short tasting lessons',
    signature: 'Learning about a Bev never counts as having tried it.',
    tradeoff: 'A playful first visit. Experienced users may go straight to search.',
    interaction: 'Open the first bright step. Try a wrong answer, read the hint and work your way to the prize.',
    tags: ['Leaf green', 'Flavor clues', 'Progress'],
  },
];

for (const design of appFusions) {
  const sources = design.mix.map(id => directions.find(d => d.id === id));
  directions.push({ ...design, batch:5, inspiration:sources.map(source => design.id === 'gather' ? source.name : source.inspiration).join(' × ') });
}

// Side-by-side iterations share one gallery entry with their original.
const galleryDirections = directions.filter(d => !d.variantOf);

const bevs = [
  { id: 'oat', name: 'Iced oat latte', brand: 'Sunday Coffee', category: 'Coffee', icon: 'coffee', photo: 'coffeePhoto', score: '9.2', note: 'A little oat, a little espresso. Exactly right.', reason: 'Because you like smooth, creamy coffee.', color: '#e8ddce' },
  { id: 'matcha', name: 'Iced matcha', brand: 'Greenhouse', category: 'Tea', icon: 'matcha', photo: 'matchaPhoto', score: '8.8', note: 'Earthy, not too sweet. A new afternoon ritual.', reason: 'A softer side of the teas you enjoy.', color: '#e1e9d4' },
  { id: 'topo', name: 'Topo Chico', brand: 'Topo Chico', category: 'Sparkling water', icon: 'topo', score: '8.4', note: 'The bubbles make the difference.', reason: 'A crisp pick for your sparkling-water streak.', color: '#e1e5d6' },
  { id: 'diet', name: 'Diet Coke', brand: 'Coca-Cola', category: 'Soda', icon: 'diet', score: '8.1', note: 'Always a classic. Extra cold, please.', reason: 'A familiar favorite in your circle.', color: '#e6e4e1' },
  { id: 'poppi', name: 'Strawberry Lemon', brand: 'Poppi', category: 'Soda', icon: 'poppi', score: '7.9', note: 'A bright little afternoon pick-me-up.', reason: 'A fruit-forward soda to explore next.', color: '#f0e0dd' },
  { id: 'orange', name: 'Orange juice', brand: 'Tropicana', category: 'Juice', icon: 'orange', score: '7.6', note: 'The breakfast companion.', reason: 'Something bright for your morning.', color: '#f2e8cc' },
  { id: 'horchata', name: 'Horchata', brand: 'Traditional', category: 'Milk', icon: 'horchata', score: '8.3', note: 'Creamy, cinnamon-y, gone too soon.', reason: 'You tend to like creamy, gently sweet Bevs.', color: '#e9dfd1' },
  { id: 'coldBrew', name: 'Black cold brew', brand: 'STōK', category: 'Coffee', icon: 'coldBrew', score: '8.0', note: 'Smooth coffee, nothing extra.', reason: 'Another way to enjoy your favorite category.', color: '#e6dace' },
];

// Additional examples for Gather’s category shelves. Other studies keep
// their original catalog and only see these drinks through saves and posts.
const gatherExtras = [
  { id: 'margarita', name: 'Margarita', brand: 'House cocktail', category: 'Alcohol', icon: 'margarita', score: '9.0', color: '#e3ead3',
    note: 'Fresh lime, a little salt around the rim.', reason: 'A citrus pick for your shelf.' },
  { id: 'guinness', name: 'Guinness Draught', brand: 'Guinness', category: 'Alcohol', icon: 'guinness', score: '8.6', color: '#e8dcc7',
    note: 'Roasty, with a smooth finish.', reason: 'A dark stout with coffee notes.' },
  { id: 'martini', name: 'Espresso martini', brand: 'House cocktail', category: 'Alcohol', icon: 'martini', score: '7.3', color: '#ebd1c5',
    note: 'Espresso up front, a little sweetness at the end.', reason: 'Another coffee flavor to explore.' },
  { id: 'sprite', name: 'Sprite', brand: 'Coca-Cola', category: 'Soda', icon: 'sprite', score: '7.8', color: '#d7e8cf',
    note: 'All lemon, lime and fizz.', reason: 'A citrus soda for your sparkling shelf.' },
];
const gatherCatalog = [...bevs, ...gatherExtras];

const seedPosts = [
  { id: 'maya-oat', bev: 'oat', user: 'Maya Chen', initials: 'MC', time: '2h', place: 'Sunday Coffee', score: '9.2', caption: 'The kind of coffee you think about the next morning.', photo: assets.coffeePhoto, likes: 12, comments: 2, avatar: 'sage' },
  { id: 'theo-matcha', bev: 'matcha', user: 'Theo Park', initials: 'TP', time: '4h', place: 'Greenhouse', score: '8.8', caption: 'Found my new afternoon ritual. No notes.', photo: assets.matchaPhoto, likes: 8, comments: 1, avatar: 'clay' },
  { id: 'nina-topo', bev: 'topo', user: 'Nina Blake', initials: 'NB', time: '5h', place: 'Corner Store', score: '8.4', caption: 'Some days, the simple things win.', photo: null, likes: 6, comments: 0, avatar: 'lavender' },
  { id: 'eli-diet', bev: 'diet', user: 'Eli Brooks', initials: 'EB', time: '6h', place: 'At home', score: '8.1', caption: 'An ice-cold classic.', photo: null, likes: 9, comments: 1, avatar: 'sand' },
];

const screens = [
  { id: 'feed', label: 'Feed', icon: 'home' },
  { id: 'lists', label: 'Lists', icon: 'list' },
  { id: 'discover', label: 'Discover', icon: 'search' },
  { id: 'map', label: 'Map', icon: 'pin' },
  { id: 'profile', label: 'Profile', icon: 'user' },
];
const venues = [
  { id: 'sunday', name: 'Sunday Coffee', kind: 'Coffee shop', bev: 'oat', x: 31, y: 39, detail: 'Maya and 3 friends Bev’d here' },
  { id: 'greenhouse', name: 'Greenhouse', kind: 'Tea & coffee', bev: 'matcha', x: 69, y: 54, detail: 'Theo and 2 friends Bev’d here' },
  { id: 'corner', name: 'Corner Store', kind: 'Neighborhood store', bev: 'topo', x: 43, y: 73, detail: 'Nina Bev’d here' },
];

const iconPaths = {
  shelves: '<path d="M3 10h18M3 20h18M5 10V4h4v6m4 0V2h5v8M7 20v-6h5v6m3 0v-5h4v5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Zm-11 11L22 2"/>',
  rewind: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  walk: '<circle cx="14" cy="4" r="2"/><path d="m4 13 3-4 5-1 4 5 4 1M12 8l-2 7 5 3 1 4M9 15l-1 4-4 3"/>',
  locate: '<path d="M12 1v4m0 14v4M1 12h4m14 0h4"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/>',
  route: '<path d="m2 5 7-2 6 2 7-2v16l-7 2-6-2-7 2ZM9 3v16m6-14v16"/>',
  cards: '<rect x="7" y="5" width="14" height="16" rx="3"/><path d="M16 2H6a3 3 0 0 0-3 3v11"/>',
  drop: '<path d="M12 2C10 5 4.5 10 4.5 14a7.5 7.5 0 1 0 15 0C19.5 10 14 5 12 2Z"/><path d="M8 14a4 4 0 0 0 4 4"/>',
  wave: '<path d="M2 7v13h20M3 14l5-5 4 4 8-9m-5 0h5v5"/>',
  picture: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 19 5-5 3 3 5-6 4 4"/>',
  sticker: '<path d="M6 3h12a3 3 0 0 1 3 3v8l-7 7H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM14 21v-4a3 3 0 0 1 3-3h4M8 9h.1m5.9 0h.1m-6 3q2 3 5 1"/>',
  filter: '<circle cx="8" cy="14" r="6"/><circle cx="16" cy="14" r="6"/><circle cx="12" cy="7" r="6"/>',
  trophy: '<path d="M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-5 0h10"/>',
  star: '<path d="m12 2 3.1 6.4 7 1-5 5 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5-5 7-1Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  sliders: '<path d="M4 4v6m0 4v6M12 4v11m0 4v1M20 4v2m0 4v10M2 10h4v4H2zM10 15h4v4h-4zM18 6h4v4h-4z"/>',
  dial: '<path d="M2 17a10 10 0 1 1 20 0M12 4v3M5 7l2 2M19 7l-2 2M12 16l3-6"/><circle cx="12" cy="16" r="2"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M3 6l9 7 9-7"/>',
  flip: '<path d="m8 4-4 4 4 4M4 8h12a5 5 0 0 1 5 5M16 20l4-4-4-4m4 4H8a5 5 0 0 1-5-5"/>',
  junction: '<circle cx="5" cy="18" r="2.3"/><circle cx="19" cy="6" r="2.3"/><circle cx="19" cy="18" r="2.3"/><path d="M7.5 18H17M9 18l4-9q1-3 4-3"/>',
  flower: '<path d="M12 5a3 3 0 1 1 5 3 3 3 0 1 1 0 6 3 3 0 1 1-5 4 3 3 0 1 1-5-4 3 3 0 1 1 0-6 3 3 0 1 1 5-3Z"/><circle cx="12" cy="11.5" r="3"/>',
  vote: '<path d="m6 5 4 4 8-7M5 11l-3 5v5h20v-5l-3-5M2 16h20M8 13h8"/>',
  external: '<path d="M14 3h7v7m-1-6L9 15M10 5H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01" stroke-width="3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="m12 21-8.4-8.5a5.5 5.5 0 0 1 7.8-7.8l.6.7.6-.7a5.5 5.5 0 0 1 7.8 7.8Z"/>',
  comment: '<path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-4.5a9 9 0 1 1 16.6-5Z"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6 6-6-6 6-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  compare: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  cup: '<path d="M5 8h12v8a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5ZM17 9h2a3 3 0 0 1 0 6h-2M8 2v2m6-2v2"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 21h4"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  book: '<path d="M3 4h6a4 4 0 0 1 3 2 4 4 0 0 1 3-2h6v16h-6a4 4 0 0 0-3 2 4 4 0 0 0-3-2H3ZM12 6v16"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18M8 15h2m4 0h2m-8 3h2"/>',
  shuffle: '<path d="M3 7h3c4 0 8 10 12 10h3m-4-4 4 4-4 4M3 17h3c1 0 3-2 4-4m4-2c1-2 3-4 4-4h3m-4-4 4 4-4 4"/>',
  chart: '<path d="M4 3v18h17M8 16V9m5 7V5m5 11v-4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m3 3a5 5 0 0 1 3 4v2"/>',
};

const state = {
  saved: new Set(['poppi', 'horchata']), likes: new Set(), posts: [], comments: {},
  ranking: {}, views: {}, shortlist: [], sheet: null, toastTimer: null,
  route: null, focusReturn: null,
};
function view(id) {
  return state.views[id] ||= { list: 'bevd', category: 'All', query: '', feed: 'following', focus: 0, venue: 'sunday', profile: 'top', shelf: 'favorites', orbit: 'oat', day: '15', flight: 0, flightPick: null, mood: 'comfort', room: 'coffee', edition: -1, arrangement: 0 };
}
function isLatest(d) { return d?.batch === 4; }
function isAppStudy(d) { return d?.batch === 5; }
function isFusion(d) { return Boolean(d?.mix); }
function isAppFusion(d) { return isAppStudy(d) && isFusion(d); }
function isStudy(d) { return d?.batch >= 2; }
function usesDrinkMarks(d) { return isFusion(d) || isLatest(d) || isAppStudy(d); }
function bev(id) { return gatherCatalog.find(item => item.id === id) || bevs[0]; }
function catalog(d) { return d.id === 'gather' ? gatherCatalog : bevs; }
// A save or post from Gather travels with the viewer, even to the smaller catalogs.
function savedBevs() { return gatherCatalog.filter(item => state.saved.has(item.id)); }
function allPosts() { return [...state.posts, ...seedPosts]; }
const initiallyRanked = new Set(['oat', 'matcha', 'topo', 'diet', 'orange', 'coldBrew']);
function rankedCount() { return 48 + Object.keys(state.ranking).filter(id => !initiallyRanked.has(id)).length; }
function rankedBevs() { return gatherCatalog.filter(item => initiallyRanked.has(item.id) || state.ranking[item.id]).sort((a, b) => Number(state.ranking[b.id]?.score || b.score) - Number(state.ranking[a.id]?.score || a.score)); }
function postTime(post) { return post.time === 'Just now' ? post.time : `${post.time} ago`; }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
function icon(name, className = '') { return `<svg class="icon ${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] || iconPaths.cup}</svg>`; }
function art(item, className = '', src = assets[item.icon]) {
  if (!src) return icon('cup', 'bev-art ' + className);
  return `<img class="bev-art ${className}" src="${src}" alt="${esc(item.name)} icon" draggable="false">`;
}
function avatar(post, big = false) { return `<span class="avatar ${post.avatar || 'sage'} ${big ? 'avatar-big' : ''}" aria-hidden="true">${esc(post.initials)}</span>`; }
function score(value, className = '') { return `<span class="score ${className}" aria-label="Score ${esc(value)} out of 10">${esc(value)}</span>`; }
function action(name, content, label, attrs = '', cls = '') { return `<button type="button" class="${cls}" data-action="${name}" aria-label="${esc(label)}" ${attrs}>${content}</button>`; }
function iconButton(name, symbol, label, attrs = '', cls = '') { return action(name, icon(symbol), label, attrs, `icon-button ${cls}`); }
function samplePost(id) { return allPosts().find(item => item.id === id) || fusionNotes.find(item => item.id === id) || seedPosts[0]; }
