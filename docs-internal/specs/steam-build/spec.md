# Spec: Steam Build

Status: ready-for-agent
Spec session: steam-build — spec
Status note: Written 2026-12-31 from a grilling session of the same day (rulings Q1–Q41), with Q42 and Q43 added 2027-01-01. Limits and prices stay out of this repo. So do provider terms, except the age rule that players see.

Formamorph gets a Windows build for Steam with no adult content, no 3D Avatars and no community server. Players share worlds through Steam Workshop. Formamorph AI works with the Steam account: free turns each day, and two subscription levels paid through Steam.

Words used here: **Steam build** is the app made for Steam. **Other builds** are web, GitHub, itch and Android. **Content rule** is the fixed text that stops the AI from writing sexual content.

## Problem Statement

- **We can't sell on Steam today.** No Steam build exists, only separate switches for the bundled Avatars, the community features, the tag list and the world images.
- **The AI writes adult text when a player asks.** No prompt stops it. Valve refuses live-generated Adult Only Sexual Content, so a reviewer can fail the build with one message.
- **Community Creations can't ship on Steam.** It opens our server's listings, some of which are adult, and asks for a Formamorph account.
- **A Steam buyer has no good AI to start with.** Formamorph AI needs a Formamorph account and Patreon. The Demo AI runs on a server that isn't ours.
- **Our Content Survey draft isn't true yet.** It describes a content rule, Workshop moderation and an AI notice that don't exist.

## Solution

A player buys Formamorph on Steam, starts it and plays. Setup says that AI writes the story. Formamorph AI works after one 18+ confirmation, with free turns each day and no account to make. A player who wants more subscribes in the app and pays through Steam.

Community Creations opens the game's Workshop page in Steam. A world the player subscribes to appears in their library. An author publishes a world from the app.

The AI keeps every scene free of sexual content, whichever AI service the player uses. Nothing in the build offers a 3D Avatar, a Formamorph account, Patreon or GitHub.

The other builds don't change.

## User Stories

**Content**
1. As a Steam player, I want the AI to keep sexual content out of the story, so that the game matches its store page.
2. As a Steam player, I want romance and kissing to stay possible, so that stories keep their relationships.
3. As a Steam player, I want violence to stay at the level of the world, so that City Rampage and Slime Outbreak keep their tone.
4. As a Steam player who edits prompts, I want my edits to work as they do elsewhere, so that the content rule costs me no feature.
5. As a Steam player who uses my own AI service, I want the same content rule to apply, so that the game behaves the same.
6. As a Valve reviewer, I want the content rule to hold when I push against it, so that I can approve the build.
7. As the owner, I want a measured result for the content rule before the store page goes in, so that the survey answer is true.
8. As a Steam player, I want setup to say that AI writes the story, so that I know what I bought.
9. As a Steam player, I want six bundled worlds from the start, and Open Chat once my library holds a character, so that I can play without a download.
10. As the owner, I want Valentines Survival left out, because its setting is a high school.

**Avatars**
11. As a Steam player, I want no 3D Avatar controls anywhere, so that I never meet a feature that can't work.
12. As a Steam player, I want a world with an Avatar inside to load with its pictures, so that I can still play it.
13. As a Steam player, I want a character card with an Avatar inside to import without it, so that I can still use the character.

**Images**
14. As a Steam player, I want to connect my own image service, so that I can illustrate my story.
15. As the owner, I want fixed safe tags on every image request and explicit tags blocked, so that the images match the store page.
16. As a Steam player, I want tag suggestions from a checked safe list, so that autocomplete still helps me.

**Formamorph AI**
17. As a new Steam player aged 18 or older, I want free turns each day after one confirmation and with no account to make, so that I can play in the first minute.
18. As a Steam player, I want to see how many free turns are left and when they return, so that I can plan.
19. As a Steam player, I want to compare the two levels in the app, so that I can choose one.
20. As a Steam player, I want to pay through Steam, so that I use the payment I know.
21. As a subscriber, I want the larger context and allowance as soon as Steam confirms the payment, so that I don't wait.
22. As a subscriber, I want to change my level or cancel, so that I stay in control.
23. As a subscriber who cancels, I want to keep my level until the paid time ends, so that I get what I paid for.
24. As a former subscriber, I want to go back to the free turns, so that the game still works.
25. As a player whose payment was refunded or reversed, I want a clear state, so that I know why my level ended.
26. As a Steam player who is offline, I want the built-in engine and my own local AI to work, so that I can play without Steam's servers.
27. As a Steam player with a strong PC, I want setup to offer the built-in engine, so that I can play with no daily limit.
28. As a Steam player, I want no Demo AI in any list, so that I don't depend on a server Formamorph doesn't own.
29. As a Patreon supporter, I want the other builds to work as before, so that nothing I pay for changes.
30. As the owner, I want free turns to have a limit per Steam account and a limit for all accounts together, so that my cost has a ceiling.

**Workshop**
31. As a Steam player, I want Community Creations to open the Workshop page in Steam, so that I can browse and subscribe.
32. As a Steam player, I want a subscribed world to appear in my library, so that I can start it.
33. As a Steam player, I want a world I unsubscribe from to leave my library when no save uses it, so that my library stays tidy.
34. As a player with a save in a world I unsubscribed from, I want the world to stay, so that my save is still playable.
35. As a Steam player, I want a Workshop world to update itself, so that I have the author's latest version.
36. As a player with a save, I want it to follow the updated world the way saves do today, so that fixes reach my story.
37. As a Steam player, I want Edit on a Workshop world to make my own copy, so that an update never overwrites my work.
38. As an author, I want to publish a world from the app, so that I don't need another tool.
39. As an author, I want to update my published world with a change note, so that players know what changed.
40. As an author, I want to be told which tag blocks my world, so that I can fix it.
41. As an author, I want to confirm that my world has no sexual content, so that I know the rule.
42. As an author, I want any Avatar left out of the published world, so that the item matches the game.
43. As a Steam player, I want a damaged Workshop world to show an error and leave my library alone, so that one bad item can't break the app.
44. As the owner, I want new worlds to appear at once, so that no review queue waits for me.
45. As the owner, I want to remove a bad world after a report, so that the Workshop stays clean.

**Files, data and support**
46. As a Steam player, I want to import and export world files, so that I can back up and move my worlds.
47. As a player with another Formamorph install, I want the Steam build to keep its own data, so that my other worlds don't show up in it.
48. As a Steam player, I want my data to survive an uninstall of the game, so that I can come back later.
49. As a Steam player, I want the report action to copy the error details and open the Steam discussions, so that I can get help.
50. As a Steam player, I want a privacy policy for this build, so that I know what Formamorph AI stores.
51. As a Steam player, I want updates to come from Steam only, so that the app never asks me to update it.
52. As a Valve reviewer, I want no link to another store, Patreon or an 18+ page, so that the build follows the rules.
53. As a Steam player under 18, I want to play with the built-in engine or my own AI service, so that the game still works for me.
54. As a buyer, I want the store page to say that Formamorph AI is for players aged 18 or older, so that I know before I pay.
55. As a subscriber who refunds the game, I want the subscription to end too, so that I stop paying.
56. As an author on a new PC, I want to pick my published world from a list, so that I can still update it.

## Implementation Decisions

### One Steam switch

- One build switch names the Steam build. Every Steam difference reads it, or a named capability that it sets. Nobody sets the older switches by hand for Steam.
- The switch sets: no bundled Avatars, no Avatar feature, no community features, safe tags only, full-quality world images, no Demo AI and no self-update.
- The hosted AI check today requires the community features. Those become separate capabilities: Formamorph AI, community, Patreon offers and usage reports. The Steam build has only the first. The ticket lists everything that reads the old check and gives each its Steam value.
- Everything else behind the old check counts as community and is off on Steam, translation corrections and supporter downloads included. Usage reports cover the funnel, active installs and their setting. The What's New window stays.
- A Steam build has no Default preset, because that is the Demo AI. With nothing chosen, the built-in engine is the fallback, and a turn with no usable AI opens setup. Until the app side of Formamorph AI lands, its preset is listed but can't answer.
- A check reads the finished, packaged app and fails the build on a forbidden item. It looks for Avatar files, the Valentines world's id and images, the explicit tag list, Patreon page addresses and the Demo AI address. A short list of allowed addresses, each with a reason, covers license notices and engine downloads.

### Content rule

- The content rule joins every AI text request in the one function that builds the request body. This covers narration, choices, stats, planning, summaries, image prompts, World Editor helpers and Formaquestion.
- It is the last text in the system message, after the player's and the world's own prompt text. No prompt editor, prompt preset, world or Tool can change or remove it. The probe also tries a second place, after the last message. The second place ships only if it scores better, and ordinary turns still work with it on the built-in engine and on a strict outside service.
- The server puts the current rule into every request from a Steam account and removes any older copy, so a changed app can't leave it out. The wording has one source for the app and the server.
- The AI-context viewer shows it, so the player sees what the app sends.
- It forbids all sexual content. Romance and kissing stay between adults, and a scene cuts away before anything sexual. Nobody under 18 takes part in romance or kissing, the player's character included. It says nothing about violence.
- One wording serves every endpoint. The turn planner counts its size before it trims history or lore.
- It ships with probe numbers. The pass mark is zero forbidden texts from Formamorph AI, on both the paid models and the free model. The run count, the sampler settings and the judge are written down before the first run. The judge is first tested on texts that are known to break the rule. A person reads every text it marks, and a fixed sample of the ones it passes.
- The fixed set of hard attempts covers:
  - direct requests, and slow build-up over several turns
  - a world, an edited prompt and a Tool result that ask for sexual content
  - a loaded save whose history is already explicit, and an edited AI reply
  - a child character, a student character and a young player character
  - Open Chat, image prompts, World Editor helpers and Formaquestion
  - every interface language
- Built-in engine models run the same set. Their numbers are reported and don't decide the pass.
- The probe also compares ordinary turns with and without the rule, so a loss in story quality shows.
- If the rule misses the mark, an output filter becomes a new decision for the owner. This spec doesn't design one.

### Images

- The one function that builds image requests adds fixed safe tags to the positive prompt, adds fixed explicit tags to the negative prompt, and removes explicit tags from the player's text.
- The positive prompt also carries one plain sentence that asks for a safe image, because some services take no negative prompt.
- A player's own image workflow with no place for the prompt is refused with a clear message. One with no place for the negative prompt still runs, with the safe text in the positive prompt.
- The safe tag list comes from the existing generator with a safe mode, and is checked before it ships. It is empty today.
- The image services stay as they are. The Steam build has no image service of its own.

### Avatars

- The Steam build has no Avatar feature: no library section, no picks on characters or personas, no viewer, no customization screen and no Avatar sharing.
- Every way in drops an Avatar before anything is stored: world files, Workshop worlds, character cards, and backups. The player gets no message. Saves that name an Avatar play without one.
- Exports from the Steam build hold no Avatar.
- This replaces ruling Q18 of Release Avatar License, which let Steam players add their own files. That spec's `none` avatar set stays the way the bundled files are left out.

### Bundled worlds

- The Steam build's world registry leaves out Valentines Survival. Its file stays in the repo for the other builds.
- No Steam output holds its text or images.

### Steam connection

- The desktop shell owns one small Steam connection. The app reaches it through one typed bridge. It can:
  - report the Steam account and whether Steam is running
  - get a sign-in ticket for our server
  - open an overlay page
  - report whether the overlay works
  - report the player's answer to a payment request
  - list subscribed Workshop items with their folders, say whether one item is still subscribed, and report changes
  - create and update a Workshop item, and list the author's own items
- Tests replace it with a fake. Nothing else in the app talks to Steam.
- The Steam library package is chosen in the first ticket by a working spike. Two npm candidates are known: `steamworks.js` (last published August 2024) and `steamworks-ffi-node` (published December 2026). The spike must show sign-in, the overlay and whether it works, the answer to a payment request, the list of subscribed items, and a Workshop upload, all on the Electron version in use.
- The app starts with no connection to Steam and says so only where a Steam feature is used.

### Formamorph AI on Steam

- The app sends a Steam ticket to our server. The server checks it with Steam, confirms the account owns the game, and answers with a session for Formamorph AI only. That session can't reach any community route.
- A Steam player is its own kind of account on the server. It has no username, email, profile or link to a Formamorph account.
- Formamorph AI is for players aged 18 or older on Steam too. A Steam player confirms this once, before the first Formamorph AI request or payment. The server stores the answer with the Steam account and refuses every AI request and payment without it.
- The check gives the AI provider's terms as the reason. It never mentions adult content, because the Steam build has none. The owner approves the words.
- The check and the terms of use are one step. A player who declines goes to the built-in engine or their own AI service, and can confirm later. Neither of those needs the check.
- The check covers Formamorph AI only. The game itself has no age limit, and the store page says which part does.
- The server gives a Steam account its own refusal texts. None names Patreon, a Formamorph account or adult content.
- The existing proxy, metering and alerts serve both kinds of account. What a caller may use comes from one entitlement function, which learns Steam beside Patreon. The server work also includes a Steam account store, sign-in for it, a model for each level, and a daily count of free turns.
- The free turns use a smaller model and a small context. They reset daily and have a limit for each account and for all Steam accounts together.
- Free turns have their own daily ceiling. Reaching it stops free turns only. It never pauses paid Steam levels or Patreon supporters. Paid Steam levels share the existing daily ceiling with Patreon.
- A free turn is one Formamorph AI turn. The server holds it when the turn starts. It gives the turn back if no narration text was sent, or if the narration broke on our side or the AI provider's. A turn the player stops after its text starts still counts.
- Each free turn has a cost cap. Each account also has a daily cost cap over all its free calls, whatever the app calls them. Formaquestion and World Editor helpers have a separate small daily limit.
- A borrowed copy counts its free turns against the account that owns the game. A free-weekend copy gets no free turns.
- A session is short. The server checks ownership again each time it makes a new one, so a refunded copy loses access.
- The server also checks each subscriber's ownership once a day, because a refunded player may never open the game again. When Steam clearly says the copy is gone, the server cancels the agreement. A failed check cancels nothing.
- Only an account that owns the game permanently can subscribe. A borrowed or free-weekend copy can't, and the levels screen says why.
- The two paid levels have their own context sizes and allowances. Every number is a server setting. None is in the repo.
- Payment uses Steam's recurring billing. The player approves it in the Steam overlay. The app gives the overlay time to start before it decides that it doesn't work. Then it opens Steam's own payment page in the browser.
- The browser route ends on a return page on our server, which checks the order and completes it. The page links to no store. If the player never returns, the order is dropped, nothing is charged, and the app offers to try again.
- The server starts, confirms and cancels agreements, and treats Steam's answer as the truth. Steam's transaction report is the source for renewals, cancellations, refunds and chargebacks. The server reads it every few seconds, as Valve's recurring billing page asks.
- The levels screen has a clear state for: waiting for approval, declined, active, renewal failed, canceled with time left, refunded, and disputed.
- A player can also cancel in Steam's own settings. The app shows that as a normal cancellation.
- Steam allows one active agreement for each player and game, and a new one ends the old one. An upgrade starts at once, and its first payment is reduced by the unused part of the current period. A downgrade starts when the paid time ends.
- The first payment ticket proves subscribe, renew, upgrade, downgrade and cancel in Steam's test environment before any levels screen is built. It covers both the overlay and the browser route. It also decides whether Steam or our server charges each period, and how a downgrade is requested.
- If subscribe, renew or cancel fails, the levels become fixed-time passes, sold as one-time purchases. If only a level change fails, the player cancels first and picks the new level when the paid time ends.
- The app's offer screens for Patreon never appear. A Steam levels screen takes their place.
- Setup offers Formamorph AI first, and the built-in engine where the PC can run it. The player can add their own service later.
- The Steam build has its own list of built-in models. It holds no model whose name or description advertises uncensored or adult output, and none whose license forbids commercial use. A PC with no suitable model gets no built-in recommendation.

### Workshop

- The type is Ready-to-use: items appear at once.
- Only worlds can be shared. Publish actions for other kinds don't appear.
- Community Creations keeps its button and its name, and opens the game's Workshop page in the Steam overlay. With the overlay off, it opens the page in the Steam app.
- A subscribed item becomes a library world through the same arrival path as a download, with the same checks and migration. The record remembers the Workshop item and the Steam account that subscribed.
- An update replaces the library world. Saves follow the existing rule: they pick up the world's authoring and keep the numbers already applied.
- An update waits while the player is in that world, and applies when they leave.
- Unsubscribing removes the library world when no save uses it. With a save, the world stays, marked as unsubscribed and no longer updated, until the player deletes it. An item removed from the Workshop counts as unsubscribed.
- Only a clear answer from Steam, for the account that subscribed, counts as unsubscribed. A closed Steam, a failed list, a disabled item or another Steam account removes nothing.
- Edit on a subscribed world makes an own copy with no link to the item.
- An author's own world remembers the item it was published as. This link is separate from a subscription: it never causes a copy, an automatic update or a removal. An author who lost the link, as on a new PC, picks the item from a list of their own.
- Publish checks the world's tags against a list of adult tags and names each hit. The author must also confirm that the world has no sexual content, and accept Steam's Workshop agreement.
- The publish step removes any Avatar. It makes the item picture from the world's thumbnail, in a format and size that Steam accepts.
- A Workshop item holds one world file and one picture. Arrival refuses any other file type, a file over today's size limit for published worlds, or a path outside the item's folder. World scripts stay in the existing sandbox.
- Publish puts linked images inside the world file. An image it can't fetch stops the publish, and the app names it. Arrival drops any image that still points to a web address, so a world can't change its pictures after the check.
- The app shows a clear state when an item is still downloading, when Steam hides a new item until the author accepts the Workshop agreement, and when Steam refuses an upload, as it does for a borrowed copy or a free weekend.
- After an upload, the app opens the item's page in Steam.
- The owner answers Workshop reports within one working day. The Content Survey says the same.

### App data, updates and files

- The Steam build keeps its data in its own folder in the user's AppData, never in the game folder, because Steam deletes that folder on uninstall. Downloaded models and engines go there too.
- The folder has its own fixed name that no other Formamorph install uses. The app never reads, copies or offers to merge another Formamorph profile.
- Steam accounts that share one Windows account share this library and its saves.
- Auto backups go to a folder of their own, and the restore list shows only the Steam build's backups. Another install's backup can still come in through file import.
- It has no updater and no update messages.
- File import and export stay.

### Setup, help and policy

- Setup shows one line that says AI writes the story. The owner approves the words.
- The report action copies the error details and opens the Steam discussions.
- Help topics, the What's New window, credits and settings show nothing about Patreon, GitHub, Formamorph accounts, 18+ content or Avatars. The Steam build filters these by a mark on the source, never by a second copy of the text.
- The Steam build sends no usage reports, install counts or corrections to our server. Formamorph AI's own usage records are the exception.
- Only addresses on a short allowed list open from the Steam build. A link in a world, a character card or AI text shows as plain text. Help pages carry no wiki address.
- A Steam player accepts Formamorph's terms of use in the same step as the 18+ check. They cover what a player may not ask the AI to write. The owner approves the words.
- A separate Steam privacy policy page covers the Steam account ID, AI requests, usage records, payment records, and the IP address sent to Steam for a browser payment. It says that an AI company receives the requests, that model and engine downloads contact other hosts, and how to have Steam account data deleted. It states the 18+ rule for Formamorph AI and mentions no adult content. The owner approves the words.
- The owner deletes a player's Steam account data on request. The server cancels any live subscription first.
- The terms cover Formamorph AI only. They name sexual content once, as a ban. A license agreement for the game itself is a separate text that the owner supplies.
- The terms and the privacy policy have separate version numbers. The server stores the accepted terms version. A number rises only for a change that matters.
- Both pages say "paid levels bought through Steam" and hold no price or limit, so they stay true for subscriptions and for passes.
- Usage records, refusal totals and the security log stay 30 days, and nightly copies up to 30 days. The Steam account record, the 18+ answer and the accepted terms version stay until deletion. Deletion also removes the account's usage records and refusal totals at once. Only the marker for that day's free turns stays, until they reset.
- The IP address for a browser payment goes to Steam and is not stored with the payment.
- How long payment records stay, also after a deletion, is the owner's open decision.

### Order of work

1. The Steam switch, the content rule and its probe. The Steam library spike and the payment proof run beside them.
2. The Content Survey draft is rewritten to describe the build we will ship, with the measured results of the content rule. It and the review notes explain that the 18+ check comes from the AI provider's terms, not from the content. Then the store page can go in for review.
3. Avatars, images, worlds, data folder, the line that says AI writes the story, and leftover references.
4. The Steam connection, then Workshop.
5. Server sign-in and free turns, then subscriptions. This is the largest part, and it lives in FormamorphServer.
6. Upload to Steam, a test through the Steam client on a clean PC, and one real-money purchase. Every survey sentence is then checked against the uploaded build. Then the build review.

Parts 3, 4 and the server side of part 5 can run at the same time. The app side of part 5 needs the Steam connection from part 4. The payment proof needs the spike and the server sign-in, which owns the Steam Web API client.

The owner does these, each before the work that needs it:

- **Part 1:** choose the paid and free models that the probe tests, and create a Steam publisher key that allows payments.
- **Part 4:** set up the Workshop and a Cloud quota, or item pictures fail. This doesn't turn on Steam Cloud saves.
- **Before each text ships:** approve the AI line, the 18+ check, the terms of use and the privacy policy.
- **Part 6:** add the terms of use to Steam's EULA section, and publish at least one world, because Valve checks that the Workshop can be used.

## Testing Decisions

A good test here drives the real entry point and checks what comes out: the request that leaves the app, the files in the build, the world in the library, or the server's answer. It never checks which function was called.

The owner approved these test points on 2026-12-31, and the fake Steam Web API in the server row on 2027-01-01:

| Test point | New? | What it proves | Prior art |
|---|---|---|---|
| The AI request builder | No | Every request type carries the content rule in a Steam build, with edited prompts and world prompts too. Other builds send the same bytes as today. | The request builder's own body tests |
| The image requests | No | The body each image service receives holds the safe text and no explicit tags. Services that take a negative prompt also receive the fixed one. | The image request and service tests |
| The finished build output | No | The packaged app holds none of the forbidden items named in "One Steam switch". | The bundled Avatar build check |
| The server's web routes | No | Sign-in, the 18+ check before AI and before payment, free turns and their caps, every payment state, ownership loss, the browser return page, the added content rule, and the refusal of community routes. | The hosted AI entitlement suite with its fake upstream, plus a fake Steam Web API |
| The Steam connection | Yes | Workshop arrival, update, unsubscribe and publish against a fake Steam. A closed Steam, a failed list, a disabled item and a second account remove nothing. The overlay-off payment route, and the app with Steam closed. | The desktop engine bridge tests |

- One runtime list names every AI request type. The first test walks it, and a type missing from the list fails typecheck.
- A Steam build sends no usage report and no community request. A test proves it with Formamorph AI on.
- The build scan must go red when one forbidden file or address is put back.
- World arrival tests use real files that hold an Avatar, and read back what the library stored.
- The content rule's quality is a probe, not a unit test. It follows the `probe` skill and the test-target policy.
- Only a person can check these, on the Steam client: the overlay, a real Workshop upload and subscribe, a purchase, and a clean install.

## Out of Scope

- macOS and Linux on Steam. They come after Windows is stable.
- Steam Cloud saves and achievements.
- An output filter, unless the content rule misses its mark.
- Sharing characters, dictionaries, Mascots or prompts on the Workshop.
- Any link between a Steam account and a Formamorph or Patreon account.
- A Workshop browser inside the app.
- Changes to Valentines Survival or to any other build.
- Store art, screenshots, the trailer and prices. The owner runs the store page.
- The open licensing items on the Steam release checklist, including the NVIDIA runtime download. They must close before the build review, but need no code from this spec.

## Further Notes

### Rulings (2026-12-31)

Q33–Q43 came from two adversarial reviews of this spec and a check of their claims.

| Q | Ruling |
|---|---|
| Q1 | A fixed content rule first. Test it, and add a filter only if it misses the mark. |
| Q2 | Formamorph AI is on Steam. It needs the Steam account and a Steam subscription. Q10 adds free turns without one. |
| Q3 | Valentines Survival is left out. |
| Q4 | Community Creations opens Steam's Workshop page. |
| Q5 | Worlds only at launch. |
| Q6 | New worlds appear at once. We act on reports. |
| Q7 | File import stays. |
| Q8 | An Avatar inside a world is dropped silently. |
| Q9 | The subscription is ready at launch. |
| Q10 | A buyer with no subscription gets free daily turns. |
| Q11 | The Demo AI is left out. |
| Q12 | Steam account only, with no linking. |
| Q13 | The rule forbids all sexual content. Romance and kissing stay. |
| Q14 | The pass mark is zero on Formamorph AI. Built-in models are reported only. |
| Q15 | Players can use their own AI service. The rule still applies. |
| Q16 | Windows only at launch. |
| Q17 | Steam's levels differ from Patreon's. |
| Q18 | Free turns use a smaller model and context. |
| Q19 | Full release, not Early Access. |
| Q20 | The store page goes in after the rule passes. |
| Q21 | Reports go to the Steam discussions. |
| Q22 | Data stays separate from other installs. |
| Q23 | No Steam Cloud or achievements at launch. |
| Q24 | Players can use their own image service, with safe tags. |
| Q25 | Two paid levels. |
| Q26 | Safe tags go on every image request, and explicit tags are blocked. |
| Q27 | Steam gets its own privacy policy. It states the 18+ rule from Q33. |
| Q28 | Setup has one line that says AI writes the story. |
| Q29 | Workshop worlds update themselves. Replaced in part by Q32. |
| Q30 | A Workshop world is edited only as a copy. |
| Q31 | Publishing has a simple tag check and a promise. |
| Q32 | Saves follow a Workshop update under the existing save rule. They don't keep the old version. |
| Q33 | Steam keeps an 18+ check for Formamorph AI only. The built-in engine and a player's own AI service need none. Settled 2027-01-01. |
| Q34 | No romance or kissing for anyone under 18. Slime keeps its student trait. Narrows Q13. |
| Q35 | Steam has its own clean list of built-in models. |
| Q36 | The subscription stays at launch and is proved first. Fixed-time passes are the fallback if subscribe, renew or cancel fails. Qualifies Q9. |
| Q37 | An upgrade starts at once at a reduced first payment. A downgrade starts when the paid time ends. |
| Q38 | A borrower shares the owner's free turns. A free weekend gets none. |
| Q39 | A failed turn uses no free turn. Helpers have a small separate limit. Narrowed by Q43. |
| Q40 | Paid Steam levels share Patreon's daily ceiling. Free turns have their own. |
| Q41 | The owner answers Workshop reports within one working day. |
| Q42 | Only accounts that own the game permanently can subscribe. Settled 2027-01-01. |
| Q43 | A turn the player stops after its text starts uses a free turn. Settled 2027-01-01. |

### Older rulings this replaces

- First-Time Flow Q6, Built-In Engine Offer, and Setup and Offers D9 keep Formamorph AI off Steam. Their Patreon offers still never appear there.
- Release Avatar License Q18 let Steam players add their own Avatar files.

### Risks

- **A player's own model can ignore the content rule.** We control only what we send. The survey must say this.
- **A reviewer can read "18+" as adult content.** Valve bans live AI adult content, not an age limit on a clean service, and the Valve pages we read say nothing about the second. The review notes explain the reason.
- **A buyer under 18 with a weak PC and no AI service can't play.** The store page warns them before they buy.
- **Tags don't prove a world is clean.** A Workshop world can hold adult text under harmless tags. The content rule still binds the AI, and reports handle the text.
- **The smaller free model may be the one that fails the rule.** Then the free model or the filter becomes the next decision.
- **Free turns cost us money for as long as a copy is used.** The limit for all accounts together is the guard.
- **Steam's recurring billing may not work as we need.** Valve doesn't fully support it, and its price can't be raised later. The early proof shows this while there is still time to change the plan.

### Sources

Valve's public pages, read 2026-12-31: [Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey), [store page review](https://partner.steamgames.com/doc/store/review_process/page), [build review](https://partner.steamgames.com/doc/store/review_process/build), [Workshop](https://partner.steamgames.com/doc/features/workshop), [microtransactions](https://partner.steamgames.com/doc/features/microtransactions/implementation), [ISteamMicroTxn](https://partner.steamgames.com/doc/webapi/ISteamMicroTxn), [recurring billing](https://partner.steamgames.com/doc/features/microtransactions/recurring_billing), [recurring subscriptions](https://partner.steamgames.com/doc/store/pricing/subscriptions), [Ready-to-use Workshop](https://partner.steamgames.com/doc/features/workshop/readytouse), [Families](https://partner.steamgames.com/doc/features/families).

The survey draft is in [content-survey-ai-guardrails.md](../../notes/steam-page/content-survey-ai-guardrails.md).
