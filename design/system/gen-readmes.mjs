// Writes project/components/<Name>/README.md (guidelines; first sentence = the summary).
import fs from 'fs';
import path from 'path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);

const R = {
  Wordmark: `The bevi logo: lowercase letters in \`primary\` with the i's dot drawn as two \`fizz\` bubbles.

- Provide: \`height\` (28 in headers, the only in-app size), \`tone\` = \`brand\` (default), \`inverse\` (on \`tasteCard\` or a photo) or \`mono\` (inherits \`currentColor\`).
- It is outlined SVG, so it never depends on Fredoka loading. Never retype "bevi" in a font to stand in for it.
- Do: sit it at the header's left on the 16pt gutter (the Feed). Don't: recolour the bubbles, add a tagline beside it in the header, or set it in Beli's teal or a serif.`,
  Icon: `Lucide outline icons, the 60 the app uses, including one per drink category.

- Provide: \`name\` (see \`Bevi.iconNames\`), \`size\` (28 for header and action rows, 24 in profile rows and stat cards, 16 inline in meta lines), \`strokeWidth\` (1.6–1.75 at 24–28, 2 at 16), \`filled\` for a saved bookmark or a liked heart.
- Colour comes from CSS \`color\`: \`text\` by default, \`primary\` for an active or saved state, \`textSecondary\` for chevrons and recents.
- Category icons: use \`Bevi.categories\` rather than picking icons by hand so every screen agrees.`,
  BevArt: `Placeholder drink cutouts for mockups, standing in for catalog photos until Arjun's background-removal pipeline delivers real ones.

- Provide: \`kind\` (can, slimCan, bottle, waterBottle, boba, icedCup, mug, wine, pint, carton), \`color\` (the product's body or liquid colour) and \`accent\` (label, band or straw).
- Pass it as \`art\` to BevImage or FeaturedCard instead of rendering it bare.
- Don't ship it in the app, and don't draw brand logos onto it: real Bevs always have a real photo (vision §2).`,
  BevImage: `The Bev's square tile: a transparent cutout centred with 8% padding on a soft tint of \`input\`, rounded by \`radius-photo\`.

- Set \`cutout\` to show the drink directly on a shelf, chart or drink label. Omit the inset and glow, keeping the same accessible name and processing states.

- Provide: \`src\` (cutout URL) or \`art\` (BevArt props), \`alt\` (the Bev's name), \`size\`: 40, 56 (search rows), 96 (compare cards), 155 (feed photo strips, the gut check, Bev detail).
- \`status="processing"\` shows the raw photo under a shimmer while background removal runs; \`loading\` is the skeleton.
- Don't crop the product or put it on a photo background: the tile is the Bev's icon everywhere.`,
  ScoreBubble: `Beli's score mark: a \`surface\` circle with a 2pt \`border\` ring and the score in bold, coloured by its bucket band.

- Provide: \`score\` (0–10; shown to one decimal), \`size\` 40 (rows, posts), 56 (Bev detail, ranking result) or 72 (the ranking note step, where the score is revealed the moment placement finishes).
- No count on the bubble: a badge read like a vote tally. A Bev's rating count is words in a meta line instead (BevRow's \`count\`, the Bev detail tile's "5k ratings").
- \`variant="predicted"\` = dotted ring and "~" prefix (Recommended, "You'd rate it"); \`locked\` = lock icon, no number (prediction confidence < 0.25, or fewer than 3 rankings).
- Bands: ≥ 7 \`scoreHigh\`, ≥ 4 \`scoreMid\`, else \`scoreLow\`. The number always shows, so colour is never the only signal.`,
  PriceTier: `The price tier as Beli prints it in a meta line: the active count of "$" only, with "~" when Bevi estimated it.

- Provide: \`tier\` 1–4, \`estimated\`.
- It inherits the line's size and colour; it reads "about $$, estimated" to screen readers.
- **Never on rows or posts**, estimated or not (D-06): a price on every row was too much information. It shows on Bev detail, the gut-check card and featured cards. The create-Bev wizard picks a tier with \`PriceTierPicker\`.`,
  Avatar: `A circle with two initials in \`textSecondary\` on \`avatarFill\`, or the person's photo.

- Provide: \`name\` (initials come from the first two words), \`src\` optional, \`size\` 24 (a comment inline on a post, the "Bev'd it too" pair), 32 (tab bar, the comments sheet), 44 (people rows and feed posts), 60, 100 (profile hero, initials 40pt light).
- \`ring\` adds a \`surface\` outline for overlapping stacks.
- The photo is the person's own upload (AvatarPicker); without one, the initials. The same circle, photo or initials, appears everywhere the person does: posts, comments, people rows, the points ranking, people search, the tab bar.`,
  AvatarPicker: `Your own photo where it can be changed: Edit profile and the onboarding profile step. An Avatar 100 (the photo, or your initials) over a \`primary\` text button, "Add a photo" with no photo and "Change photo" with one, plus "Remove" in \`textSecondary\`.

- Provide: \`name\`, \`src\`, \`onChange\` (opens the photo picker: on the web the file input, which on an iPhone offers the camera or the library), \`onRemove\`, \`busy\` (a spinner over the circle while the picture uploads; both buttons disabled), \`error\` (a \`scoreLow\` caption: "Couldn't upload your photo. Try another one.").
- A chosen photo is saved as soon as it uploads, with no Save step: the circle shows the new picture at once and it appears everywhere the person's Avatar does. Removing goes back to initials.
- A picked photo goes through the PhotoCropper first, so the person chooses what the circle shows. What is uploaded is that square, resized to 512pt and re-encoded as JPEG (EXIF dropped), the same path as Bev photos at 1600pt.`,
  PhotoCropper: `The step between picking a profile photo and uploading it: the whole screen, "Move and scale" over the photo, with the circle the Avatar will show cut out of a \`photoScrim\`, then "Use photo" and "Cancel".

- Provide: \`src\` and the photo's \`width\` and \`height\` in pixels (upright, as decoded), \`onDone\` (gets the framed square in the photo's own pixels: \`x\`, \`y\`, \`size\`), \`onCancel\`.
- It opens with the photo just filling the circle, centred. Drag to move it, pinch to zoom, up to 4 times (\`CROP_MAX_ZOOM\`); in this web reference the wheel zooms. A double tap zooms to 2 times, and back to the start. The photo always covers the circle, so there is never an empty edge inside it: it stops at its own edges and cannot be zoomed out past "fills the circle".
- The stage is a full-width square on \`input\`; the circle is inset by the 16pt gutter and ringed 2pt in \`onDeep\`. Outside the circle the photo stays visible under the scrim, so it is clear what is being left out.
- With VoiceOver the photo is one adjustable element: swipe up and down to zoom. Moving it needs the drag.
- One \`primary\` Button, "Use photo", over a \`ghost\` "Cancel". Cancel uploads nothing and leaves the current photo as it was. After "Use photo" this step closes and the AvatarPicker shows its uploading spinner.
- It comes up over the Edit profile sheet and over the onboarding profile step. Don't use it for Bev photos: a Bev's tile is not a crop of a photo.`,
  AvatarStack: `Overlapping avatars for "Friends who've had it" on Bev detail and "Bev'd it too" on a FeedPost, with a "+N" chip past \`max\`.

- Provide: \`people\` ({ name, src? }), \`size\` (32 on Bev detail, 24 on a post), \`max\` (4; a post shows 2).
- Pair it with a text line naming the first friends; the stack alone says nothing a screen reader can use beyond the names.`,
  Pill: `The 30pt rounded pill: \`filled\` (\`primary\`) for actions, \`outlined\` for options and toggles.

- Provide: \`variant\`, children (the label, sentence case), optional \`icon\` (leading) or \`iconRight\` (a chevron for menus), \`active\` for a selected outlined pill (turns \`primaryTint\`).
- Uses: "Snap it", "Find people", Follow (filled) / Following (outlined), "Too close to call", Rank it and Want to Try on Bev detail.
- Its hit area extends to 44pt; keep 10–12pt between pills in a row.`,
  Button: `Rectangular buttons: \`outlined\` 36pt with \`radius-button\` for the profile row, \`primary\` 52pt for one main action per screen.

- Provide: \`variant\` (outlined, primary, ghost), \`size\` (md 36, lg 52), children, optional \`icon\`, \`block\` for full width, \`loading\` (spinner, disabled).
- At most one \`primary\` button per screen. Use Pills for the short actions inside content.`,
  IconButton: `A bare 28pt outline icon with a 44pt target, or the grey 32pt close circle.

- Provide: \`icon\`, \`label\` (required: it is the accessible name), \`variant\` (plain or filled), optional \`badge\` count.
- The \`badge\` is \`onDeep\` 11pt bold on \`badgeRed\` (5.2:1) and shows nothing at 0. It is not read out, so the \`label\` says the number as well: "Notifications, 3 unread".
- Header icons sit 20pt apart; the close circle is the ranking flow's and the create-Bev wizard's dismiss.
- A press gives way a little (scale 0.98, opacity 0.7 over \`fast\`), like every tappable row and card.`,
  LikeButton: `The post's like control, Instagram's heart: a 28pt \`heart\`, outline in \`text\` until liked, then filled \`primary\`, with the like count beside it.

- Provide: \`liked\`, \`count\` (printed like other counts: "12", "5k"; hidden at 0), \`onClick\` to toggle.
- Accessible name "Like" or "Unlike", plus the count when there is one ("Unlike, 12 likes"), and \`aria-pressed\`. The target is at least 44pt; the count sits inside it.
- A press pops the heart to 1.2× and back in \`fast\` (150ms), transform only; Reduce Motion drops the pop.
- The count stays \`text\`: only the heart turns grape, like the saved bookmark.
- It lives in FeedPost's action row. Liking by double-tap and its burst belong to FeedPost.`,
  CommentButton: `The post's comment control, Instagram's speech bubble, right after the heart: a 28pt \`message-circle\` outline in \`text\` with the comment count beside it.

- Provide: \`count\` (all comments on the post, printed like other counts: "3", "5k"; hidden at 0), \`onClick\` to open the comments sheet.
- Accessible name "Comment", plus the count when there is one ("Comment, 3 comments"). The target is at least 44pt; the count sits inside it.
- It has no on state and never turns grape: commenting is not a value you earned, and the heart stays the only grape icon in the row.
- No likes on comments.`,
  FilterPill: `Outlined pill that opens the filter sheet; it shows a \`primary\` count badge and turns \`primaryTint\` while filters are on.

- Provide: \`count\` (active filters), optional \`label\` with \`chevron\` for single-facet pills (Reaction, Price, Category; "Reaction" is the gut-check answer, never called a bucket in the UI), \`icon={null}\` to drop the filter glyph.
- Sits first in the list filter row, followed by the SortToggle line.`,
  SortToggle: `"↓↑ Score" in \`primary\` with a search icon at the right edge: the sort line above every list.

- Provide: \`label\` (Score, Recent, Name), \`onClick\` to cycle (required: a list with one order has no SortToggle), \`onSearch\` to show the search icon (omit it and there is no icon).`,
  SearchBar: `Search input in two forms: \`filled\` (grey 36pt bar at the top of the Feed and of People) and \`outlined\` (48pt field on Add Bev).

- Provide: \`placeholder\` that names what can be found ("Search a Bev or a person", "Search people"), \`value\`/\`onChange\`, \`id\`, and \`onFocus\` where focusing changes the screen.
- A clear button appears once there is text. Debounce queries 250ms.`,
  TextField: `Labelled 48pt text field for onboarding, settings and the create-Bev wizard.

- Provide: \`label\`, \`value\` or \`defaultValue\`, optional \`prefix\` ("@" for handles), \`hint\`, \`error\` (replaces the hint, turns the outline \`scoreLow\`).
- Errors say what to do: "That handle is taken." not "Invalid input".
- **A field never moves while someone types in the form.** A hint that comes and goes with what is typed (the create-Bev wizard's "1 Bev like this is already on Bevi." under Name) gets \`reserveHint\`: the hint line keeps its 18pt when it is empty, so the fields below stay where they are. Leave it off for a hint that is always there or an error that only shows on submit.`,
  PriceTierPicker: `Four tappable "$" cells plus "Not sure, estimate it", for step 2 of the create-Bev wizard.

- Provide: \`value\` 1–4 or null, \`estimated\`, \`onChange(tier, estimated)\`. Choosing "estimate" sends \`priceTier: null, priceEstimated: true\`.`,
  PickTile: `One category in onboarding's "What are your go-tos?" step: a Bev's art over the category's label, in a three-column grid. Tap up to three, favorite first; the order they were tapped in is the ranking, and each picked tile shows its number.

- Provide: \`label\` (the category's label from \`Bevi.categories\`), \`src\` or \`art\` (the category's most-rated starter Bev, as BevImage takes it; the category's own BevArt when it has none), \`rank\` (1, 2 or 3 once picked), \`disabled\`, \`onClick\`.
- The grid: three equal columns on the 16pt gutter, 12pt apart, each row as tall as its tallest tile. A tile is BevImage 56 over the label in \`body\` at weight 600, centred, at most two lines, on \`surface\` with a 1pt \`border\` and \`radius-card\`. Offer every category the person can see except Other, in catalog order; never the alcoholic three to an under-21.
- **Picked:** \`primaryTint\` with a 2pt \`primary\` rim, and the number in a 26pt \`primary\` badge (\`onPrimary\` text, tabular) at the top right. The number carries the order, so the state never rests on colour, and the accessible name says it too: "Coffee, your number 1 pick", with \`aria-pressed\`.
- Tapping a picked tile drops it, and the later picks move up one: the badges renumber, nothing else moves.
- **Dimmed** (\`disabled\`, once three are picked): the unpicked tiles' art fades to 35% and their label goes \`textSecondary\`. A tap does nothing, and the accessible name says why ("Wine. You've picked 3 already"). The line under the grid says what to do instead: "That's your 3. Tap one to swap it out."
- Motion: the tile gives way under a press (Press), and the badge pops in when a tap picks it (Change, \`base\`). Reduce Motion drops the pop and the scale; the badge just appears.`,
  Header: `The 44pt screen header: the wordmark or a 20pt bold title on the left, 28pt icons on the right; Lists centres a caps title instead.

- Provide: \`wordmark\` or \`title\`, \`centered\` for Lists ("LISTS"), \`actions\` ([{ icon, label, badge?, onClick, variant? }]), \`onBack\` for pushed screens (People, Notifications, Bev detail).
- A tab's own screen names itself with a plain title and has nothing to close: "Add a Bev", "Map".
- The Feed's header carries the bell, then Find people. The bell's \`badge\` is the unread count, and its label says the count too. No calendar.`,
  SectionHeader: `Caps section label ("FEATURED BEVS", "YOUR FEED") with an optional "See all" link in \`primary\`.

- Provide: \`title\` (written in sentence case; it renders uppercase), \`action\` and \`onAction\`.
- The link's spoken name is the action, then the title ("See all featured bevs"). When the two don't read well together, pass \`actionLabel\` (the People board's "How points work").`,
  ListScopeDropdown: `Beli's "All ⌄": a 28pt bold label that opens a sheet to scope a list to one category.

- Provide: \`label\` ("All" or the category's label), \`onClick\` to open the Sheet.
- One per screen, above the tabs on Lists; the same scope serves all four tabs.`,
  SegmentedTabs: `Underline tabs with an animated 3pt bar.

- \`underline-text\` (Lists: Bev'd · Want to Try · For you · Top; the Feed: Your feed · Explore): 20pt labels that scroll sideways, bar in \`text\`.
- \`underline-icon\` (Profile: Activity · Taste Profile): equal halves, icon + 17pt label, with \`accent="text"\`; \`accent="primary"\` stays available for a grape bar.
- Provide: \`tabs\` ([{ id, label, icon? }]), \`value\`, \`onChange\`.
- "For you" is only the tab's label, so four fit across a phone. The list keeps its name, Recommended for you, wherever it is written out.`,
  TabBar: `The five-tab bar: Feed, Lists, Add Bev (a raised \`primary\` circle with a plus), Map, Profile (the user's 32pt Avatar).

- Provide: \`active\` (\`feed\`, \`lists\`, \`add\`, \`map\`, \`profile\`), \`user\` (for the avatar), \`onChange\`, \`safeArea\` (adds the 34pt home-indicator inset).
- Icons are 28pt outlines in \`text\` (stroke 1.5); labels 10pt. The current tab turns \`primary\`: its icon (stroke 2) and its label (bold). On Profile the Avatar takes a \`primary\` ring instead (a 2pt \`surface\` gap, then 1.5pt \`primary\`).
- Add Bev is a 46pt \`primary\` circle with a 26pt plus in \`onPrimary\`. Its bottom edge lines up with the other icons' 32pt box, so it rises 14pt above them and crosses the bar's top hairline; a 4pt \`surface\` ring separates the two. No shadow and no blur: the ring is the whole effect.
- The bar paints above the screen's content, so nothing clips the raised circle.`,
  BevRow: `The list row, about 94pt: an optional 56pt image, the name (optionally numbered) and one secondary line (category icon, then "Category · Brand"), a ScoreBubble, and a foot with the meta line on the left and Rank it and Want to Try on the right.

- Provide: \`bev\`, \`number\` (Bev'd and Top), \`score\` (\`scoreVariant="predicted"\` on For you), \`meta\` ("Ranked Oct 3", "Saved from @arjun", a recommendation reason), \`count\`, \`saved\`, \`onRank\`, \`onSave\`.
- **The foot sits directly under the category line**, from the text column's left edge to the row's right edge: beside the picture when there is one, across the row when there isn't. Its line is 32pt; the action buttons keep their 44pt targets and overlap it by 6pt above and below. This is what took the row from 126pt to 94pt, with the same content.
- The meta line is \`meta\` when the row has one. Only a row with no meta of its own (search results, Popular on Bevi) prints the rating count there instead: "1 rating", "362 ratings", "5k ratings", even under a locked bubble, and nothing at 0. Top, Want to Try and For you rows keep just their own meta.
- No image by default, as in the reference; \`showImage\` adds a 56pt BevImage for search results, "Did you mean…", Popular on Bevi and Top. The picture opens the Bev too, but the name is the one button a screen reader meets.
- **One secondary line, no price.** "Soda · Coca-Cola" after the category icon; just the category when there's no brand. The flavour joins the brand ("LaCroix · Pamplemousse") unless it is "Original". The price tier stays off rows (D-06).
- One list sorted by score: buckets show through the bubble colour, not as sections.
- A press gives way a little (scale 0.98, opacity 0.7 over \`fast\`), and the bookmark pops when it is toggled, like the heart.`,
  FeedPost: `A ranking in the Feed and on Profile › Activity: "**Arjun** Bev'd **Horchata**" beside an Avatar 44, with a ScoreBubble, personal photos with a small drink icon in the corner, the note below, who else Bev'd it, and the actions.

- Provide: \`actor\` (or \`you\` for "You"), \`bev\`, \`score\`, \`note\`, \`time\` ("5 hours ago", "Wednesday"), \`saved\`, \`liked\`, \`likeCount\`, \`comments\`, \`commentCount\`, \`alsoBevdBy\`, \`alsoBevdCount\`, \`onLike\`, \`onComment\`, \`onRank\`, \`onSave\`, \`onOpen\`, and in Explore \`following\` and \`onFollow\`, and on other people's posts \`onMore\` and \`moreLabel\`.
- **Head.** Avatar 44, then the sentence in \`heading\` (17pt) with the names bold and the verb regular, and under it one meta line: the category icon, the brand (the category's name when there's no brand) and the time, "Starbucks · 2 days ago". No price on a post (D-06).
- **Rating and icon.** A 40pt ScoreBubble sits under the meta line. With personal photos, the 40pt catalog icon moves into a badge in the lower-right corner of the photo: \`surface\` background, \`border\` outline, \`radius-card\`, \`space-xs\` padding and \`space-sm\` inset. Its target remains at least 44pt and opens the drink. With no photos, the icon sits beside the score. If no icon exists, use category art. Long names and large text keep room to wrap.
- **Body.** Personal photos only: full-width 4:3 frames, rounded by \`radius-photo\`, with horizontal scrolling for multiple photos. Render the real scene with cover fit, without illustration padding or label lettering. The note follows in \`bodyLarge\`; without photos it follows the header. Show the Bevi score comparison beneath the note when available. More than about four lines truncates with See more. A post with no photo keeps its icon and text; do not repeat the large catalog icon.
- **"Bev'd it too."** People the viewer follows who ranked this Bev as well (never the author, never the viewer): the first two as Avatars 24 and bold first names, "**Arjun** and **Priya** Bev'd it too", "**Arjun** Bev'd it too", "**Arjun**, **Priya** and 3 others Bev'd it too". Nothing shows when \`alsoBevdBy\` is empty.
- **Action row.** On the left what you say to your friend, the LikeButton and the CommentButton; on the right what you do for yourself, Rank it and Want to Try. Each shows only with its handler: no \`onLike\` means no heart and no double-tap, no \`onComment\` no comment icon, and likewise Rank it and Want to Try. With no handler at all there is no row.
- **The plain post** is a read-only ranking by someone you don't follow (Explore, and a stranger's Profile › Activity): head, body and the "Bev'd it too" line, with no heart, no counts, no comments and no Rank it or Want to Try. With no handler at all it has no action row, so it is shorter than a feed post and ends at its body (or the "Bev'd it too" line); in Explore the Follow pill gives it a row again. Tapping the picture opens the Bev. Likes and comments stay between followers (D-15).
- **In Explore the plain post carries the author's Follow pill** (\`onFollow\`), UserRow's pill: filled \`primary\` "Follow", outlined "Following" once tapped, its accessible name "Follow" plus the author's name. It leads the action row, where the heart sits on a feed post, and pops when it is toggled.
- **More actions.** \`onMore\` adds an ellipsis IconButton (\`ellipsis\`, 44pt target) at the end of the head. Other people's posts offer Report post and Block account; your posts offer Add photos or Edit photos, the caption action, and Delete post. Its accessible name is \`moreLabel\`, which says whose post it is.
- **Photo editor.** The owner's photo sheet shows each current photo with a Remove action and optional library/camera slots, up to three photos in total. Existing photos stay unless removed. Save photos applies the selection to this post; Cancel discards it. Keep previews and errors on a failed save, disable changes while saving, and require a fresh edit when the post changed elsewhere. Photos are optional and never gated by the Bev's icon. Each regular ranking and re-ranking is its own post; the onboarding quiz stays private.
- Saving a Bev is not a post; the filled bookmark shows you already have it saved.
- **Double-tap anywhere on the post outside the picture to like it**, Instagram-style. It only ever likes, never unlikes (the heart does that), and it is never the only way to like. A single tap on the picture still opens the Bev, so the picture ignores double-taps. The post sets \`touch-action: manipulation\` so Safari doesn't zoom on a double-tap.
- The burst: a 88pt filled \`primary\` heart grows over the picture (the post's centre when there is none), holds and fades within 800ms, transform and opacity only. Reduce Motion: a plain fade. It plays on every like by double-tap, even when the post was already liked.
- **Comments sit under the action row**, as on Instagram: the post reads first, the row of actions closes it, and the conversation follows. With 7 or fewer comments the post shows every one inline, oldest first, each as its author's Avatar 24 then "**handle** text" in \`body\` (\`comments\` is the contract's first seven). Above 7 it collapses to a single "View all N comments" line in \`textSecondary\`, with no preview, so a busy post stays one line taller, not seven. That line and the CommentButton both open the CommentsSheet.
- Alcoholic Bevs from friends render without the Rank action for under-21 viewers.`,
  FeaturedCard: `164pt square photo card for the Featured carousel: image, a \`photoScrim\` gradient, white 20pt title and 15pt subtitle.

- Provide: \`title\`, \`subtitle\` (category + "$" for a Bev, "You've had 3 of 10" for a list), \`src\` or \`art\` with a \`tint\` backdrop.
- Carousel gap 16pt under a SectionHeader with "See all".
- Not on the Feed since M-05: Bev of the day and Bev of the week (BevOfCard) took its slot under the search bar.`,
  BevOfCard: `Bev of the day or Bev of the week, a pair side by side under the Feed's search bar: a caps label, the Bev's square tile, its name and the score it won with. Just the Bev, never a post.

- Provide: \`period\` ("day" or "week"), \`bev\`, \`score\` (the Bayesian score it won with, set even when the Bev has a single rating), \`date\`, \`onClick\` (opens the Bev).
- The winner is the best Bayesian score among Bevs ranked that New York day or ISO week. When nobody ranked anything in the current period it is the latest period's winner, and \`date\` says which: "Oct 17", "Week of Oct 12". The current period shows no date.
- The pair splits the row between the gutters, with a 16pt gap; each card is half and its tile follows that width, so it fits any phone. No winner for either period: leave the row out. Only one: it keeps half the row, on the left.
- **The same Bev for both:** still two cards, one per period, each with its own label and date. Never one merged card: a lone card on the left reads as if the other winner were missing.
- The whole card is one button: "Bev of the day: Horchata, 8.9" (with the date when there is one). The name wraps to two lines.`,
  ProfileListRow: `The profile's 44pt link rows: Want to Try and Recommended for you.

- Provide: \`icon\` (bookmark with \`iconFilled\`, heart), \`label\`, \`count\` (omit on Recommended), \`onClick\` (deep-links to that tab of Lists).
- Recommended is always shown, even at zero ranked.
- There is no Bev'd row: the Bev'd count in the profile's counts row opens that list, so the number is said once.`,
  StatCard: `Profile stat card (181×84, \`radius-stat\`): a \`primary\` icon, a label over a \`primary\` value.

- Provide: \`icon\` (trophy, flame), \`label\` ("Rank on Bevi", "Current streak"), \`value\` ("#12", "4 days"). Two per row, 10pt apart.
- New users: "Unranked" and "Rank today to start".
- On the profile they sit directly under the buttons, above the list rows: they are what the person earned.`,
  ProgressStrip: `Bev'd's progress line under the filter row: "Soda · 4 of 61 tried · 6%" over a 4pt bar, a chevron, and a tap that opens the CollectionSheet.

- Provide: \`label\` (the scoped category, or "All Bevs"), \`ranked\` and \`total\` from \`stats.getCategoryProgress()\` (all categories summed for "All Bevs"), \`onClick\`.
- The percentage rounds **down** and never reads a misleading 0%: "<1%" once anything is tried, "0%" when nothing is. An empty category drops the percentage.
- The bar is \`input\` with a \`primary\` fill, because it is a share you earned (the README's rule for grape). It is decorative; the line and the spoken label carry the number ("Soda, 4 of 61 tried, 6 percent. Show your collection").
- While the numbers load, a one-line Skeleton holds the strip's place; if they fail, the strip is left out rather than showing a wrong count.`,
  ProgressBar: `A 4pt progress track in \`input\` with a \`primary\` fill: a share you earned. Used by the ProgressStrip, the CollectionSheet and the TasteBar.

- Provide: \`value\` 0–1 (clamped), \`tone\` ("primary" by default; "scoreHigh", "scoreMid" or "scoreLow" fill it in a score band, which only the TasteBar does).
- Decorative and hidden from screen readers: the text beside it always says the number.`,
  TasteBar: `One category of a Taste Profile: its icon and label, "8.1 · 9 ranked" on the right and a 4pt bar under it filled to the average score out of 10.

- Provide: \`categoryId\` (icon and label come from \`Bevi.categories\`), \`mean\` (0–10, the user's average score there), \`rankingCount\`.
- The score and the bar take the score band's colour (7 and up \`scoreHigh\`, 4 and up \`scoreMid\`, else \`scoreLow\`); " · 9 ranked" stays \`textSecondary\`. The number always shows, so colour is never the only signal.
- Not a button: a 44pt row that a screen reader hears as one sentence, "Coffee, average 8.1, 9 ranked".`,
  TasteProfile: `The Taste Profile tab's block (Profile, next to Activity): an optional one-line read-out over a TasteBar per category, high to low, on the 16pt gutter.

- Provide: \`rows\` (\`{ categoryId, mean, rankingCount }\`, from \`stats.getTasteProfile(userId)\`, already sorted by mean, highest first) and \`readout\`. It neither sorts nor writes the read-out, so the app owns both; empty \`rows\` render nothing and the screen shows its EmptyState.
- Read-out rule (the ranking paper's Taste Profile definition): "You prefer coffee and boba over soda" (or "Matt prefers…") appears only when both categories have 3 or more rankings and their means differ by at least 1. Without such a pair the line is left out.
- Categories the user hasn't ranked are not in \`rows\`; the alcoholic three never reach an under-21 viewer, or a viewer looking at an under-21 profile.
- Loading is a Skeleton, a failed load is an ErrorState with retry, and a user with no rankings gets "No taste profile yet" (their own) or "Their taste profile will show up here."`,
  CollectionSheet: `"Your collection": a 90% Sheet with every category the viewer can see, in catalog order, each with its icon, "9 of 40" and the same 4pt bar.

- Provide: \`rows\` (\`{ categoryId, ranked, total }\`: the contract's \`CategoryProgress\`, from \`stats.getCategoryProgress()\`), \`onSelect\` (called with the \`categoryId\`), \`onClose\`. Categories with nothing in them are left out; the alcoholic three never reach an under-21 viewer.
- The sheet opens on the overall line ("37 of 378 tried · 9%"). Catalog order stays put as you rank, so a bar never jumps rows.
- Tapping a row scopes Bev'd to that category and closes the sheet.`,
  UserRow: `A person row for People (search, suggestions and the points ranking) and for followers lists.

- Provide: \`user\` ({ name, handle }), \`meta\` ("84 Bevs", "212 pts"), optional \`rank\` and \`streak\`, \`following\` to show the Follow/Following pill, \`self\` to highlight your own row in \`primaryTint\`.
- \`context\` adds a third line in \`caption\` with a 14pt \`users\` icon: "Followed by Sam and Arjun", so following a suggested person is a decision with something behind it. The row is 72pt with it, 64pt without.
- Pin your own row at the bottom of the ranking when it's off screen.
- The pill pops when it is toggled, like the heart; the row itself gives way a little under a press.`,
  NotificationRow: `One line of the Notifications screen: who did it, what they did and how long ago, ending in the post's Bev or a Follow back pill.

- Provide: \`kind\` (follow, like or comment), \`actors\` (newest first), \`time\` as a short age ("2m", "3d", "2w"), and for a like or a comment the post's \`bev\`; a comment also takes its text in \`comment\`, quoted on up to two lines.
- Likes on one post share a row: pass the two latest people in \`actors\` and the total in \`actorCount\`, and it reads "priya, samo and 3 others liked your Diet Coke" beside a pair of 32pt avatars. Comments and follows are one row each.
- People are named by handle, in semibold; so is the Bev. The sentence is \`body\`, sentence case, with no full stop.
- \`unread\` tints the row \`primaryTint\` and adds a 6pt \`primary\` dot in the gutter. Colour is never the only signal: the spoken sentence starts with "Unread.", and unread rows sit under a "New" SectionHeader.
- A follow row ends in the pill: "Follow back" (filled) until you follow them, then "Following" (outlined). It pops when toggled, like every Follow pill.
- The row opens the post for a like, the post with its comments up for a comment, and the person's profile for a follow. The pill is its own target.`,
  BucketButton: `Gut-check choice in the ranking flow: a \`primary\` ring filled to a level, over its label. Loved is full, fine is half, disliked is empty, so the order reads without colour.

- Provide: \`bucket\` (loved, fine, disliked), \`selected\`, \`dimmed\`, \`onClick\`. Always show all three in one row of three equal columns on the 16pt gutter, under a centred "How was it?", worst to best from the left: disliked, fine, loved. The ring fills up along the row and "Loved it" sits on the right, where a scale's best end is expected.
- Labels are fixed: "Loved it", "It was okay", "Not for me", in \`body\` at weight 600, centred under the ring. The label always shows.
- The ring is 76pt with a 2.5pt \`primary\` border and a 4pt gap to the fill. One colour only: no score colours, no faces, no gradient, no shadow, and nothing blurred behind the row. It sits on plain \`surface\`.
- Chosen: a 26pt check badge (\`text\` on a 3pt \`surface\` gap) at the ring's top right. Pass \`dimmed\` to the other two: the ring drops to 35% and the label goes \`textSecondary\`.
- Motion: the ring presses to 94% and the badge scales in over \`fast\` (150ms). Reduce Motion shows the badge at once.
- Don't add a fourth option, colour the rings by bucket, or tint the label.`,
  CompareCard: `One side of "Which was better?": BevImage 96, the name at 20pt bold, the brand, and where the incumbent sits now.

- Provide: \`bev\`, \`isNew\` for the Bev being ranked (top card) or \`rankLabel\` ("#3 in Loved") for the incumbent (bottom card), \`selected\`, \`onClick\`.
- Below the pair: an outlined "Too close to call" Pill and an Undo text button. The card swap animates 250ms (cross-fade under reduced motion).`,
  ProgressDots: `Comparison progress for the ranking flow: one dot per possible comparison (\`maxComparisons(n)\`), the current one stretched.

- Provide: \`total\`, \`current\` (0-based). It can finish early: binary search often needs fewer steps.`,
  EmptyState: `Centred icon, title, one line of help and one action, for a list with nothing in it.

- Provide: \`icon\`, \`title\` that says what will appear ("Follow friends to see their Bevs"), \`body\`, \`action\` + \`onAction\` that fixes it ("Find people", "Add your first Bev").`,
  ErrorState: `Failure message with Retry, driven by \`BeviApi\` error codes.

- Provide: \`title\` and \`message\` that say what happened and what to do, \`icon\` (wifi-off for \`network\`), \`onRetry\`.
- No apologies, no codes in the copy.`,
  Switch: `An on/off switch for one setting: \`primary\` when on, \`borderStrong\` when off, with a \`surface\` knob.

- Provide: \`checked\`, \`onChange(checked)\`, and \`label\`, its accessible name (the row's label: "Likes").
- It sits at the end of a settings row whose label says what it controls. State is never colour alone: the knob moves, and it is announced as a switch, on or off.
- In the app it is the platform's own switch, tinted with these tokens.`,
  Skeleton: `Loading placeholder in the shape of the final layout; every list loads with this, never a bare spinner.

- Provide: \`variant\` (row, post, text, block, circle), and sizes for the plain shapes. The shimmer stops under reduced motion.
- \`row\` is the 94pt BevRow and \`post\` the FeedPost (an Avatar 44, then a 112pt tile beside two lines).
- The content that replaces it arrives: it rises 6pt and fades in over \`base\` (a plain fade under Reduce Motion).`,
  Sheet: `Bottom sheet with a handle, over a \`scrim\`; snaps to 40%, 60% or 90% of the screen.

- Provide: \`title\`, \`snap\`, \`onClose\`, optional \`onClosed\` and \`expand\`, children (option rows 48pt with 1pt dividers, a check in \`primary\` on the chosen one).
- **Dragging it.** The handle and the title are the grab area: the sheet follows the finger, and the scrim fades as it goes down. Letting go is judged by where the release was heading, not by where the finger lifted: a list flicked at that speed would coast so far, and the sheet goes to the resting place nearest to that point, closing once it is heading more than about a third of the way to the bottom edge. So a quick flick closes it however short, and a small slow drag goes back. It carries on at the finger's own speed and settles without a wobble; pulled above its top it only gives a little.
- **\`expand\`** gives it a second resting height, the whole screen below the status bar. It opens at \`snap\`; its top drags up to the whole screen and back; from the whole screen a quick swipe down closes it outright and a slower one stops at \`snap\`. It takes the whole screen by itself while the keyboard is up. What is pinned to its bottom (a composer) stays on the bottom edge of the screen at either height and all the way between them. For a sheet people stay in: the CommentsSheet. Option sheets do not expand.
- Uses: list scope, filters, re-rank, category picker, report a Bev, settings.
- \`onClosed\` fires once the sheet has finished closing, after its exit animation and, on a phone, once the modal is really gone. Anything that follows a close (leaving the screen, opening a screen or another modal) waits for it: doing it in the same tick as \`onClose\` pops or pushes a screen under a modal that is still presented.
- A sheet that opens over another goes inside it (the second modal presents from the first); never beside it.
- It fills its nearest positioned ancestor: render it inside the screen container.`,
  CommentsSheet: `The post's comments, Instagram-clean, in a Sheet titled "Comments" that opens at 60% of the screen, a little above the middle, and expands to the whole screen (Sheet's \`expand\`).

- **Getting in and out.** It opens at 60% with the post still in view above it. Drag its top up for the whole screen; swipe down to close. On a phone the thread moves the sheet too: a drag down while it shows its first comment, and a drag up while the sheet is at 60%. The composer stays on the bottom edge of the screen throughout, and the sheet takes the whole screen while the keyboard is up.

- Provide: \`comments\` (each \`author\`, \`body\`, \`time\`, \`mine\`), \`me\` (the composer's avatar), \`onPost\`, \`onDelete\`, \`onClose\`, optional \`onMore\`, \`error\` and children.
- **A sheet over this one.** Pass the More menu's sheet as children, so it sits inside the CommentsSheet and not beside it. On a phone every Sheet is a modal that presents from the nearest screen, and a second one beside the first is refused; one inside it presents from the first. Anything else that opens over a Sheet follows the same rule.
- Order: oldest at the top, newest just above the composer, like a chat, and the same order as the post's inline comments. \`comments.list\` returns newest first, so the app reverses each page and loads older ones as you scroll up.
- A comment: Avatar 32, the bold handle and a relative time in \`textSecondary\` ("2 hours ago"), then the text in \`body\`, wrapped. Your own comments end in a "Delete" text button (44pt target, \`textSecondary\`, removed after a confirm in the app). No likes on comments.
- **More actions.** With \`onMore\`, a comment that is not yours ends in an ellipsis IconButton (\`ellipsis\`, 24pt glyph, 44pt target) named "More actions, comment by @handle", which opens its menu (Report comment, Block account). Your own comments keep Delete and never show it. Without \`onMore\` no row has one.
- Empty: an EmptyState with \`message-circle\`, "No comments yet" and "Start the conversation."
- The composer is pinned to the bottom: your Avatar 32, a pill field "Add a comment…" (\`borderStrong\`, focus ring), and **Post** in \`primary\`, \`textSecondary\` and disabled while the field is empty. A comment is at most 280 characters: the remaining count appears beside Post from 20 left, and turns \`scoreLow\` and blocks Post below zero.
- When posting fails the draft stays and a \`scoreLow\` caption under the composer says why ("Couldn't post your comment. Check your connection and try again.", "… Wait a minute, then try again.").`,
  FindBevArt: `The Map tab's art: a round minimap, dark until walked, with a lit path from you to the nearest Bev.

- Provide: \`size\` (224 on the Map tab), \`title\` (its spoken description).
- One picture, not a live map: the ground is \`tasteCard\` with faint \`onDeep\` streets, the walked path is lit in \`onDeep\` mixed with a little \`primary\`, the route and its destination are \`primary\`, and you are the \`fizz\` dot with a heading triangle. The ground and the lit path are the fixed-dark pair, so it reads the same in both themes.
- It stands for Bev Maps (Find Bev): tap once, and it walks you to the closest open place that sells drinks. Don't animate it, don't put a score on it, and don't use it anywhere but the Map tab.`,
  MapCallout: `A venue's pin on the venue map (Beli's Recs callout): a white pill on \`elevation-floating\` with a 28pt grape circle holding the venue kind's glyph, the score in bold, and a 6pt tail pointing at the spot.

- Provide: \`score\` (the best Bayesian score of the Bevs the venue carries; the predicted score only when none of them has one), \`predicted\`, \`kind\` (\`chain\` = \`store\`, \`craft\` = \`coffee\`), \`selected\`, \`label\`.
- \`predicted\` = a dotted ring on the circle and a "~" before the number, as on ScoreBubble. No score at all = "–" in \`textSecondary\`.
- \`selected\` (the venue whose VenueSheet is open): raised 4pt, 1.15× larger, a \`primary\` rim, and above every other pin. It grows in \`fast\`; under Reduce Motion it just changes.
- The number stays \`text\`: a pin is about a place, so it never takes a score-band colour, and it always shows its number.
- The whole pin is at least 44 × 44. Its accessible name starts with the venue's name ("Yorkville Coffee Works, craft, score 8.8"); the markup itself never carries venue text.
- Pins overlap at every zoom and never cluster, as on Beli; the server caps how many come back per zoom.
- Reserved: a \`badge\` slot at the top right for ↗ trending and a bookmark (a Want to Try Bev is sold here), once the contract has them. No teardrops: "your score" pins went with the venue step (2026-10-19).
- **Parked (2026-11-11).** The venue map left the app with the navigation redesign, and no screen composes this component. It stays in the design system, and its code stays in the app unmounted, so the map can come back.`,
  MapFilterRow: `The filters over the map, one row that scrolls sideways: \`Filters N\`, \`Neighborhood ▾\`, \`Category ▾\`, \`Price ▾\`, \`Open now\` and \`Retailer ▾\`.

- Provide: \`count\` (facets that are on, for "Filters N"), each facet's picked label (\`neighborhood\`, \`category\`, \`price\`, \`retailer\`; '' for nothing), \`openNow\`, \`neighborhoods\` (false leaves the Neighborhood pill out), and a handler per pill.
- \`Filters N\` is the FilterPill with its label; it opens one 90% Sheet with every filter and "Reset filters".
- Each ▾ pill opens a multi-select Sheet (a check per picked option, "Any …" at the top to clear it). Its label becomes what is picked: "Coffee", "Coffee +2", "$, $$", "Chains", "Chains, Craft". Picking nothing means no filter.
- \`Open now\` toggles on the spot. It keeps only venues whose hours we could read and that are open; "Hours unknown" venues drop out while it is on.
- A pill that is on takes the selected look of an outlined Pill and the FilterPill (\`primaryTint\`, \`primary\` rim and text).
- Category offers the categories the viewer can see (never the alcoholic three under 21). Neighborhood is left out while the vocabulary is empty.
- Pills keep their 44pt targets inside the row: it pads 7pt above and below.
- **Parked (2026-11-11).** The venue map left the app with the navigation redesign, and no screen composes this component. It stays in the design system, and its code stays in the app unmounted, so the map can come back.`,
  MapControls: `The venue map's floating controls. Inline under a search bar: the filter row on top, and a round "open the full map" button over the \`View List\` pill at the bottom right. Full screen: \`List | Map\` with the close button on top, the filter row under them, and the round locate button over \`View List\`.

- Provide: \`expanded\`, \`mode\` (\`map\` or \`list\`) and \`onModeChange\`, \`onExpand\`, \`onClose\`, \`onLocate\`, \`located\` (the blue dot is up: the arrow turns \`primary\`), \`locating\`, \`onViewList\`, and the MapFilterRow as \`children\`.
- \`List | Map\` is a segmented control on a \`primary\` rim: the side that is on is filled \`primary\` with \`onPrimary\` text, the other reads \`primary\` on \`surface\`, as Beli fills its teal. No people button: friends' pins went with the venue step.
- \`View List\` is a 44pt filled \`primary\` pill. In list mode the corner buttons go; \`List | Map\` brings the map back.
- Tapping a pin, \`View List\` or "open the full map" opens the same map full screen; the close button (or Escape) returns to the inline map exactly where it was.
- Everything sits clear of Google's logo (bottom left), Google's terms (bottom right) and the OpenStreetMap credit above the logo: the corner stack starts 36pt up.
- Round buttons are 44pt \`surface\` circles with a hairline and \`elevation-floating\`, so they hold up over any tile. Locate asks for the position only when tapped, never on load, and it stays on the device.
- **Parked (2026-11-11).** The venue map left the app with the navigation redesign, and no screen composes this component. It stays in the design system, and its code stays in the app unmounted, so the map can come back.`,
  VenueRow: `A venue in the map's List view: its name, "Craft · Yorkville", "Open now · 3 Bevs", and the pin's score in a ScoreBubble (predicted when the pin's is).

- Provide: \`venue\`, \`openNow\`, \`score\`, \`predicted\`, \`bevs\`, \`onClick\` (switches to the map, centred on the venue, with its VenueSheet open).
- The list is the venues in view, in the order the map asked for them (best first). No score yet: no bubble.
- One button per row, its name read first.
- **Parked (2026-11-11).** The venue map left the app with the navigation redesign, and no screen composes this component. It stays in the design system, and its code stays in the app unmounted, so the map can come back.`,
  VenueSheet: `The tapped venue, docked under the full-screen map: the map shrinks above it, so the raised pin, Google's logo and the OpenStreetMap credit stay in view, and the map keeps panning.

- Order: the name (\`screenTitle\`) with the close circle; "Craft · Yorkville · Manhattan"; the open state with \`clock\` ("Open now", "Closed", "Hours unknown"; never "closed" for hours we couldn't read); the address with \`map-pin\`; the website as a \`primary\` link (its host, opening in a new tab); then "Bevs here (N)" and a BevRow per Bev; last, "© OpenStreetMap contributors" as a caption.
- Each BevRow shows your score if you ranked the Bev (meta "Your score"), else your predicted score ("You'd rate it", dotted ring), else its Bayesian score with the rating count. Rank it and Want to Try as everywhere; tapping a row opens the Bev.
- Loading: the pin's name, kind and open state fill the header at once, "Bevs here (N)" uses the pin's count, and Skeleton rows hold the list.
- Gone since the pin was drawn (\`not_found\`): "This spot isn't here anymore". Any other failure: an ErrorState with Retry.
- About 40% of the screen; it scrolls inside. Closing it (the close circle, Escape, a tap on the map) clears the selection.
- **Parked (2026-11-11).** The venue map left the app with the navigation redesign, and no screen composes this component. It stays in the design system, and its code stays in the app unmounted, so the map can come back.`,
};

const S = {
  ScreenGather: `Gather combines Loop’s photos, Club’s conversations, collectible shelves and Signal’s personal score chart.

- Use one palette throughout. Automatic follows the device with Chai in light appearance and Midnight in dark appearance. The six explicit choices stay fixed. Classic restores the original layout and system colors. Store the preference on this device only.
- Keep the standard system font, scalable text, category fallback art and minimum 44pt targets. Use paper for the screen, wash for groups, pour for primary actions and pop for the selected chart bar. Pair pop with ink. Midnight supplies its own light foreground. Keep score bands distinct from selection.
- Feed begins with the wordmark, actions and an Everyone filter followed by people. Author, comment, photo, drink and score belong to one post. The personal photo is optional. Keep reporting, blocking and moderation controls.
- Shelves show up to three Bevs across a ledge, with a name and personal score or saved indicator. Combine Soda and Diet soda. Group Coffee and Tea under Café. Honor all age-restricted categories. Keep additional drinks, personal lists and discovery accessible.
- Show For you and, where supported, My usuals on the shelf overview. Keep private orders out of shelf counts. Only an explicit post shares the chosen preparation.
- Display the order saved with a post separately from its caption, including in the photo viewer. A place link opens the branch for that exact post.
- Rank opens real search, scanning, creation, quick log and ranking. Map uses the interactive venue view with a place list and directions. Refresh pin colors when a palette changes and keep the camera in place.
- You leads with the profile, Rankings and My posts. A bar or numbered row selects a Bev. The highlighted readout opens its details. Limit the chart to six at once and preserve the actual positions. Keep all profile actions, including Taste Profile, available.`,
  ScreenFeed: `Feed tab (ref 01, 12): Header with the wordmark, the bell and Find people, the filled SearchBar, Bev of the day and Bev of the week side by side (BevOfCard), then SegmentedTabs "Your feed · Explore" and that segment's FeedPosts, over the TabBar.

- The bell in the Header opens Notifications and carries the unread count; it shows no badge at 0. The person-plus icon opens People. The search bar is a doorway to Add Bev, which opens with its bar focused.
- The same Bev winning the day and the week shows as two cards, one per period: never merged into one, which leaves half the row empty and reads as a winner that failed to load.
- The tabs replace the YOUR FEED section header, in the same place: under the Bev of the day and week, which stay on both segments. Text tabs (\`underline-text\`), as on Lists. "Your feed" is the default.
- **Your feed:** followed people's rankings, newest first. Each post carries the heart and the comment bubble on the left of its action row and Rank it and Want to Try on the right; up to seven comments show under the row, more collapse to "View all N comments". Following nobody: an EmptyState under the tabs ("Follow friends to see their Bevs" + Find people, which opens People).
- **Explore:** rankings by people you don't follow yet, up to two follows away (everyone while Bevi is small), the most liked first rather than the newest. Each is the plain post (no heart, counts or comments) with the author's Follow pill. A followed author's posts stay, marked "Following", until Explore reloads; then they move to Your feed. Nothing yet: an EmptyState with \`sparkles\` ("Nothing popular yet", "Popular Bevs from people you don't follow show up here").
- Dropped from Beli: quick-action pills, the composer, the invite card.`,
  ScreenYourLists: `Lists tab (ref 06): centred "LISTS" Header, ListScopeDropdown, SegmentedTabs "Bev'd · Want to Try · For you · Top", then that tab's BevRows. The preview shows Bev'd (left) and Top (right).

- **Bev'd:** the FilterPill row, the ProgressStrip ("All Bevs · 37 of 378 tried · 9%"), SortToggle, then your numbered BevRows sorted by score. Each row's foot carries its overflow menu (Bev it again, add a note, remove) where other lists have Rank it and Want to Try.
- **Search in Bev'd and Want to Try:** a filled SearchBar ("Search name, brand or flavor") with gutter padding. Text combines with the current category, reaction and sort and searches the whole list before pagination. Clear search keeps the filters. No results: "No Bevs match your search", "Try another name, brand or flavor", Clear search. Loading/error/retry keep the list's normal states.
- **Want to Try:** rows show the global score and a filled bookmark, with when or from whom you saved it in the meta line.
- **For you:** the list is Recommended for you; only the tab is shortened. Rows show predicted bubbles and a reason in the meta line. Describe the evidence without assuming a Loved ranking: "Based on your coffee tastes", "Based on similar Bevs", "People who rank like you", or "Based on Bevi ratings". With no positive evidence use "Something to try"; exploration uses "Something different". Confidence is a heuristic, not a probability.
- **Recommendation feedback:** Not interested below a suggestion hides it until Undo or Reset hidden suggestions. The header confirms the drink name with Undo. Failed writes leave the row intact and offer Retry. Hiding never records a tasting or Disliked ranking.
- **Top:** the Bevs leaderboard, scoped by the same category dropdown: numbered BevRows with the Bev's image (\`showImage\`) and the Bayesian score, and "Your score 7.6" (or "Not ranked yet") in the meta line, with no rating count. Only Bevs with enough rankings are on it.
- Rows are the compact BevRow, so about two more Bevs fit on a screen than before.`,
  ScreenSearchResults: `Add Bev while typing: the same Header, bar and "Snap it", with the results under them and a ghost **Cancel** beside the bar.

- Typing (debounced 250ms): one query searches both, grouped under "BEVS" (BevRows with \`showImage\` and the rating count) and "PEOPLE" (UserRows with Follow); an empty group is left out, and nothing in either shows one empty state. A query that starts with "@" searches people only.
- Each group ends in its own full-width ghost button: "Load more Bevs" or "Load more People". Loading disables that button with a spinner; a failed next page keeps the loaded rows and shows "Couldn't load more Bevs" / "Couldn't load more people", with "Retry Bevs" / "Retry People". A completed group has no button. These controls have at least 44pt targets and do not load the other group.
- New text resets results and scroll position. Pull to refresh restarts both groups. Repeated drinks or people across live pages appear only once.
- A result's known saved state controls its bookmark; while unknown, the bookmark is absent and opening/ranking still works. Popular uses the same behavior. A failed state read keeps the drinks and offers "Retry saved state". Tapping a ranked drink opens detail; an unranked drink opens ranking. If ranking state is still unknown, the destination checks it before choosing the flow.
- A sticky "Can't find it? Add a new Bev" closes the screen's bottom and turns \`primary\` when no Bev matches. It always sits above the keyboard.
- Cancel clears the bar and drops the keyboard, back to Recents and Popular on Bevi.
- There is no map behind the results: they are the screen's body.`,
  ScreenAddBev: `Add Bev, the centre tab (it was the Search tab; the URL is still /add): Header titled "Add a Bev", the outlined SearchBar "Search a Bev or a person", a "Snap it" Pill, then the fastest routes to ranking something.

- **Scan barcode** sits beside Snap it and opens the camera with numeric entry as a fallback. Known drinks open ranking or detail when already ranked; ambiguous results let the person choose. No match offers Add a new Bev, carrying the code into creation. Loading, Retry and Cancel are always deliberate states.

- **No map.** The venue map left this screen on 2026-11-11 (it reverses TASKS.md decision 32). Nobody searches a Bev except to rank it, so the screen is named for that and the tab's circle is a plus.
- **Idle:** "RECENTS" (the Bevs you opened or ranked last, each with a clock and a way to forget it), then "POPULAR ON BEVI" with "See all" (which opens Lists › Top): the most-ranked Bevs you haven't ranked yet, as BevRows with the image, the Bayesian score, the rating count, Rank it and Want to Try.
- People are searched from here too, but suggestions for whom to follow live on People.
- No wordmark and no close circle: this is a tab, so there is nothing to close.
- "Can't find it? Add a new Bev" stays pinned to the bottom, as while typing (ScreenSearchResults).`,
  ScreenNotifications: `Notifications (pushed from the Feed header's bell): Header with Back and "Notifications", then NotificationRows under "NEW", "TODAY", "THIS WEEK" and "EARLIER", over the TabBar with Feed marked.

- **What is listed:** someone followed you, liked a Bev you posted, or commented on it. Likes on one post are one row. Nothing else lands here.
- **Sections:** "New" holds everything unread. Read rows fall under "Today", "This week" (the last seven days) or "Earlier". A section with no rows is not drawn.
- **Reading:** opening the screen marks everything read and clears the bell's count at once. The rows keep their tint until you leave, so you can see what was new.
- **Going away:** a row disappears when what it reports is no longer true (they unfollowed, took the like back or deleted the comment), when the post is gone, and when either of you has blocked the other.
- **Empty:** EmptyState with the bell, "No notifications yet", and Find people, which opens People.
- Loading shows Skeleton rows; a failure shows ErrorState with Retry. Pull down to refresh.
- On a build that can receive notifications, a gear in the Header opens Settings, Notifications.`,
  ScreenNotificationSettings: `Settings, Notifications (from Settings, and from the gear in the Notifications Header): what Bevi may send to this phone. One Switch pauses everything, one per kind, and Posts has a list of people.

- **Pause all** on shows every kind off and sends nothing. Off, each kind is back exactly as it was: pausing never changes the kinds themselves. Switching one kind on while paused ends the pause with only that kind on.
- **Tell me about:** New followers, Likes and Comments start on. Posts starts off.
- **Posts:** a notification when someone you chose posts a Bev. "Choose people" opens Post notifications: the people you follow, each with a Switch, and search. Switching a person on turns Posts on. It is sent for a new Bev only: never for a re-rank, and never for the likes and comments those people get. Unfollowing someone removes them.
- These control what is sent to the phone only. Follows, likes and comments still show in Notifications whatever is switched off; post notifications add nothing there.
- If the phone's own Settings have notifications off for Bevi, the screen says so above the switches and offers to open them.
- The screen and its row in Settings exist only on a build that can receive notifications.`,
  ScreenNotificationsAsk: `The ask before the iOS permission prompt: a Sheet over Notifications with the bell, "Hear about it when it happens", one line of what will be sent, a \`primary\` Button "Turn on notifications" and a ghost "Not now".

- Shown once, the first time Notifications is opened with something in it. Never at launch.
- "Turn on notifications" leads to the iOS prompt. "Not now" closes it, and it does not come back on its own: Settings, Notifications offers it again.`,
  ScreenPeople: `People (pushed from the Feed header's person-plus icon): Header with Back and "People", the filled SearchBar "Search people", "SUGGESTED FOR YOU", then "RANKED BY POINTS".

- **Search** replaces the sections with matching people (UserRows with Follow). Your own profile is never listed.
- **Suggested for you:** UserRows with Follow, each saying which of the people you follow already follow them ("Followed by Sam and Arjun").
- **Ranked by points:** the "How points work" link, then two pills, Friends (you and the people you follow, ranked among yourselves) and Everyone, then UserRows with rank, points, Bevs and streak. Your own row is tinted, and pinned at the bottom when it is off screen.
- It replaces the Leaderboard tab's People board, and the Search tab's "Suggested for you". Entry points: the Feed header, the Feed's "Find people" empty state, and "Find people" on your own empty Following list.`,
  ScreenMap: `Map tab: Header titled "Map", the FindBevArt minimap, "Find Bev" over one line of what it does, and one \`primary\` Button that opens Bev Maps.

- For now the tab is a doorway. "Find Bev" opens Bev Maps (bev-maps.vercel.app) in the browser, which asks for your location, finds the closest open place that sells drinks and walks you there. The caption under the button says so: "Opens Bev Maps".
- One \`primary\` button on the screen, with the \`navigation\` icon. No pins, no venue list, no filters: Bev Maps picks the place.
- The in-app version (Find Bev, the camera guide and the minimap inside Bevi) is a later project. The venue map that sat in the Search tab is parked: MapCallout, MapFilterRow, MapControls, VenueRow and VenueSheet stay in the system, composed by no screen.`,
  ScreenGutCheck: `Ranking flow, step 1 (no reference): plain \`surface\`; the cutout floats at 200pt over its name, brand and category; a centred "How was it?"; three BucketButtons in a row; a hint that comparisons come next.

- Choosing a bucket checks it and fades the other two, then moves on to comparisons. An empty bucket skips straight to the note: "First one in Loved".`,
  ScreenRanking: `Ranking flow, step 2 (no reference): ProgressDots and the close circle, "Which was better?", two CompareCards (new on top), "Too close to call" and Undo.

- After placement, the note step (ScreenRankingNote) reveals the score at once, then the result confirms it: ScoreBubble 56 and "#4 of 31 in Loved · 8.9".`,
  ScreenRankingNote: `Ranking flow, step 3 (no reference): Undo and the close circle, then the score the moment placement finishes: a ScoreBubble 72 over "#4 of 31 in Loved". Then "Add a photo or note for this post. Both are optional.", the library/camera photo controls, the 140-character note, Save and Skip caption. The note does not take focus automatically when photo controls are present, so the keyboard cannot hide the option to add a photo. Existing catalog icons never hide the photo picker. A selected photo remains attached when skipping only the caption. Upload or save failures keep the draft for retry.

- First Bev in an empty bucket: the same bubble over "First one in Loved", with the same optional photo and caption controls.
- Motion: the bubble pours in and its number counts up from the bucket's lower edge (7.0 Loved, 4.0 Fine, 0.0 Didn't like) to the score, both over \`pour\` (450ms). Under Reduce Motion the final number shows at once, with no count-up.
- The score shown is the one that will be saved (\`storedScore\` from @bevi/ranking); the result step's ScoreBubble 56 confirms it.`,
  ScreenBevDetail: `Bev detail (no reference): BevImage 155, name, brand, category and PriceTier; two stat cards (Bevi score with "5k ratings" under it, "You'd rate it" predicted); friends who've had it; Rank it and Want to Try Pills; "Bevs like this"; "Added by". The preview shows two phones: the top of the screen, then the same screen scrolled to the new row (the Header stays put).

- Not enough rankings: the second bubble is \`locked\` with "Rank 3 Bevs to see your prediction".
- **Bevs like this** (M-27): a \`SectionHeader\` ("Bevs like this", no action) under Rank it, Want to Try and the nutrition label, then up to 5 \`BevRow\`s, most similar first, from \`bevs.similar(bevId, 5)\`. Each row has its image (\`showImage\`; the \`BevArt\` placeholder where there is no photo), no Rank or Want to Try buttons (\`actions={false}\`: the row only opens a Bev, and its own detail has both), the Bayesian score in the bubble and the rating count as the meta line, the same as search results. The bubble is \`locked\` while the Bev has fewer than \`MIN_RATERS\` rankings. No number: this is a set, not a ranking. Tapping a row opens that Bev's detail (pushed, so Back returns here).
- **Hidden entirely** when there are no neighbours, while it loads, and if the request fails: no header, no empty state, no error. It is secondary content, so it never makes the page jump or shout. The current Bev is never in its own list, and under-21 viewers never see an alcoholic neighbour.`,
  ScreenProfile: `Profile tab (ref 02, 03): name Header with the Settings menu, Avatar 100, handle, the counts row (Bev'd · Followers · Following), Edit profile and Share profile as two equal Buttons, two StatCards (Rank on Bevi, Current streak), two ProfileListRows (Want to Try, Recommended for you), Activity · Taste Profile tabs, then your FeedPosts. The Taste Profile tab swaps the posts for a TasteProfile: the read-out over the category bars.

- Each thing is said once: the rank lives in its StatCard, not in the counts row as well, and the Bev'd count opens the Bev'd list, so there is no Bev'd row repeating the number.
- Two buttons fill the row. Settings is the menu in the Header; there is no third button for it.
- Tapping the photo opens it full screen as a large circle that grows out of the Avatar, on your own profile and on another person's; Close or a swipe down sends it back. Initials are not tappable.
- Another person's profile keeps the same order, with Follow where your own has Edit profile. Compare tastes sits below that button pair. It opens actual common ratings, with the complete overlap count, shared Loved drinks, Loved/Disliked disagreements and other shared Bevs. Both actual scores show; fewer than three common rankings has a limited-evidence message. No unvalidated match percentage.`,
};

for (const [name, body] of Object.entries({ ...R, ...S })) {
  const dir = path.join(ROOT, 'project/components', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'README.md'), `# ${name}\n\n${body}\n`);
}
console.log('readmes', Object.keys(R).length + Object.keys(S).length);
