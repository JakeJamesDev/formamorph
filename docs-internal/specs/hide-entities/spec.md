# Spec: Hide Entities

Status: done
Status note: 2026-12-14. Tickets 01–04 done, last landing 7011bf78e. Review: three gaps fixed by ticket 04; gap round clean. 1 gap deferred to the backlog. Gates green on 2026-12-14.
Spec session: hide-entities — spec

## Problem Statement

The Entities tab lists people under Also Here: they stand at the player's location but take no part in the story right now. The AI still knows they are there and can bring them into the scene. The player has no way to keep one of them out of it.

Remove exists only for characters the story invented, and it deletes them from the playthrough. The player wants someone out of the way for now, not gone.

## Solution

Each Also Here row gets an eye button. Clicking it hides the entity: its row stays in place with muted text, and the rest of the game treats the entity as **Away**. Clicking the eye again shows it.

The entity still exists. Its stats, traits and scripts run, and its **Routine** plays on, so it can walk off while hidden. The hide ends by itself when the entity leaves, when the player leaves, or when the player names the entity in an action.

## Rulings

Settled with the user:

- **Q1 End of a hide.** A hide ends when either the entity or the player leaves the location. It never carries over to a later meeting.
- **Q2 Named again.** The player naming a hidden entity in their own action ends the hide. Narration that names it does not.
- **Q3 What scripts read.** A hidden entity has no location, as with Away. Scripts, the AI and the map agree.
- **Q4 Control.** An eye button on the row toggles the hide. A hidden row has muted text and stays in the Also Here list. There is no separate Hidden group in this version; that can change after use.
- **Q5 Also Here only.** An In Scene row has no eye button.
- **Q6 Not while following.** A follower can't be hidden.
- **Q7 Every copy.** Hiding a **Generic** entity hides all its copies at that location.
- **Q8 Test seams.** The position step, presence and places, and the Entities tab.

Filled in by this spec, not asked. Each follows from a ruling or from existing behavior:

- **D1** A copy of a hidden Generic entity that arrives while the hide is on is hidden too. The hide ends when no copy is left there.
- **D2** A script that moves a hidden entity to another location ends the hide, as any departure does. A script that moves it to the player's location, or makes it follow the player, also ends the hide: the author placed it there on purpose.
- **D3** A hidden entity that narration names is not recorded as taking part in that turn. Otherwise showing it again would jump its row to In Scene, away from the cursor.
- **D4** The eye button is disabled while a turn runs, and is absent when the player views an earlier page.
- **D5** Hides are part of the turn's saved state. A rewind or a reroll restores them as they were at that point.
- **D6** (ticket 01) A hide or show made between turns is also written to the current page's snapshot, as a manual stat edit is. A reroll of the next turn keeps it, and the page shows the hides as the player left them.
- **D7** (ticket 01) Undoing an Action List entry keeps the live hides when the player stays at the same location. Undoing a travel brings back the hides from before it. Walking back on the map before sending is the same undo: no turn passed, so the player never left in the story and Q1 does not apply.
- **D8** (ticket 01) The eye never changes the entity view. A hidden entity still counts for the view's fallback pick. The view sits above the list, so a change there could remove it and move the eye away from the cursor.
- **D9** (ticket 03) Naming uses the app's matching for player actions over the entities hidden here, plus the story alias a stranger's row shows. The show happens at send, before the Before the AI scripts, so they read the entity as here.
- **D10** (ticket 03) D3 covers the stored participants and the live scene list, so that turn gives a hidden entity no diary, stat request, choices entry or scene image. Hidden means hidden when the narration request was sent, even if the entity leaves in the same turn. An edit of a stored narration applies D3 with the hides its turn ran with, not with eye clicks made afterward.
- **D11** (ticket 02) After an engine step, a hide stays only while a body stands there that did not leave in that step: it stayed, or it walked in. A body that left and came back does not keep the hide on by itself.
- **D12** (ticket 02) A narration call's hold still counts while hidden. A called-over entity on Wander or Patrol leaves on the first step after the hold ends. On a Stay row there is no hold, so it leaves on the next step.
- **D13** (ticket 03, approved by the user) A stored turn keeps the ids hidden when its narration request was sent, in an optional field that is omitted when empty. Every later read of that turn's participants uses it for D3 and D10: the commit, the Mention Reading merges and an edit of the narration. An old save reads as nobody hidden. This is a second additive save-shape change.

## User Stories

1. As a player, I want an eye button on each Also Here row, so that I can hide someone without opening a menu.
2. As a player, I want a hidden entity's row to stay where it was with muted text, so that I can see who I hid.
3. As a player, I want a second click on the same eye to show the entity again, so that a wrong click costs nothing.
4. As a player, I want the eye icon and its label to say whether the click will hide or show, so that I know what it does.
5. As a player, I want hiding to keep the entity in the world, so that I don't lose its history, stats or memories.
6. As a player, I want the AI to stop treating a hidden entity as here, so that the story leaves it out.
7. As a player, I want narration to be unable to call a hidden entity over, so that the AI can't undo my choice.
8. As a player, I want a hidden entity to stay hidden when narration mentions it, so that a stray mention doesn't bring it back.
9. As a player, I want a hidden entity to appear when I name it in my action, so that I can talk to it without clicking the eye first.
10. As a player, I want the turn that names a hidden entity to already treat it as here, so that the reply makes sense.
11. As a player, I want naming a stranger by the label I see to show it too, so that I don't need a name I haven't learned.
12. As a player, I want a hidden entity to keep to its Routine, so that it can walk to its next place while I stay here.
13. As a player, I want a hidden entity that has left to be found at its new place as normal, so that I don't have to remember who I hid.
14. As a player, I want a hide to end when I leave, so that the entity is there as usual when I come back.
15. As a player, I want a hidden entity that stays in one place all day to remain hidden until I leave or show it, so that shopkeepers and guards behave predictably.
16. As a player, I want one click to hide every copy of a Generic entity here, so that the row and the world agree.
17. As a player, I want copies of that entity at other locations to be unaffected, so that the hide stays local.
18. As a player, I want no eye button on In Scene rows, so that I can't remove someone from the middle of a scene.
19. As a player, I want no eye button on followers, so that hiding never conflicts with following.
20. As a player, I want to hide a character the story invented, so that I have a choice other than Remove.
21. As a player, I want to open a hidden entity's details by clicking its row, so that hiding doesn't block reading.
22. As a player, I want the map to leave a hidden entity off my location, so that it matches the panel.
23. As a player, I want my hides saved, so that they survive closing the game.
24. As a player, I want a rewind or a reroll to restore the hides of that point, so that the cast matches the story.
25. As a player, I want an earlier page to show who was hidden then, so that history reads correctly.
26. As a player with an old save, I want it to load with nobody hidden, so that nothing changes for me.
27. As a keyboard or screen reader user, I want the eye to be a labeled button that reports its state, so that I can use it.
28. As a mobile player, I want the eye to be easy to tap without opening the entity's popup, so that the two don't conflict.
29. As an author, I want scripts to read a hidden entity as having no location, so that a script doesn't act on someone the player put aside.
30. As an author, I want a hidden entity's stats, regen, traits and scripts to keep running, so that my world's simulation doesn't pause.
31. As an author, I want my script's move or follow to bring a hidden entity back when it places it with the player, so that my events still happen.
32. As an author, I want hides to leave the authored world and its export untouched, so that a playthrough never edits my world.

## Implementation Decisions

**The stored hide**

- Runtime state gains one record: entity id to the location id where it is hidden. This one shape covers a **Unique** entity, a Generic entity's copies, a runtime character and an entity with no kind.
- It lives in the gameplay state beside the positions and is written to each turn's snapshot. The field is optional and omitted when empty. An old save reads as no hides. No version bump and no migration.
- This is an additive save-shape change. The world export does not change.

**Masking the Position**

- The stored positions keep the true place. The hide is applied where **Position** is answered: an entity hidden at a location does not stand at that location. The Entity Places module owns this rule, so every reader of Position gets it.
- The standings that readers pass to that module carry the hides, so a reader can't forget them.
- Script input builds its places from the position book directly, not through that module. It must apply the same mask for Unique and Generic entities.
- A hidden entity keeps its place in every context that needs no location, such as the entities known here (Entity Routines Q23).
- Any other code that reads a stored position directly for "who is here" goes through the masked answer. The engine, the save and the hide itself are the only readers of the true place.

**The position engine**

- Today an entity at the player's location never moves until the player leaves. That rule does not apply to a hidden entity.
- The replay also stops when an entity stands at the player's location. For a hidden entity, the replay runs through that location until it first leaves. If it walks back within the same step, it stops there and is visible, since its departure ended the hide.
- An overdue move happens on the next engine step. An entity that narration called over and the player then hid goes back to its **Schedule** once its hold ends (D12).
- Idle times, holds and Patrol stops keep their current meaning.
- An entity with no kind has no Routine, so only the player leaving, naming it or the eye ends its hide.
- Narration can neither call a hidden entity over nor start its follow, the same refusal an Away row gives. It gets no location request; ticket 01 owns that part with the other direct readers of a stored position.

**Ending a hide**

- After each engine step and each player move, a hide is dropped when the player is not at its location or when the entity has no body there.
- A script move to the player's location and a script follow drop it (D2).
- When the player sends an action, hidden entities it names are shown before the turn's requests are built. Matching uses the app's existing name matching for player actions, which ignores case. An unmet entity matches by the label its row shows.
- A turn that fails or is canceled restores the hides it started with, as it does for the rest of the turn's state.

**The panel**

- Scene Presence reports hidden rows. Also Here lists the quiet entities here plus the hidden ones, in cast order, so a toggle never moves a row.
- A hidden entity is never In Scene, and narration that names it does not record it as a participant (D3).
- The other sets keep their meaning: a hidden entity can still be met and known.
- The shared entity row gains the eye button and a muted state. On a runtime character's row it sits beside Remove, and Remove keeps its place.
- Clicking the eye does not select the row or open the popup.
- The muted text must stay readable on a selected row and in both themes.
- Copy follows the Writing Guide. "Hide" and "Show" are the working words. The Also Here help topic gains a line about hiding.

**Glossary**

- The first ticket adds the term **Hide**: the player's temporary choice to treat an entity at one location as Away. The **Away** entry lists "hidden" as a word to avoid, so the new entry must state the difference: Away is authored in a Schedule, a hide is the player's and is temporary.

## Testing Decisions

Good tests here check what the player, the AI and scripts can observe. They don't check how the hide is stored. Each guard must fail when its rule is removed.

**1. The position step.** Prior art: the position engine and position play tests.

- A hidden entity on Wander, Patrol and a timed Stay row leaves the player's location when its move is due. The same entity, not hidden, stays.
- A hidden entity whose row turns Away leaves, and its hide ends.
- A hidden entity on an all-day Stay row stays hidden over several days.
- The hide ends when the player moves, and the entity is visible when the player returns.
- An entity that leaves and comes back within one step is visible.
- One of two Generic copies leaves: the hide stays. Both leave: it ends.
- A narration pull and a narration follow are refused. A script move to the player and a script follow end the hide.

**2. Presence and places.** Prior art: the Scene Presence, Entity Places and entity presence tests.

- A hidden entity is not here, nearby or In Scene, and is still met and known.
- Its row stays in Also Here in the same order.
- The AI's roster, the map's cast and script input all leave it out, for a Unique, a Generic, a runtime and a no-kind entity. One shared case list covers all four.
- A Generic entity hidden here still stands at its other locations.

**3. The Entities tab.** Prior art: the game panels tests and their harness.

- The eye hides and shows. Its label and pressed state change, and the row keeps its index.
- In Scene rows, followers and the persona have no eye. It is disabled during a turn and absent on an earlier page.
- The eye does not open the popup.

**Existing suites that cover the rest**

- The save suites: a round trip keeps the hides, an old save loads with none, and a rewind restores the older ones.
- The turn pipeline tests: an action that names a hidden entity sends a request with it here, and narration that names it records no participant.

**Probe**

- Measure how often narration brings back a hidden entity that appeared in recent story text. Run it on the cloud default, 5–12 runs per arm, with a control in each batch. This spec changes no prompt text. If the rate is a problem, bring the numbers to the user before any prompt change.
- Follow-up, 2026-12-14: listing the hidden entity on the roster as Away makes it worse. With three turns since she appeared, 12 runs per cell, narration put her in the scene 29/36 with the Away line, 13/36 with no line, and 29/36 with nobody hidden. The action about the tide went from 0/12 to 12/12. A hidden entity stays off the roster. Run `hidden-return/2026-12-14T21-50-46-549Z`.

**UI check**

- Click the eye twice at the same point and confirm that the second click undoes the first. Check both themes and a mobile width.

## Out of Scope

- A separate Hidden group or a count of hidden entities.
- Hiding In Scene entities, followers, items or locations.
- A hide that lasts across locations or for the whole playthrough.
- An author setting that forces or forbids hiding.
- A script function that reads or sets a hide.
- A prompt that tells the AI someone is hidden, or narration of the entity leaving.
- Removing a hidden entity from past story text or memories.

## Further Notes

- The main risk is recent story text. A hide changes what the AI is told about the present, not what it already wrote. Limiting the button to Also Here keeps most cases clear of it, because those entities took no part in the last three turns at this location.
- Related specs: Entity Routines (Away), Scene Presence (In Scene and Also Here) and Entity Places (the Position answer).
