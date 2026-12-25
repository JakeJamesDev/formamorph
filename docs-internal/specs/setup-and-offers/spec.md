# Spec: Setup and Offers

Status: done
Status note: closed 2026-12-24. Tickets 01 to 10, last landing `ddf867f0b`; fixes after it `40e80accb`, `b2fe1abba` and `afecd0123`. Review: spec text corrected, and the one blocking gap (an open like prompt outlived a loaded save) fixed in `afecd0123`. 1 gap deferred to the backlog. Closed red: `src/lib/testBench/zzProbe.test.ts`, another session's temporary file that disappeared during the run.
Spec session: setup-and-offers — spec

One spec owns what a new player meets from launch to about turn 15: the setup steps, the in-game offer cards, and every download that starts by itself. A new player picks an AI, starts Emberwatch, and hears about the Semantic Model before it matters. An existing player hears about the Semantic Model once, on the main menu.

This spec comes from the grill of 2026-12-22 and 2026-12-23. The layout comes from a prototype (see "Prototype").

## Problem Statement

- **The app downloads a model without telling the player.** Memory Priority (72bbd4784) and Semantic Lore (6937d49b9) now use the Semantic Model by default. So a story that opens downloads it, about 23 MB. Neither change is released. No screen says so first.
- **A failed download is easy to miss.** The game tries once per opened story. A connection that returns starts no new try.
- **The first launch on desktop is two separate windows.** The AI setup window opens, then a small Play Emberwatch window. Neither says that a new player can start on the Demo AI while the model downloads.
- **A desktop player who puts AI setup off gets stuck later.** Play Emberwatch opens the AI setup window again, because the Built-In Engine is still selected with no model.
- **Offer cards can follow each other closely.** The Character Mentions card is due at turn 3 and the Formamorph AI card at turn 5. The like prompt has its own rule and knows about neither.
- **The Help window offers Semantic Search by itself.** It is a second question about the same model.
- **We can't see where new players stop.** The anonymous totals cover the Formamorph AI offer only.
- **No spec owns the whole path.** The rules sit in several older specs.

## Solution

**A new player on desktop** sees three steps over the full-screen Emberwatch image: choose an AI, play now or wait, then Emberwatch. The model downloads while they decide. They can start on the Demo AI, and the game moves to their own model when it is ready.

**A new player on the web or Android** sees one step: Emberwatch.

**Both** see a Semantic Model line that is already on. Off deletes the model and turns off what uses it.

**An existing player** gets one notice on the main menu with the same choice.

**In play**, cards and the like prompt keep at least 5 turns between them.

## Rulings

| # | Ruling |
|---|---|
| Q1 | One spec owns the startup steps, the in-game cards and the automatic downloads, from launch to about turn 15. What's New, events and backup reminders stay out. |
| Q2 | Optional features are offered during play, by card. |
| Q3 | The Semantic Model is opt-out and part of setup. The user: "it'll download so fast that we don't need to ask to download it, only to keep it and leave the settings on. so it's opt-out, not opt-in. just a precaution so we aren't downloading anything without telling the user." |
| Q4 | Anonymous totals count the first-time steps, under the same rules as the Formamorph AI offer totals. This needs a small server change. |
| Q5 | New players see a Semantic Model line on the Play Emberwatch step, above the buttons, already on. The download starts as setup opens. Off deletes the model and turns off its settings. |
| Q6 | Existing players get a one-time main-menu notice with the same choice. |
| Q7 | When the download fails, setup says so and lets the player continue. The settings stay on. The app tries again when the connection returns or a story opens. No in-game card backs it up. |
| Q8 | In-game cards are at least 5 turns apart. Character Mentions is due at turn 3, so Formamorph AI comes at turn 8 at the earliest. |
| Q9 | The next release waits until setup and the notice tell the player about the download. Those are the first tickets. |
| Q10 | The Help window's Semantic Search card goes. |
| Q11 | On desktop, AI setup and the Play Emberwatch step become one flow. |
| Q12 | While the AI model downloads, the player picks the Demo AI now, or waits. Each choice has one clear line on whether story text goes online. |
| Q13 | The AI steps are desktop only. The web and Android have one step. |
| Q14 | The AI setup window that opens during play stays its own window and uses the same AI step. |
| Q15 | A prototype comes first, and the spec follows the winner. |
| Q16 | When the player's own model is ready during Demo AI play, the game switches to it from the next turn, with a notification. |
| Q17 | After Later, Play Emberwatch works on the Demo AI. A line above the buttons says so: the Demo AI is a small free model online, and story text goes to its server. |
| Q18 | The buttons at the bottom match the rest of the app: its standard footer and stock buttons. |
| Q19 | The layout is One at a Time over the full-screen world image, with the footer on the image (prototype version C). |

**Derived, not asked.** These follow from the rulings, from earlier rulings, or from what the code does today.

*Setup*

- **D1.** Setup is due once, for a player whose intro record did not exist at launch (First-Time Flow Q32). It keeps the first-run step's place in the startup order and its seen record.
- **D2.** Setup and the notice also run in a build with no community server, such as Steam. Such a build downloads the model too, so it must also tell the player. Today the first-run step mounts only with the community on.
- **D3.** Startup no longer opens the AI setup window by itself. An existing desktop player with no model meets that window when they press Play, as today.
- **D4.** The desktop flow starts at step 3 when the Built-In Engine already runs a model. It starts there too when the player's active AI is not the Built-In Engine. Setup waits for that answer, as startup does today.
- **D5.** Escape does what Browse Worlds does and marks setup as seen (First-Time Flow Q37). A full-screen step has no outside to press.
- **D6.** The AI choice takes effect when the player leaves step 3 with Play Emberwatch or Browse Worlds. So after Later, Browse Worlds also leaves the Demo AI selected, because the step said so. Escape before step 3 changes no AI selection.
- **D7.** After "wait", Play Emberwatch is off until the model is ready, and Browse Worlds stays on. Setup closed by Browse Worlds keeps the download, and the progress and ready notifications of today's AI setup window take over.
- **D8.** If the player deleted Emberwatch, step 3 offers Browse Worlds only (First-Time Flow Q36). The Semantic Model line stays.
- **D9.** The Formamorph AI card on low-VRAM machines stays in the choose step, under its current rules (First-Time Flow Q4, Q52), and is never in a Steam build (Q6).
- **D10.** The Demo AI entry line in the game stays. It shows inside the story and leads to the longer explanation.

*Semantic Model*

- **D11.** An open story starts no automatic download until setup or the notice has told the player. A setting that the player turns on in Settings still downloads at once.
- **D12.** The switch controls every use of the model: Memory Priority, Scene Recall, Semantic Lore, Diary Priority and Help's Semantic Search. Off also answers Help's own question, so a later download does not turn Semantic Search on by itself.
- **D13.** On again, before setup or the notice closes, restores the values that Off changed and starts the download again.
- **D14.** The notice is due for an existing player when an active setting uses the model, the model is not on the device, and the notice was never shown. A player who has the model or turned its settings off never sees it.
- **D15.** The notice's download starts when the notice shows. Closing it in any way other than Turn Off keeps the model.
- **D16.** Cancel and Delete in the Downloads list count as Off, so the app does not try again. Delete turns the settings off today. Cancel does so only for a download that a setting started, so it must also do so for one that setup or the notice started.
- **D17.** With the card gone (Q10), Help's Semantic Search turns on by itself once the model is on the device, as today. Its switch in Help's settings stays.

*AI switch*

- **D18.** The switch back to the player's own model is remembered on the device, so it survives a restart. It ends when the switch happens, when the player selects another AI by hand, or when they discard the download. A pause keeps it.
- **D19.** The switch never happens inside a turn. It waits until every request of that turn has ended. On the main menu it happens at once.
- **D20.** While the switch waits, the Built-In Engine counts as in use. Otherwise the app stops an engine that nothing selects.
- **D21.** The AI setup window during play also offers the Demo AI while the model downloads, because it uses the same step (Q12, Q14).

*Cards*

- **D22.** The 5-turn gap includes the like prompt, and counts player turns across all games on the device. It runs from the turn the last card showed.
- **D23.** The gap adds to each card's own rule and replaces none. The like prompt still needs 15 turns in its playthrough. The Built-In Engine card still needs 10 turns on that engine.
- **D24.** When two are due on one turn, a Formamorph AI card goes first, then Character Mentions, then the like prompt. A card on screen keeps its place (Character Mentions Q55).
- **D25.** A device with no record of a last card has no gap to wait for.
- **D26.** (ticket 07 question) The like prompt moves out of the footer into the story cards' place, in Pages and in Chat, and hides on a past page as a card does. It starts a gap only when it shows its question. A listing that is already liked, the player's own, gone or unreachable starts none.
- **D27.** (ticket 04 question) Ticket 04 adds no Retry or Resume button: the shared state holds the paused and failed facts, and tickets 05 and 06 add the controls. Opening a window clears an old failure for every reader, as today. A move between setup steps does not clear it.
- **D28.** (ticket 01 question) A step with no panel content shows no panel, so the web step has none until ticket 02. The Emberwatch step takes the prototype's title and line, checked against the Writing Guide. With Emberwatch deleted, it keeps "Welcome to Formamorph" and today's browse line, over the same image. Morphie leaves this step (user, 2026-12-23), which replaces First-Time Flow's first run on that point.
- **D29.** (ticket 07 evidence) The like prompt never moves the choices after they show. The app reads the listing while the turn that makes the prompt due still runs. The prompt takes its place as that turn settles, as a card does. If the answer comes later, the prompt waits for the next settled turn.
- **D30.** (ticket 02 question) Cancel on the Semantic Model turns off every active use, whoever started the download. Cancel and Delete both answer Help's own question. Other downloads keep their own Cancel.
- **D31.** (ticket 02 question) Only the four game settings trigger the automatic retry: Memory Priority, Scene Recall, Semantic Lore and Diary Priority. Help keeps its own try when its window opens.
- **D32.** (ticket 02 question) When no active setting uses the model as setup opens, the line starts off and nothing downloads. On then sets Memory Priority and Semantic Lore to their defaults and starts the download.
- **D33.** (ticket 02 question) One device record says that the player was told. The app sets it when the Semantic Model line or the notice is on screen, not when setup opens. So a desktop player who leaves setup before the last step gets the notice later.
- **D34.** (ticket 05 question) The shared part is the two choice rows. In the AI setup window during play, Continue stays off until a pick, then applies it and closes the window. Escape and the X do what Wait does. What follows the window today still follows it, and the app sends no turn that it does not send today.
- **D35.** (ticket 05 question) After Download, the window stays on the progress view when the download pauses or fails, with Resume or Retry, the two choices and a link back to the model list. A window that opens later clears an old failure and starts on the list (D27).
- **D36.** (ticket 05 question) A failure does not end the return record. The next launch tries a cut or a failed download once. It does not load again a model whose load failed: the player presses Retry.
- **D37.** (ticket 05 question) While the return record exists, the switch notification replaces the ready notification, and it shows when the switch happens.
- **D38.** (ticket 05 question) These end the return record: any pick in the preset selector, a new preset, and a change to Formamorph AI by any route, the automatic one after a subscription included. A prompt's own endpoint does not. Discard or Delete of the waited model ends it too. When the player loads another local model by hand, the switch goes to that model.
- **D39.** (ticket 05 question) The switch waits for the running turn, that turn's background passes and a running scene image. It does not wait for older turns that still need summaries. A started request finishes on its own AI.
- **D40.** (ticket 05 evidence) After a normal quit during a load, the next launch loads the model again. After a crash or a forced exit during a load, the player presses Retry (D36).
- **D41.** (ticket 05 evidence) The switch does not wait for a background pass that a rate limit has paused. That pass later runs on the player's own model.
- **D42.** (ticket 06 question) Download on another model in step 1 pauses the first download, keeps its partial file and starts the new one. Everything after follows the new model.
- **D43.** (ticket 06 question) Once a download exists, running, paused or failed, step 1 shows no Later. Continue leads to step 2, which offers the Demo AI in each of those states.
- **D44.** (ticket 06 question) The starting step is fixed when setup opens. A flow that starts at step 3 is one step: no step bars, no Back and no AI line.
- **D45.** (ticket 06 question) When the player's active AI changes during setup, for example to Formamorph AI, setup moves to step 3 with no AI part, and leaving it does not touch the AI. A running download continues.
- **D46.** (ticket 06 question) When the model is ready before the player leaves step 3, the game starts on it, also after "play now". No switch is remembered.
- **D47.** (ticket 03 question) Turn Off closes the notice at once, so the notice has no On again. D13 now covers setup only.
- **D48.** (ticket 03 question) A dialog hides the notice, and it returns after. A game, another screen or a reload closes it for good and keeps the model. Cancel, Delete or turning its settings off by hand closes it too. When the download ends, it stays and shows the model as ready until the player answers.
- **D49.** (ticket 03 question) Only the four game settings of D31 make the notice due. It needs an intro record from before this launch, so a new player who leaves desktop setup early gets it at the next launch.
- **D50.** (ticket 03 question) The order on the main menu is event poster, new-translation notice, CUDA offer, this notice, backup reminder. A notice on screen keeps its place. This notice also waits for the menu tutorial.
- **D51.** (ticket 03 question) The notice uses the approved corner place of the New-Translation Notice. It may cover world tiles, moves nothing, and ignores clicks for the double-click guard time after it appears.
- **D52.** (ticket 10 question) The totals count the answer a player leaves with, not each click. "Demo now" and "wait" count at Continue on step 2, and nothing counts there when the model is ready. "Download" counts at the Download button, not at Continue. "Turned off" in setup counts when setup closes with the line off because the player turned it off there. A line that starts off (D32) counts nothing.
- **D53.** (ticket 10 question) The source is desktop setup on every desktop build, whatever step the flow starts on, also after D45. "Failed" counts only while the setup line or the notice shows the failure.
- **D54.** (ticket 10 question) The notice counts one answer. "Kept" is Keep It, or leaving the main menu with the notice open. "Turned off" is Turn Off, or the notice closing because the player canceled or deleted the model or turned its settings off by hand. A reload or a quit counts nothing.
- **D55.** (ticket 10 question) The policy has two copies: the public page in this repo, which ticket 10 changes, and the server's file, which the app shows. The spec session changes the server's file with the same words after the user approves them. It is published without a new accept before the release. The list of how long we keep things names the totals, which stay with no end date.
- **D56.** (fix before the close) The shell decides at the end of a download whether the model loads. It loads only while something uses the Built-In Engine, and only if the player loaded no other model by hand during the download.
- **D57.** (fix before the close) The AI setup window keeps the height of its download steps when the model is ready, so no button moves by itself.
- **D58.** (close review) Loading a save takes an open like prompt down when the save is of another world, or has fewer turns than the prompt needs (D23). A regenerate keeps it.

## User Stories

**A new player on desktop**

1. As a new player, I want one question at a time, so that I know what to do next.
2. As a new player, I want to see which model suits my computer, so that I can press Download without research.
3. As a new player, I want to open the full list of models, so that I can pick another one.
4. As a new player with little VRAM, I want to hear that Formamorph AI needs no download, so that I can choose better narration.
5. As a new player, I want to put the AI choice off, so that I can look around first.
6. As a new player, I want the download to run while I read on, so that I lose no time.
7. As a new player, I want to start on the Demo AI while my model downloads, so that I can play now.
8. As a new player, I want each choice to say whether my story text goes online, so that I can decide about my privacy.
9. As a new player who wants privacy, I want to wait for my own model, so that no story text leaves my computer.
10. As a waiting player, I want to see the progress on every step after the download starts, so that I know how long it takes.
11. As a waiting player, I want to browse worlds meanwhile, so that waiting is not dead time.
12. As a player whose download stopped, I want to retry from where it stopped, so that I don't start over.
13. As a player whose download stopped, I want to switch to the Demo AI, so that a bad connection does not block me.
14. As a player who went back, I want my earlier answers kept, so that I can change one thing.
15. As a player whose model is already loaded, I want setup to skip the AI steps, so that it asks nothing I have answered.
16. As a player on the Demo AI, I want the game to move to my model when it is ready, so that I don't have to remember it.
17. As that player, I want a notification about the switch, so that I know my text now stays on my computer.
18. As that player, I want the switch to wait for the turn to end, so that no turn breaks.
19. As a player who picked another AI meanwhile, I want my pick to stay, so that the app does not overrule me.
20. As a player who chose Later, I want Play Emberwatch to work, so that setup does not come back when I press Play.

**A new player on any platform**

21. As a new player, I want one main button that starts a good world, so that I play within seconds.
22. As a new player, I want Browse Worlds beside it, so that I can choose for myself.
23. As a new player, I want to know that a small model downloads, so that nothing happens behind my back.
24. As a new player, I want to turn it off in the same place, so that I need no search in Settings.
25. As a player who turned it off by mistake, I want to turn it on again, so that I get the same settings back.
26. As a player with no connection, I want setup to continue without that model, so that a small part never blocks the start.
27. As a mobile player, I want the main button on top and in reach, so that one hand is enough.
28. As a player who double-clicks, I want the second click to do nothing, so that I never answer a step I did not read.
29. As a keyboard or screen reader player, I want focus, step position and progress announced, so that I can finish setup.
30. As a player who deleted Emberwatch, I want setup to respect that, so that it does not come back.
31. As a player of a build with no community server, I want the same line about the download, so that I am told too.

**An existing player**

32. As an existing player, I want one notice about the new download, so that I know why it runs.
33. As an existing player, I want Turn Off in that notice, so that the choice takes one click.
34. As an existing player who already has the model, I want no notice, so that I am not asked about something settled.
35. As an existing player who turned its settings off, I want no notice, so that my choice stands.
36. As an existing player, I want the notice to wait for What's New and events, so that they don't stack.

**Every player in play**

37. As a player, I want time between offers, so that the story stays in front.
38. As a player, I want the like prompt to follow the same gap, so that it does not follow a card at once.
39. As a player whose download failed, I want the app to try again by itself, so that I need no action.
40. As a player who opens Help, I want no question about Semantic Search, so that I get to my own question.

**The team**

41. As the owner, I want a daily count per setup step, so that I can see where new players stop.
42. As the owner, I want desktop and one-step setup counted apart, so that the numbers compare like with like.
43. As the owner, I want the count to hold no address, Install id or account, so that the privacy promise stands.
44. As a player who reads the privacy policy, I want it to name these counts, so that it is true.

## Implementation Decisions

**One rules module.** The pure first-time rules module answers every "is it due" question: setup, the starting step, the notice, each card, the like prompt's turn in the queue, and whether an automatic download may start. Callers read facts and render the answer.

**Startup order.** Intro, age gate, profile merge offer, restore offer, setup, What's New, then the one-time notices. The AI setup step leaves this list, because setup contains it. The Semantic Model notice joins the notices that wait in line on the main menu.

**Setup window.** It is a full-screen dialog in the shape of the prototype's version C:

- The Emberwatch image fills the screen. Text over it is always light on dark.
- Content sits bottom left: step bars, a large title, one line, a translucent panel, then the standard footer under the panel, on the image.
- The main action is far right, with the other choice left of it. Back stands apart on the left. On mobile the main action is on top.
- The step bars and Back are absent when there is one step.
- Footer buttons ignore a click for the app's usual double-click guard time after a step change.
- A control that updates by itself keeps its height, so progress never moves a button.

| Step | Panel | Footer |
|---|---|---|
| 1. Choose an AI | Low-VRAM Formamorph AI card when due. The recommended model, or the full list grouped by fit. The GPU line. | Later · **Download** (Continue when that model already downloads) |
| 2. Play now or wait | Model progress with Retry. Two choices: the Demo AI now, or wait. | Back · **Continue** (off until a choice) |
| 3. Emberwatch | Desktop: model progress, or the Demo AI line. All: the Semantic Model line with its status. | Back · Browse Worlds · **Play Emberwatch** |

Step 2 offers no choice when the model is ready. It says so and Continue is on. The step does not advance by itself, because the player could be about to press a button.

**Shared AI step.** The model choice, progress, retry and Demo AI choice read one download state outside any window. Setup and the AI setup window during play share that state and the two choice rows (D34); each window has its own layout. The window keeps its other branches: an endpoint that does not answer, an unknown model, a blocked embed, and an engine that is down. The progress and ready notifications move with the state, so closing either window hands over the same way.

**Return to the player's own model.** A small device record says that the Demo AI is temporary. A watcher near the app root reads it with the engine's state and the turn's state. When the engine is ready and no turn, background pass or scene image runs (D39), it selects the Built-In Engine, clears the record and shows one notification. At the next launch, a download that the app's exit cut or that failed is tried once while the record exists, unless the player paused it (D36).

**Semantic Model choice.** One module turns the model on and off as a whole. It goes through the existing downloads module, so the Downloads list, the progress circle and Settings show the same state. Setup and the notice both use it. In setup, it keeps the values that Off changed for as long as the window is open. The notice has no On (D47).

**Automatic retry.** The app tries again when all of these hold: an active setting uses the model, the files are not on the device, no load runs, and setup or the notice has told the player. The triggers are the browser's "online" event and a story that opens. A failed try waits for the next trigger. It never loops on a timer.

**Card gap.** One device record holds the count of player turns since a card or like prompt last showed. The existing turn counter adds to it, so the opening, a regenerate and a loaded save do not count (First-Time Flow Q31). The like prompt joins the one card slot and keeps its own trigger.

**Help window.** The offer card goes, with its state, its copy and its place in the three chat styles. The setting and its download row stay.

**Totals.** The totals route accepts new step names from a fixed list, apart from the Formamorph AI offer steps:

| Source | Steps |
|---|---|
| Desktop setup | shown, download, later, demo now, wait, play, browse |
| One-step setup | shown, play, browse |
| Semantic Model in setup | turned off, download failed |
| Semantic Model notice | shown, turned off, kept, download failed |

Each is sent once per device, with no body or credential, and only from builds that report usage. Escape counts as browse. The offer's own steps and their numbers do not change. The Usage tab and the weekly Summary show the new steps in a group of their own. The server lands first, because it refuses a name that it does not know.

**Privacy policy.** Its section on counting names these steps in the same change that starts sending them. The policy needs no new accept, as before (First-Time Flow Q41).

**Dev routes.** Each setup step and state, and the notice, gets a dev route.

**Design System.** The full-screen setup becomes a named pattern with a showcase entry. The user approved its look through the prototype.

**Copy.** All text is written from the Writing Guide in the user's words. The prototype's text is a placeholder.

**Exports.** No export shape changes. The new records are per device.

## Prototype

- **Question:** what should the joined first-time setup look like?
- **Verdict:** World First with the full-screen image, then One at a Time, then version C, "On the Image". The user picked each one.
- **Where:** branch `prototype/first-time-setup`, commit `096b9822c`. Round one is `30179c5b7` and round two is `453e2ee58`.
- **Run:** the launch entry `prototype-first-time-setup`, then `/?setup=C#dev?view=mainMenu`. Add `machine=desktop|low|web`, `ai=choose|downloading|failed|loading|ready`, `sem=downloading|ready|failed|off` or `screen=notice`.
- **Not checked there:** the desktop steps at mobile width, keyboard and screen reader use, and every state in version C.

## Testing Decisions

A good test here plays a player: given these facts and this action, what shows and what is stored. It does not check which component drew it. Each guard is proven by putting its bug back.

| Seam | What it proves | Exists |
|---|---|---|
| First-time rules module | Every due rule, the gap across cards and the like prompt, the priority on one turn, and when a download may start | Yes, extend |
| Startup sequence | The order, one flow per player kind, the notice's place in line, a build with no community | Yes, extend |
| Setup window, over a fake engine and fake downloads | Steps per platform, the starting step, each failure, what each way out stores, the double-click guard | New, modeled on the AI setup window's tests |
| Semantic Model choice, over the real downloads module with a fake client | Off, on again, cancel, failure, retry on "online" and on a story | Extends the downloads tests |
| Story cards | One slot for all cards and the like prompt | Yes, extend |
| Return to the player's own model | Ready in a turn, on the menu, after a restart, after a manual pick, after a pause, after a discard | New, a hook test |
| Server totals | New names count, unknown names are refused, the offer numbers stay | Yes, extend |
| Browser test of the first-time path | A fresh web profile reaches a first game, and the cards keep their gap | Yes, extend |

The existing browser test reaches the Formamorph AI card at turn 5. That moves to turn 8. The test plays the extra turns and must not seed the count.

Copy, contrast and layout are checked in the live preview in both themes, on desktop and mobile. The real download, load and switch need one run on the desktop build.

## Out of Scope

- What's New, event posters, contests and backup reminders.
- The intro, the age gate, and the profile merge and restore offers.
- The menu tutorial and the Authoring Tour.
- New offers, and new text or art for the Formamorph AI cards.
- Character Mentions and Text to Speech models. They stay opt-in.
- A totals step for the Character Mentions card (Character Mentions Q52).
- A general rule for which AI a world uses.
- Existing players who never set up an AI. They keep the window during play.

## Earlier Rulings

| Ruling | Now |
|---|---|
| First-Time Flow Q17, Q21, Q22, Q23, Q36 | Stand. The step moves into the full-screen setup. |
| First-Time Flow Q37 | Narrowed: no outside press exists. |
| First-Time Flow Q4, Q6, Q44, Q52, Q66 | Stand. |
| First-Time Flow Q11 | Stands. Emberwatch is the first world. |
| First-Time Flow, card at 5 Demo AI turns | Stands, and the gap can delay it. |
| Character Mentions Q52, Q55 | Stand, and the gap joins them. |
| Guide Open and Search, the Semantic Search card and its Q5 | Replaced by Q10. Semantic Search still turns on by itself when the model is on the device. |
| AI Setup Gate Redesign | Its model list, progress and notifications stand and move into the shared AI step. Its first-launch window goes. |

## Further Notes

**Order of work.** The release needs only the first two parts (Q9):

1. The Semantic Model choice, the full-screen Emberwatch step on every platform, and the rule that no story downloads first (D11). Until part 3 lands, desktop still opens the AI setup window before this step.
2. The notice for existing players, and the retry.
3. The desktop AI steps and the shared AI step.
4. The return to the player's own model.
5. The card gap, and the end of the Help card.
6. The totals: server, client, reports and privacy text.

**Name.** Do not call this "Setup Gates". That name belongs to the module that decides what a new game starts with.

**Risk.** Loading a model stalls the GPU for a moment. With the switch, that can now happen during Demo AI play. Check it in the desktop run.
