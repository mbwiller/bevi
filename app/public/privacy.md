# Privacy

Bevi is a small app for a group of friends to rank drinks. This note says what it keeps about you and why.

## What we store

- Your username and display name, so friends can find you.
- A hash of a recovery code you generate, its expiry, and a short-lived reset reservation. The raw code is shown once for you to save; passwords and raw recovery codes are not stored in drafts or error reports. Recovery uses your username without email. Failed-attempt counters use a user ID for code generation and a keyed hash of the client IP for resets, and expire after two days.
- Your birth date, only to decide whether to show beer, wine and spirits (21 and over). Other people never see it.
- Your timezone, to count streak days.
- Your rankings, notes, Want to Try list, who you follow, and the comparisons you make while ranking.
- Photos you add of a Bev or a nutrition label.
- When you send a catalog correction, Bevi stores your account ID, the suggestion type, submission time and the relevant drink, barcode or place ID for review. No device location, free text or website address is included in the suggestion. Sending it is separate from optional usage sharing. Deleting your account removes your reports. Approved catalog changes can remain.
- Separate tasting posts with their own captions, photos, dates, optional places and drink options like milk, sweetness or toppings. Anyone who can see the post can see those options. Changing a later order leaves earlier posts and the catalog entry unchanged.
- My usuals stores the drink and your saved options privately on your account. Logging a usual creates a post with the selected options. Removing the usual leaves your existing posts unchanged.
- Named drink lists, private until you explicitly enable a share link. Shared links require a Bevi sign-in and respect blocked accounts and age restrictions.
- Which recommendations were served or viewed and later save or ranking actions, kept for up to 90 days to evaluate suggestions. Bevi can use cards you viewed in the previous seven local days to vary what you see. These records are private to you and Bevi administrators.
- Hiding a suggestion and giving a reason are separate choices. The hide and any reason stay until you undo or reset them. Optional answers about a ranking last until you clear the answer, re-rank or remove the ranking. Deleting its post also removes your answer about ordering it again. These answers help personalize recommendations and are private to you and Bevi administrators.
- Bevi can suggest milk, sweetness and ice based on the options on your current ranking posts and your answers. Quick logs and My usuals do not contribute to those suggestions. If you apply a suggestion, you can edit it before saving. The options you post are visible to the same people as the post.
- Unfinished creation details, recoverable photos and ranking notes on this device for up to seven days. Drafts clear on sign-out or account deletion.
- Where you got a drink, when you add one: the shop, cafe or bar you pick is saved with that ranking.
- If you turn on notifications: a push token for your phone, so we can send them to it, and your choices about which ones you want. The token is removed when you sign out.
- Nearby drink spots and Nearby Want to Try are separate switches in Settings › Notifications. Both are off by default. Either one requires notifications, Always Location and Precise Location on your iPhone. They share a limit of one nearby reminder per phone per day, between 10 am and 7 pm local time. Bevi checks your latest rankings and posts to skip reminders on days you log a drink.
- With a nearby reminder on, your iPhone can check your location even when Bevi is closed. It keeps up to 19 place boundaries, one neighbourhood boundary centred on a rounded point, your account ID and switch choices, and an anonymous day stamp. On setup, when returning to Bevi, when relevant lists change, on eligible boundary crossings and when opening a reminder, Bevi can send a point rounded to about 100 metres to its own directory. Your phone checks the exact distance. Nearby Want to Try matches your saved drinks to listed café and shop menus. Availability can change. A reminder can mention your list without naming a drink or place. Turn off both switches or sign out to stop monitoring.
- Error reporting is off unless you turn it on in Settings › Error reporting. When enabled, unexpected JavaScript errors, with app version, build and runtime, to help fix defects. Recognized credentials are scrubbed; form input and browsing trails are not separately collected. Error messages and stack traces may still contain personal data, such as emails or handles. Bevi administrators can read reports for up to 30 days. A bounded queue stays on your device for at most 24 hours and clears on sign-out or disabling reporting. Native crash reports continue through Apple.
- Usage sharing is off unless you turn it on when setting up your profile or in Settings › Usage sharing. This preference applies to all accounts on this device. When enabled, signed-in app activity, sessions, onboarding steps, feature actions and failures, search result counts, barcode match outcomes, app version/build and delivery health, so founders can understand usage. No search text, barcode values, captions, passwords, recovery codes, precise location or images enter these events. Settings › Usage sharing controls this device's optional collection and clears its queue when disabled. The bounded device queue expires after seven days and clears on sign-out or an account change. Server observations and derived usage summaries are retained for up to 210 days and removed on account deletion.
- First and third distinct-ranking milestones derived from account and ranking records, retained with your account. These server records remain when optional device usage sharing is disabled. Recommendation reactions are captured at the time of the action; later edits do not rewrite them. Founders see aggregate analytics behind an administrator sign-in.

## Where it lives

Account content is stored in our Supabase database and file storage. Your sign-in session is kept on your device. Unfinished drafts and queued usage/error reports are kept there too. Ranking drafts can include your drink options. They expire after seven days and are removed when Bevi next checks them. Social notifications are delivered through Expo's push service and Apple's, which receive the push token and the text of each notification. Nearby reminders are created on your iPhone.

## Who can see it

People signed in to Bevi can see your display name, username, rankings and notes, who you follow, and how many Bevs you've saved to Want to Try. When you save a Bev, your friends see it in their feed, with the place you picked if you added one. Your birth date is never shown to anyone else.

## What we don't do

- No ads or advertising trackers. We keep the limited usage, recommendation observations and error reports described above.
- We never sell or share your data.
- In Nearby drinks, you can choose a starting place or tap Use my location. Bevi checks its directory using a point rounded to about 100 metres and a list of recommended drink IDs. Choosing a place uses that place’s location. This feature does not switch on background reminders.
- Bevi doesn’t keep a history of your device location. If you allow location, Add location can use it to find places nearby. When that search falls back to Google’s directory, Google gets the search and a rounded position (to about 100 metres). On the Map tab, Use my location centres the map on you. Opening a nearby reminder checks your location again to show current results. Discover sends the search and map area to Bevi to find places. Apple Maps on iPhone and Google Maps on the web load the area you view. Directions sends the destination to Google Maps. Bevi does not send your starting point with the link.

## Deleting your account

Settings › Delete account removes your profile, rankings, comparisons, follows, Want to Try and the places on your rankings. Bevs you added, and their photos, stay in the catalog without your name on them.
It also removes usage observations, their derived summaries, ranking milestones, automatic error reports and unfinished drafts from your account and this device. Deletion can revise past aggregate reports.
Named lists, saved usuals, recommendation observations and tasting records are removed too. Unreferenced tasting photos are queued for physical deletion; failed cleanup remains pending for administrators to retry. Photos used by a catalog Bev remain in the catalog.

## Questions

Ask the person who invited you to Bevi.
