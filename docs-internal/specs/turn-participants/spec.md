# Spec: Turn Participants

Status: done
Status note: Closed on 2026-12-31. Tickets 01–06 landed; the last landing is b166f4667. Review: spec text corrected, one fault fixed in eebcb6a6a. 2 gaps deferred to the backlog. The close's full test run failed once in src/lib/canvasDragSession.test.ts, a speed test outside this effort, and ticket 06 replaced its timing (b166f4667). Lint green.
Spec session: turn-participants — spec

Each stored turn records the id of every **Turn Participant**. A renamed character keeps its past turns, its diary and its place In Scene. A deleted character stays deleted.

## Problem Statement

A player continues a save after the author renamed Grumald to Vexora in the World Editor. The game no longer knows that they are one character. Vexora is not **In Scene** and has no diary. The game describes "Grumald" from the old turns and adds that character again.

A stored turn holds its participants, diaries and script diary lines by name only. Tests on 2026-12-30 in the mounted game gave these results:

| Change after turn 1 | Result today |
|---|---|
| Rename in the World Editor | The character leaves In Scene. The game describes the old name and adds a duplicate |
| Rename by a World Option | The character stays. A later reply that uses the old name counts for nobody |
| Delete in the World Editor | The game describes the character from the old turn and adds it again |

Two unreleased commits, 4becc23a0 and a323943fd, cover a rename by a script, a World Option or a placeholder pin. They look each past name up in that turn's page snapshot, under the world as it is now. An edit of the world leaves no trace there. So they cannot see a rename or a delete in the World Editor.

That lookup is also an optional argument on many readers. A reader that leaves it out compares old names with the current cast, and no check reports it.

## Solution

Each stored turn gains a map from each name it holds to the id of that character. Every reader of past turns gets its current names from one module, which reads the map.

An older save gets its maps when it loads, and keeps them from its next save.

## Rulings

All from the user, 2026-12-30 unless noted.

- **Q1.** Each saved turn gains a field that maps each name to its character's id. The names stay as they are, so an older app version still reads the save.
- **Q2.** A deleted character stays deleted. Past turns and diaries keep the name. The character leaves In Scene, and old turns do not get it described again.
- **Q3.** A new reply that uses a character's old name counts as that character, unless another character has the name now.
- **Q4.** What the AI reads does not change.
- **Q5.** An older save gets its ids on load, by matching each past name to today's cast.
- **Q6.** A new character with a deleted one's name takes over the past turns and the diary.
- **Q7.** When the AI writes a deleted character into a new reply, the game does not add it again. It gets no entry, scene row or diary.
- **Q8.** Duplicates already in a save stay until the player deletes them.
- **Q9.** On an older save's first load, a name that matches nobody is not described, except on the last turn. So a character that a turn introduced while Describe New Characters was off stays without a description.
- **Q10.** The glossary term is **Turn Participant**.
- **Q11.** The tests use two existing seams: the mounted game and the save load. The current past-names tests go away with the code they cover.
- **Q12.** When the author renames an existing character to a deleted character's name, it takes over the deleted one's turns and diary beside its own. This extends Q6. (2026-12-31, after the review)
- **Q13.** An old or deleted name made only of everyday words, such as "Guard", counts only when it is the whole name. So "Guard Vorn" is a new character. (2026-12-31, after the review)

Q3 replaces a choice in a323943fd, which left an old name free for a new character of a later turn.

## User Stories

1. As a player, I want a character the author renamed to stay In Scene, so that the scene continues after a world update.
2. As a player, I want a renamed character to keep its diary, so that it remembers our story.
3. As a player, I want no duplicate under the old name, so that my cast stays correct.
4. As a player, I want the same result for a rename by a script, a World Option, a placeholder pin or the World Editor, so that the cause does not matter.
5. As a player, I want a character to stay the same through several renames, so that no turn is lost.
6. As a player, I want two characters who swap names to keep their own turns and diaries, so that they do not trade pasts.
7. As a player, I want a reply that uses the old name to count for the renamed character, so that it stays In Scene and gets its diary entry.
8. As a player, I want an old name that another character has now to mean that character, so that the current cast wins.
9. As a player, I want a character the author deleted to stay out of my game, so that the world matches the author's update.
10. As a player, I want past turns and diaries to keep a deleted character's name, so that my story stays readable.
11. As a player, I want a deleted character that the AI mentions again to get no new entry, so that it does not return.
12. As an author, I want a character that I delete and build again under the same name to take over its past, so that a rebuild does not cost players their history.
13. As an author, I want to rename characters in an update, so that I can improve my world without damage to saves.
14. As a player, I want an older save to get this protection when I load it, so that later renames work in it too.
15. As a player, I want that load to add no duplicates from old turns, so that an update made before the load does less harm.
16. As a player, I want a new character from my last turn to still get a description, so that the load loses nobody new.
17. As a player, I want Describe New Characters to describe characters from newer turns when I turn it on later, as today.
18. As a player, I want a character that a gate turns off to keep its past turns, so that it returns with its history.
19. As a player, I want my own diary edits and deletes to follow a renamed character, so that I do not repeat them.
20. As an author, I want a line that my script added to a diary to follow the character, so that my script's memory holds.
21. As a player, I want **Regenerate** for a description to read the turns under the old name, so that it has the full story.
22. As a player, I want a re-roll of an older turn to find its characters after a rename, so that their stats move again.
23. As a player, I want a scene image of an older turn to show the renamed character, so that the picture has the right person.
24. As a player, I want the Memory panel to show one diary per character, so that I do not read it in two places.
25. As a player, I want an edit of a turn's story to record its participants again, so that the turn stays correct.
26. As a player, I want an older app version to still open my save, so that I can move between devices.
27. As a maintainer, I want one module to give current names for past turns, so that a new reader cannot forget the rename.
28. As an author, I want an existing character that I rename to a deleted one's name to take over its past, so that the old story still has its character.
29. As a player, I want "Guard Vorn" to be a new character after "Guard" became Ilsa, so that Ilsa is not in scenes she took no part in.
30. As a player, I want a character to get a description again after I regenerate the turn that described it, so that a re-roll loses nobody.

## Implementation Decisions

**The saved field**

- A stored turn gains one optional map, from a name to a character id or null. **This changes the save's export shape.** It is additive, so it needs no new save format. The world file does not change.
- The map covers each name in the turn's participants, diaries, script diary lines and on-screen list, and in the player's diary edits for that turn. Those keep their shape.
- An edit of the story adds names to the map and removes none.
- A name on a turn has one of three states:

  | State | Meaning |
  |---|---|
  | An id | The name belonged to that character, also after it is deleted |
  | Null | An older save's first load found nobody for the name. It is never due for a description |
  | Not in the map | A new name. It can be due for a description, as today |

- Every turn that the new version stores has the map, also when it is empty. The load fills each turn that has no map. A stopped turn holds no names, so it needs none.
- The save type record gets an additive entry if its hash changes.

**Who writes the map**

- The turn commit writes it with the participants. The reading of a reply already matches names to the cast, so it returns ids beside them.
- Each later write of a name to a turn updates the map in the same write: a script's rename at the end of the turn, a script's diary line, a diary pass, an edit of the story and a re-roll.
- A name with no id in the cast takes the id of the one character that has the same name now, ignoring case. This covers null, a gone id and a name that is not in the map (Q6, Q12).
- The game does this on every load, when a turn lands and when a new character gets its description.
- If two characters have the name, it stays as it is. A looser match is made at each read and is never saved, except by the load fill.
- A character that a turn introduced gives its id only to that turn and later ones. A re-roll that drops the character then drops every turn with its id. Earlier turns find it by name.
- The landing still stores the names from the end of the turn. It now renames script diary lines and the map as well.
- A later write uses the name that the turn's map already gives the character. Otherwise it uses the current name.
- If another character has that name on the turn, the write adds a number, such as "Grumald (2)". Only an older app version shows the number while the character is in the cast.
- A numbered name is never an old name.

**The module that reads it**

- One module answers which character a turn's name means and what that character's name is now. No reader of past turns takes the lookup as an optional argument, so none can be called without it. The reading of a reply takes the old names as an optional input (`OldNames`): a caller with no history has none.
- The lookup order is in three functions. `meaningOf` reads a stored name, `idToFill` fills an older save on load, and `oldNamesOf` gives a new reply its old names. The fill and the read treat an uncertain match differently on purpose.
- A name whose id is in the cast means that character, under its current name.
- Every other name goes through one lookup, in this order:
  1. A character that has the name now.
  2. A character in the cast that had the name before. If several had it, the one from the latest turn gets it.
  3. A deleted character that had the name. The name then means nobody and is never due for a description.
  4. Otherwise the name means nobody.
- A name whose id is gone skips step 2. A deleted character's turns never go to a character that only had the name before.
- At each step, the same name ignoring case comes before a looser match.
- A name whose id is gone matches a current character only by the same name, ignoring case. So "Guard" does not become "Guard Captain Ilsa".
- An old or deleted name made only of everyday words matches only as the whole name (Q13). The same holds for a name that a script replaces in the same turn.
- The same lookup serves past turns, new replies, the names that Character Mentions adds, a script's `discover` and the load.
- A name that means nobody keeps its stored text.
- "The cast" here is every authored entity, every runtime character and every held persona. A character that a gate turns off, or a persona the player switched away from, is not deleted.
- A library persona the player switched away from also counts as in the cast. The save lists its id but not its name, so its name stays as stored.
- The lookup in page snapshots on each read goes away, with its cache. The load keeps one use of the snapshots.
- These readers move to the module: In Scene, the due diaries and descriptions, the character diary, the Memory panel and the Memory Manager, the diary edits, Regenerate for a description, re-rolls, scene images, the tools' game data, the choice of who is asked to move, the diary search index, a script's `discover` and the on-screen list, live and in page snapshots.

**Old names in a new reply (Q3)**

- A character's old names are the names that the maps give its id and that it does not have now. A name that another character has now is left out.
- The reading of a live reply already takes the names from earlier in the same turn. It now takes the old names too. An edited story takes no earlier names today, so it gains them.
- This covers the live turn, the planner's cast, an edited story and the re-rolls.
- A longer spelling, such as "Grumald Stone", follows the rule for current names, except for everyday words (Q13).
- The turn stores the current name. For a character that a gate turns off, it stores the name as written, and each read finds the character.
- When the planner casts an old name, the staged passes get the character that has it, as they do for a rename inside the turn. Q4 covers the wording of prompts and the story text, not which character a pass is about.
- A re-roll of the narration keeps the names that the replaced turn held. Ticket 05 builds this for old and deleted names together.

**Deleted characters (Q2, Q7)**

- A name is a deleted character's when its id is no longer in the cast and no current name matches.
- Such a name is never due for a description.
- The reading of a reply leaves a deleted character out of the participants and the on-screen list. This includes the planner's cast. The turn stores nothing for it.
- The staged passes ask a deleted character for no motivation. With only deleted characters in the cast, the storyboard is skipped too. The planner's own words still go to the narration (Q4). The app check before the close found this.
- A name that the player deleted gets the same treatment. Today a planner can still give it a scene row.
- Characters that the player deletes keep their own list, as today.

**The load (Q5, Q6, Q9)**

- The fill is the last step of the load, for every load path and for legacy saves. It runs after the render that carries the loaded persona and rolls, and after the traits settle ([ADR-0025](../../../docs/adr/0025-save-actions-decode-before-they-end-the-play.md)).
- The **Background Pass Queue** reads no loaded turn before the fill ends. A new turn, a re-roll and an edit of a story wait for it too.
- A later load cancels the fill. A fill that fails logs the error, leaves those turns without a map and ends the wait.
- For each turn without a map, the step looks a name up in that turn's page snapshots, then through the lookup above. A deleted character's name gets that character's id.
- It reads the snapshots only when a character's name holds a placeholder.
- A name that matches nobody gets null. On the last turn it stays out of the map, so it can still be described. The last turn is the last one in the loaded save.
- The fill saves the id of a looser match when exactly one character matches and the shorter name is not made of everyday words. It is the one step that saves a looser match. Any other looser match gets null, and each read still finds it.
- A name that two characters have now gets null, also on the last turn. Each read gives the first one, as today. Null keeps the name from a description after both are renamed.
- A name that only a character from a later turn matches stays out of the map, so a regenerate of that later turn makes it due again.
- A turn from before v2.0 has no turn id. It gets the map but no id, because an id would start a digest request for each such turn. Its names still count as old names of their characters. Its on-screen list goes by name until the next turn.

**Documents**

- The glossary has **Turn Participant** already.
- The changelog's two unreleased lines about renames grow to cover the World Editor, deletes and old names in a reply. They get no new sibling lines. A ticket branch cannot edit a line that is already in the changelog. So each ticket writes its wording under `## Landed`, and the close of this spec applies all of it in one edit.
- The planner can put a character that the player deleted back in the scene today. That fix gets its own Fixed line if v3.12.0 has the fault.

**Build order**

1. Ticket 01: the module and the move of every reader, over today's snapshot lookup. The save does not change.
2. Ticket 02: the field, its writers, the lookup and the rule for saving ids, with the names that Character Mentions adds. A turn without a map keeps the snapshot lookup. A deleted name is never due from this step on. A participant name that a turn's map does not hold skips step 2 of the lookup until ticket 04, so it stays a new name as today.
3. Ticket 03: the load fill. The snapshot lookup on each read goes away here.
4. Ticket 04: old names in a new reply (Q3, Q13). It needs 02 and can run beside 03.
5. Ticket 05: deleted characters in a new reply (Q7). It waits for 04, because both change how a reply is read.

## Testing Decisions

A good test plays turns, changes a name or the cast, and asserts what the player gets: In Scene, the diary, who was described and who was added. It does not assert the module's calls.

**The game.** The existing rename tests are the prior art. They already cover a rename by a script, an Option and a pin. Since 2026-12-31, turn tests that need no panel and no Background Pass Queue run in the unmounted game. A case goes there when it can show its result. A case about who was described, or about a diary the queue writes, stays in the mounted game. Add:

- A rename and a delete in the World Editor, a rebuild under the same name, and a swap of two names.
- An old name in a later reply, with and without a new holder of the name.
- A deleted character in a later reply.
- A gated-off character that is renamed while it is off, then turned on. A switched persona.
- An existing character renamed to a deleted one's name (Q12).
- "Guard" renamed to Ilsa, then a reply with "Guard Vorn" (Q13).
- A description that fails on one turn and succeeds on the next, then a regenerate of the second turn. The character is described again.
- A swap of two names, then a script's diary line on the stored turn.
- A deleted character in the planner's cast.
- A spelling that Character Mentions adds, after a rename.
- A deleted diary entry, then an edit of the story, then a rename.
- A turn sent while the load still waits for its render.

The test that leaves an old name to a new character of a later turn now expects the reverse, for both of its names. Q3 is the reason.

A test of "nobody was described" needs a stranger in the same reply, as the current tests have. The stranger's description shows that the passes ran.

**The save load.** The save actions tests are the prior art. They load a stored save over real stores, with no mounted view. Add:

- An older save gets its ids, also through a placeholder rename that only the snapshots show.
- A name with no match gets null on an older turn, and stays unmapped on the last one.
- A turn that has a map is not filled again.
- A gone id and a name with no id each take the matching character's id. The test then renames the character and checks the diary.
- Turns from an older app version beside turns with maps, after a rename and after a delete.
- A deleted character's turn does not go to a character that only had the name before.
- A legacy save loads and gets its maps.

The queue's wait for the fill is proved in the mounted game, because the save load tests have no queue.

The unit tests of the past-names lookup go away with it. Each behavior they cover moves to one of the two seams, or the ticket names the reason it no longer exists.

## Out of Scope

- Any change to what the AI reads (Q4).
- The choice of old turns that Memory Digests sends in full for an action. It compares participant names with the action's names, and it knows only the renames of the running turn. After an earlier rename, an old turn can be missed. Moving it to the module changes what the AI reads (Q4), so it stays as it is. This is a gap for the review at the close.
- A merge or a cleanup of duplicates already in a save (Q8).
- Places renamed in the World Editor. A stored turn already holds its location by id.
- Two characters with the same name in one turn. The map holds one id for a name.

## Further Notes

- **Known gap.** A character renamed or deleted before the first save made after an older save's load leaves no trace, so its old turns stay apart. If the AI then uses that name in a new reply, the game can add a duplicate. In a running game, a character that is rebuilt and renamed before the next turn lands also loses its past.
- An older app version that plays on in a newer save stores turns without the map. The next load in the new version fills them.
- 4becc23a0 and a323943fd are not in v3.12.0. If this lands before the next release, players never see their behavior on its own.
