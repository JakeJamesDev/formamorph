# 04: Trait Moves Check Every Gate

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The "can read" test exists, and the spec fixes the rule and the notes.

**What to build:** The editor refuses to move a trait or a trait group when anyone who could read it before cannot after. This covers a move into Blueprints and a move between owners. The note names what reads it (Q2, Q5, Q11, D2, D3, D4, D9; spec, The move checks).

This ticket owns the reader names for every Gate. Ticket 05 uses them.

- [x] Each Gate in the shared world stops a trait's move into Blueprints when it would lose the trait, one row per Gate. (`traitTree.gateMoves.test.ts`, "moving into Blueprints", 21 rows)
- [x] Each Gate stops a trait's move between owners in the same way. The moves are world to entity, entity to entity, and entity to world. (the same file, the three owner-move tables, 21 rows each)
- [x] A Skill with two users stops the move when only one of them keeps the trait. ("stops when only one of its two users keeps the trait")
- [x] A Skill that only the new owner has does not stop the move. A Skill that nobody can get yet stops it only when nobody can read the trait afterwards (D9a). `skillUsers` in `src/lib/canRead.ts` returns everyone for that Skill, so the check must tell the two cases apart. ("who reads a Skill")
- [x] A linked Blueprint's Gate stops a move. One that no entity links does not. ("who reads a Blueprint Gate")
- [x] A trait Link dragged to another entity counts as a move of its traits. ("judges a Link dragged to another entity" and "a Link dragged to another entity")
- [x] A move that takes the last trait out of a group is refused when a Condition reads the group. ("a group and the last trait in it" and the own-group Link row)
- [x] One row each goes through: the Condition can still read the trait, it was already broken, it moves along, and the moved trait's own Gate. A move into a Blueprint group that the reader links also goes through. ("moves that go through")
- [x] A group drag is refused when something inside it is read, and the note names that trait. ("refuses a group drag when something inside it is read")
- [x] The notes are the approved ones in the spec, in every UI language, with the reader names from the spec. (`TraitTree.test.tsx`, "says where a read item stays", 9 rows. de, es and ru are machine drafts)
- [x] Stat code that reads the trait still stops a move into Blueprints, and does not stop a move between owners. ("does not stop a move between owners"; the Blueprints rows in `traitTree.test.ts`)
- [x] Docs: the Blueprints page and the page that describes moving a trait. One changelog fragment. (both pages and `changelog.d/gate-list-04.md`)

For you: make a Skill require a world trait, give the Skill to two entities, and drag the trait onto one of them. Read the note.

## Landed

`src/lib/gateLoss.ts` holds the move check over every Gate. `src/lib/gateReaderName.ts` holds the reader names for ticket 05.

**Changes beyond the ticket's words:**

- A Condition that was already broken no longer stops a move into Blueprints.
- A dragged subgroup that takes a parent group's last trait gets a note that names the subgroup. This adds `requiresFrom.worldGroup` and `requiresFrom.ownGroup`.
- `mascotTransition.ts` has its own `isRecord`. The new import path closed a loop that left the default Layer transition incomplete.
- Nine type snapshot manifests list the two new files. No type and no export shape changed.
- Review: two agents. The fixes for their findings had no second review.

**Known gap:** in Simple mode, a Blueprint trait inside a linked group can move to an entity. The note then says it stays a world trait. The spec has no note for this case.

**Not verified:**

- No drag in the running app. The tests call the drop function and render the notice.

**For you:**

- Make a Skill require a world trait, give the Skill to two entities, and drag the trait onto one of them. Read the note.
