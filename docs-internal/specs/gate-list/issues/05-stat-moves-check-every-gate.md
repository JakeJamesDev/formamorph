# 05: Stat Moves Check Every Gate

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It copies the trait move check of ticket 04.

**What to build:** The editor refuses to move a stat or a stat group when a Condition would lose it, with the same rule as for a trait (Q3, Q5, Q11, D2, D3, D4, D9; spec, The move checks).

- [x] Each Gate in the shared world stops a stat's move into Blueprints when it would lose the stat, one row per Gate.
- [x] Each Gate stops a stat's move between owners in the same way. The moves are world to entity, entity to entity, and entity to world.
- [x] A Skill with two users stops the move when only one of them keeps the stat.
- [x] A linked Blueprint's Gate stops a move. One that no entity links does not. A stat Link that moves takes its stats with it, as today.
- [x] One row each goes through: the Condition can still read the stat, it was already broken, it moves along, and the moved stat's own Gate.
- [x] A group drag is refused when something inside it is read, and the note names that stat.
- [x] The present checks on stat changes and scripts give the same notes as before.
- [x] The notes are the approved ones in the spec, in every UI language, with the reader names of ticket 04.
- [x] Traits and stats share one check of the Gates. No second list of Gates exists.
- [x] A Blueprint trait inside a linked group that may not move to an entity gets the note "stays in Blueprints". Ticket 04 left this gap: the note says that it stays a world trait. A Blueprint stat cannot move to an entity, so it needs no such note.
- [x] The percent warning on a Skill reads the users of the Skill (D9a), not every owner. One row: only a non-user's stat has a range, and the warning comes.
- [x] Docs: the pages that describe moving a stat and stat Blueprints. One changelog fragment, or the entry of ticket 04 grows to cover stats.

For you: make a location's **Enabled** require a world stat, then drag the stat into **Blueprints**. Read the note.

## Landed

`ownedStatTree.gateMoves.test.ts` holds the move rows: each Gate in four move directions, the Skill users, the linked and unlinked Blueprint, the Link and group drags, and the moves that go through. `traitTree.gateMoves.test.ts` holds the "stays in Blueprints" note, and `testBench/rules.gates.test.ts` holds the Skill percent row. Typecheck, changed-file lint and affected tests passed.

- A stat move from an entity to the world's top level cannot lose a reader. Only a move into Blueprints can.
- A move inside Blueprints is not refused, even when it takes the stat from an entity that links the old group (spec: a move between groups of one owner).
- An unlinked Blueprint's Gate stops no move, also when its Condition names an owner. This fix is in the shared check, so it covers traits too.
- A Blueprint's own Gate can still refuse a drag of its Link, as with traits.
- The changelog fragment has no Topic. `close-spec` can fold it into the entry of ticket 04.
- Two agents reviewed the first commit. No agent reviewed the fixes.

**Not verified:** no drag in the running app. No test covers the `readerWorld` wiring in `WorldStatTree`. The de, es and ru notes are machine drafts.

**For you:** make a location's **Enabled** require a world stat, then drag the stat into **Blueprints**. Read the note.
