# 05: Keep Deleted Characters Out of New Replies

Status: ready-for-human
Blocked by: 04 — Count an Old Name in a New Reply
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the save shape and the prompts do not change. The exclusion of names the player deleted is the in-repo example, and the spec settles the cases it misses.
Spec: `docs-internal/specs/turn-participants/spec.md` (Deleted characters; Q2, Q7, Q13)

## What to build

The author deleted Grumald, and the old story text still has him. When the AI writes him into a new reply, he gets no entry, no scene row and no diary.

- The reading of a reply leaves a deleted character out of the participants and the on-screen list. This includes the planner's cast and an edited story. The turn stores nothing for the name.
- A name that the player deleted gets the same treatment. Today a planner can still give it a scene row.
- A deleted name made only of everyday words counts only as the whole name.
- When a living character has the name now, or had it before, the name means that character.
- A re-roll of the narration still knows the names that the replaced turn held. Today they go away with the turn. If no other turn holds the name, a reply with it then adds a new character. This covers a renamed character and a deleted one. A character that the replaced turn introduced is not a deleted one.
- A script's `discover` with a deleted character's name does what it does today with a name the player deleted.
- A later script in the same turn sees the same result of a `discover` as the landing gives, for an old name and for a deleted one. Ticket 04 left the old name open there.
- The old names are built the same way in two places. Make that one place before you add the deleted names.

Find out whether v3.12.0 has the planner fault for names the player deleted. If it does, that fix gets its own Fixed line in the changelog.

## Acceptance criteria

- [x] After a delete in the World Editor, a reply that names the character adds nobody, describes nobody and gives no scene row. The turn stores no participant for it. A stranger in the same reply is described. Evidence: `worldEdits.test.ts`, "adds nobody, stores nothing and gives no scene row, beside a stranger who is described".
- [x] The same holds when the planner casts the deleted character, and for an edit of the story. Evidence: "leaves them out of the planner’s cast" and "leaves them out of an edit of the story".
- [x] The same holds for a character the player deleted, with and without a planner. Evidence: "treats a name the player deleted the same way", with and without a planner.
- [x] After "Guard" is deleted, "Guard Vorn" is a new character. Evidence: "leaves a longer name of everyday words to a new character", and the queue test for the same names.
- [x] When the author builds the character again, the next reply counts it. Evidence: "counts them again when the author builds the character again".
- [x] When a living character had the deleted one's name before, a reply with that name counts the living one. Evidence: "counts the living character who had the name before".
- [x] Only turn 1 names a character. After a rename, a regenerate of turn 1 whose reply uses the old name counts that character and adds nobody. After a delete instead, the same regenerate adds nobody and describes nobody. Ticket 04 left the first case open. Evidence: the two "in a re-roll of the only turn that named them" tests, and "still knows both names after a second re-roll".
- [x] A script discovers an old name, and a later script in the same turn reads the entities. It finds no new entity under that name. The same holds for a deleted name. Evidence: "lets no later script find a character that a discover may not add", and the `renames.test.ts` case for a rename in the same turn.
- [x] A regenerate that drops a new character does not make it a deleted one. The next reply can add it. Evidence: "keeps the next reply free to add a character that a re-roll dropped", and `oldNamesFrom.test.ts`.

## Landed

**The rule.** `OldNames.isDeleted` in `src/lib/oldNames.ts` answers for a name that only a deleted character had, or that the player deleted. The reading, the edited story, the live scene list and a script's `discover` ask it. `oldNamesFrom` in `src/lib/gameActions/oldNamesFrom.ts` is the one place that builds the old names.

**The re-roll.** `replacedNamesOf` keeps the names of the dropped turn, without the characters that turn introduced. `keptNames` holds them by the new turn's id. A second re-roll, a story edit and the Background Pass Queue read them there.

**v3.12.0.** It has the planner fault for a name that the player deleted. The fragment `keep-deleted-characters-out-of-new-replies.md` is its Fixed line.

**Changed tests.** Three "view lifetimes" tests in `turnRerollActions.test.tsx` now assert the new `replacedNames` value. A roll back clears it and a re-roll replaces it.

**Changelog wording for the close.** These two lines are final.

- **Describe New Characters no longer adds an entity again after you rename or delete it in the World Editor.** New replies leave deleted entities out. A script, World Option or placeholder pin rename counts too. In an older save, changes count once you load and save it. A duplicate in your save stays until you delete it.
- **An entity you rename during play or in the World Editor keeps its diary and stays In Scene.** New replies with the old name count it too. An entity you delete and build again under the same name gets its turns and diary back. **Regenerate**, scene images and stat re-rolls find those turns.

**Not verified**

- No check in the running app and no real-model run.
- No test drives the `GameViewer` line that gives `keptNames` to the Background Pass Queue.

**For you**

- The export shape does not change.
- The replaced names stay in memory only. After a save and load, or on a later turn, a name that no turn holds is a new character.

**Mutation check.** 42 lines, 36 caught, 6 findings. It ran before the rebase onto ticket 03.

- M1 test: lets no later script find a character that a discover may not add
- M2 test: discovers a longer name than a suppressed everyday one
- M3 test: leave out only a character that the turn introduced
- M4 test: are kept only for the history they were kept over
- M5 test: lets no later script find a character that a discover may not add
- M6 test: lists no deleted character from the reply as it streams
