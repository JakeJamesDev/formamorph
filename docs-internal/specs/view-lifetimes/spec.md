# Spec: View Lifetimes

Status: done
Status note: 2026-12-28. Tickets 01-03 landed, the last at 6433d89bb. The review found two gaps, both fixed in 47d953d06. 1 gap deferred to the backlog. Review: spec text corrected. Gates green on 2026-12-28.
Spec session: view-lifetimes — spec

Every value of the Game View Store and every run handle states how long it lasts: the session, the play or the turn. A load, a roll back, a regenerate and a send end values by that list, so none of them forgets one.

This spec comes from the architecture review of 2026-12-27, candidate 1.

## Problem Statement

The player loads a save during play, and parts of the old play stay on screen.

- The "move there" banner of the old story still shows. Go moves the player to a place that the loaded world does not have.
- The action box still holds the text typed for the old story.
- The page can stay on an older turn instead of the latest one.
- A slash-command preview can stay over the loaded story.
- The AI context viewer lists the old play's requests as current ones.
- The Traits tab keeps the old search, which can hide every trait of another world.
- Read-aloud of the old story plays on, and late old narration can replace the text that read-aloud and the next save use.
- A save that waits for a script can write the loaded story over the old story's slot.

A roll back has a smaller form of the same fault: the move offer of a discarded turn stays. So does a regenerate that reopens the action box and waits for Send.

The cause is one fault class. The Game View Store has 56 values and the run-control holder has 31 handles. Each action clears its own hand-written subset. A new value is easy to forget, and nothing reports it. One such fault was fixed on 2026-12-21 with one more reset.

A roll back also leaves the action box as it was. A player who goes back to change what they did must type the action again.

## Solution

Each value gets one **View Lifetime**, and each action ends values by lifetime. A value without a lifetime fails the typecheck.

For the player:

- A loaded save opens clean: its latest page, an empty action box with the save's own images, no old move offer, no old preview, no old requests, no old search, no old sound.
- A roll back puts the action that followed the chosen turn back in the box, with its images, ready to edit and send.
- A save pressed before a load keeps the story it was pressed for.
- No control can put the player in a place the world does not have.

## Rulings

| # | Ruling |
|---|---|
| Q1 | One table gives each Game View Store value and each run handle a lifetime. A missing entry fails the typecheck. The rejected option was about ten direct resets. |
| Q2 | A load clears the typed text in the action box. The images already come from the save. |
| Q3 | A load clears the AI context viewer's turn list. |
| Q4 | The shared location check refuses a place the world does not have. Today only Go can reach it with a missing place: travel and scripted moves look the place up in the world first. |
| Q5 | A roll back fills the action box with the action of the turn that followed the chosen page. It replaces what was typed. |
| Q6 | A load resets the Traits tab's search and open groups. |
| Q7 | The term is **View Lifetime**, with the values session, play and turn. |
| Q8 | A roll back returns the text and images only, never the Action List. |
| Q9 | Tests sit at the existing action tests. No new seam and no new mounted test. |
| Q10 | A load resets the AI context viewer's own controls: search, page, open rows, highlight mode and filters. |
| Q11 | A load stops the old story's read-aloud. Audio still being made for it is dropped. |
| Q12 | A manual save that still waits when a load applies writes the old story as it stood at the press. |
| Q14 | The rewind dialog says: "The action you sent after this turn goes back in the action box and replaces anything typed there." The number Q13 was the ticket split. |

## User Stories

1. As a player, I want a loaded save to drop the old move offer, so that Go never uses a place from another story.
2. As a player, I want the old offer's followers dropped with it, so that no character of the old story comes along.
3. As a player, I want a loaded save to open on its latest page, so that I continue where the save stands.
4. As a player, I want a loaded save to empty the action box, so that I never send old text into another story.
5. As a player, I want the images waiting in the box to be the save's own, so that text and images follow one rule.
6. As a player, I want a load to end a slash-command preview, so that I see the loaded story.
7. As a player, I want a load to reset the Traits tab's search, so that no trait of the loaded world is hidden.
8. As a player, I want the open tab and the panel layout to stay after a load, so that my screen does not rearrange.
9. As a player, I want a Go that I pressed during the old turn's landing to end with that turn, so that it never moves me in the loaded story.
10. As a player, I want a load to stop the old story's read-aloud and keep my voice settings, so that I hear only the loaded story.
11. As a player, I want scene images in a loaded world to use that world's tags, so that pictures match its characters.
12. As a player who reads the AI context, I want a load to clear the old requests, so that I read only the loaded play.
13. As a player who reads the AI context, I want the viewer's search and filters reset on a load, so that they hide nothing of the new play.
14. As a player, I want a roll back to put my next action back in the box, so that I can change it and send it again.
15. As a player, I want that action's images back too, so that I do not attach them again.
16. As a player, I want a roll back over several turns to give me the action right after the chosen turn, so that it fits where the story stands.
17. As a player, I want the Action List empty after a roll back, so that the game stands exactly at the chosen turn.
18. As a player, I want the rewind dialog to say that my next action returns to the box, so that I know my typed text is replaced.
19. As a player, I want a roll back to drop the discarded turn's move offer, so that I am not offered a move that no longer fits.
20. As a player, I want a regenerate that waits for Send to drop the old offer, so that I cannot take it before I send.
21. As a player in Chat layout, I want Rewind to Here to act the same as in the page layout, so that I learn one rule.
22. As a player, I want a failed load to change nothing, so that my open game stays as it was.
23. As a player, I want a load during a running turn to end that turn, so that nothing of it lands in the loaded story.
24. As a player, I want the game to refuse a move to a place the world does not have, so that no later stale value can strand me.
25. As a maintainer, I want a new view value without a lifetime to fail the typecheck, so that I cannot forget it.
26. As a maintainer, I want one place that says what a load, a roll back, a regenerate and a send end, so that I read one list.
27. As a maintainer, I want a new value to fail the typecheck until the tests state its lifetime, so that a wrong mark in the table is caught.
28. As a player, I want a load to leave my other saves as they are, so that a waiting save never overwrites one with the wrong story.
29. As a player, I want a save I pressed before a load to keep the old story, so that I lose no progress.

## Implementation Decisions

### The lifetime module

- One new module in the Game Actions holds two exhaustive maps: one over the Game View Store's values, one over the run-control handles. Each entry is `session`, `play` or `turn`.
- Its interface is two calls: end the turn, and end the play. Ending the play also ends the turn. Each takes the view store and the run control.
- An ended value returns to the default that the store's or the holder's own factory gives. The module holds no second list of defaults. Each call makes fresh maps and sets.
- View values end in one store landing, so panels see one change.
- The held panel actions have the play lifetime, but the module does not end them. The load clears them itself. See "Order" below.
- The module does not abort, stop or settle anything. See "Order" below.

### The lifetimes

| Lifetime | Game View Store values |
|---|---|
| Session: counters | save loads, committed turns, landed turns, command run id |
| Session: the player's layout | active tab |
| Session: kept current by their own writer | the four viewed look and sound values, the read-aloud playback values, the voice model values, list busy, passes running, AI gate due, body picks, mention pick base, memory reading, shown right tab, dots watching |
| Session: no writer in the app | flashing |
| Play | entity and location image index, pending attachments, action box text, selected entity, Traits tab view, last save name, edit mode, scene image job, its progress and preview, last prompt size, open sent lists, right rail dots, stat callouts, AI context turns, AI context viewer controls |
| Turn | revealing, narration settled, viewed page, live turn id, live images, live quotes, choices ready, AI request type, Tool lookups, command preview and its choices, suggested location |

| Lifetime | Run handles |
|---|---|
| Session | shipped tag vocabulary, turn sequence, command run counter, item run generation |
| Play | play controller, scene image controller, derived scene tags, opening action text, opening session, held panel actions |
| Turn | turn and landing controllers, pending scene image, running turn, stat re-roll and its draft, choices re-roll, choices held, held choices, choices scripted, landing, entity offer, turn reasoning, pending dictionary capture, scene list context, current turn id, command timer, unlanded list, redo turn, tell turn, user turn added |

- A counter never resets. Late work compares against it.
- A value kept current by its own writer is session. A clear would leave it empty until its source changes.
- A comment in the map gives the reason only where the lifetime is not obvious.

### What each action ends

| Action | Ends | Then writes |
|---|---|---|
| Load | the play | the save's image indexes, attachments and save name |
| Roll back | the turn | the next turn's action and images into the box |
| Regenerate that waits for Send | the turn | that turn's action, images and list, as today. Page one with a new Opening Action writes only that text |
| Send, and a regenerate that sends at once | the turn | the new turn's start values |
| New game | nothing | each new game starts on a fresh view store and run control |

- A Stop does not end a turn by this list. It keeps its own put-back.
- A regenerate of page one that draws the same opening changes nothing, so it ends nothing.

### Order

- A value's teardown runs before its reset. Only the plain resets move into the lifetime module.
- The load clears the held panel actions first, right after the loaded state is in. An abort would run them over the loaded story.
- The load then keeps its ordered steps: abort the controllers, abandon the re-rolls, cancel the prompts, end the running turn.
- A manual save that still waits at a load writes the old story and its world as they stood at the press. It does not set the loaded game's save name and adds no line to its log. If the write fails, the save-failed toast still shows. With no load, it still records the state after the script, as today.
- A manual save captures its state at the press, and again after the wait when no load came. The generation of the held panel actions tells the two cases apart.
- An autosave that still waits at a load writes the turn it already captured.
- Every action that ends a turn stops a command preview first, through the existing stop call. That call also cancels its quotes and timer. The save actions get access to it.
- The load, the roll back and the regenerate that waits for Send also reset the narration reveal. The reset empties the narration text, so it runs before the action writes or restores that text.
- The load drops the held choices, so the old turn's close can't release them into the loaded story.
- A narration stream that outlives its play writes nothing to the story. That covers the narration text, the history, the scene list, the images, the choices and the live reasoning. It still stops its own read-aloud and quote reading.
- An action that the embedding model still reads when a load or a Stop comes never enters the history.
- The load stops read-aloud. Audio still being made for the old story is dropped. The voice settings and the voice model stay.
- The cleanup between turns reads the unlanded list and the redo turn. It runs before those handles end.
- The load still does all of this in one block with no wait inside, after the decode (ADR-0025).
- The send ends the turn first, then sets its start values. It must not end the new turn's own values.

### Early Go

- The Playthrough Store's early Go moves from the list a load keeps to the list a load resets. The load aborts the landing that the Go would join.
- The rest of the Save Codec's lists stay as they are.

### Location check

- The shared "can enter" read answers no for an id that the world does not have. Go, travel, the maps and the reach of a turn's move offer all ask it.
- The "is this location on" read stays as it is. Connections, routines and the setup gates also use it, and Q4 does not cover them.

### Roll back prefill

- The action is the user message of the page after the chosen one. The images are those stored for that page's turn. Both are read before the history is cut and the images are pruned.
- The prefill is the last write, so it wins over the typed text and over anything the cleanup puts back.
- A turn that was sent with an Action List and no text gives an empty box.
- The Action List is emptied after the cleanup between turns, so an unsent turn's list can't come back (Q8).
- A roll back or a regenerate whose state restore fails puts the narration text back as it was.
- A roll back marks AI context turns by the ids it drops. A log that starts at a load does not line up with the pages.
- A scene image render writes its progress only while its own abort handle is current. A provider can report after its abort.
- The later page snapshots stay, as today.
- The cleanup between turns can still put an unsent turn's entity Hides back over a roll back. This predates the spec, and no reachable path was found.

### Copy

- The rewind dialog gets one sentence before "This can't be undone.": "The action you sent after this turn goes back in the action box and replaces anything typed there." (Q14). Every shipped locale gets it.
- The player guide's rewind section says that the next action and its images return to the action box.
- The changelog gets three entries: the waiting save, the loaded save that opens clean, and the roll back prefill.

### Not a save change

- No save field, export shape or migration changes.

## Testing Decisions

A good test here runs a real action over real stores and reads the stores afterwards. It never calls the lifetime module directly and never reads a lifetime from it. The tests state each expected lifetime themselves, in one map.

- **Load.** The unmounted save action tests fill some run handles today and compare eight of them. The new test fills every view value and every handle on each load path. It loads, then checks each one against the test map. Session values stay. Play and turn values stand at their default or at the save's value. Two counters go up: save loads and the command run.
- **Roll back and regenerate.** The unmounted turn action setup gets the same fill. After each action, session and play values stay. The exceptions are the box, the marks on AI context turns and the command run counter. Turn values stand at their default. The setup records the preview stop and the reveal reset, so a test can see both.
- **Send.** The same setup proves that no filled turn value reaches the new turn.
- **The test map is exhaustive.** Each row holds a filled value and the expected lifetime. A new value or handle fails the typecheck until the map holds it. A check proves that each filled value differs from its default.
- **Waiting work at a load.** A hold that ends with the play keeps a save, an autosave and a send waiting. After a load, the save's record holds the old story as it stood at the press. The autosave holds its own turn, and the send never runs. No record holds the loaded story under the old save's name.
- **A save with no load.** A save that waits for a script still records the state after it, as today.
- **Late narration at a load.** The narration text stays the save's own after a preview, after a canceled stream and after late sentence rewrites. The history, the scene list and the choices stay the save's own too.
- **Read-aloud at a load.** The load setup records the stop. A generation test proves that old audio still being made is dropped.
- **Player outcomes get their own tests:** after a cross-world load, Go does nothing and the player stays in place; a roll back by one turn and by several turns puts the right text and images in the box and leaves the Action List empty; an early Go does not survive a load.
- **Location check.** The In-Play World tests cover an unknown id for the "can enter" read. The clock action tests cover Go.
- **Guards must bite.** In the module only, move one play value and one turn value to `session` in turn. See the load test and the roll back test fail.
- **Prior art:** the "ends the same handles on all four paths" load test, and the roll back and reopen tests of the turn re-rolls.
- The dialog copy is checked in the preview, in both layouts.

## Out of Scope

- The Playthrough Store's own load lists, except early Go.
- A lifetime for state that lives inside a panel's React state.
- An Action List that returns after a roll back (Q8).
- A redo of a roll back.
- What a Stop puts back.
- The test map that says which values a save holds. It answers another question.
- The other candidates of the review.
- Images that still encode when a load or a roll back runs. They join the new box, as today.
- A manual save that is already being written when a load applies. It still sets its name in the Save box, as today.

## Further Notes

- **Evidence.** A temporary test ran the real save and clock actions on 2026-12-27. After a cross-world load, the offer, its followers, the viewed page, the typed text, the derived tags and early Go all stayed. Go then moved the player to a place the loaded world does not have. The test set the world by hand. Nobody has played this in the app. A second temporary test on the same day reproduced the waiting save: it wrote the loaded story into the old slot. Ticket 01 reproduced the late narration writes with failing tests before the fix.
- **Early Go is history, not design.** The Playthrough Store effort kept it on a load only because the old code never touched it there.
- **Seen, not part of this effort.** Nothing in the app writes the `isFlashing` view value. Only a test does.
- **Size.** Three tickets fit, in this order. First, waiting saves and late narration at a load. Second, the lifetime table with every action, early Go and the location check. Third, the roll back prefill with its copy. Each needs the one before.
