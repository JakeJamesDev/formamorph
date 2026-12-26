# 05: Stat Moves Check Every Gate

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It copies the trait move check of ticket 04.

**What to build:** The editor refuses to move a stat or a stat group when a Condition would lose it, with the same rule as for a trait (Q3, Q5, Q11, D2, D3, D4, D9; spec, The move checks).

- [ ] Each Gate in the shared world stops a stat's move into Blueprints when it would lose the stat, one row per Gate.
- [ ] Each Gate stops a stat's move between owners in the same way. The moves are world to entity, entity to entity, and entity to world.
- [ ] A Skill with two users stops the move when only one of them keeps the stat.
- [ ] A linked Blueprint's Gate stops a move. One that no entity links does not. A stat Link that moves takes its stats with it, as today.
- [ ] One row each goes through: the Condition can still read the stat, it was already broken, it moves along, and the moved stat's own Gate.
- [ ] A group drag is refused when something inside it is read, and the note names that stat.
- [ ] The present checks on stat changes and scripts give the same notes as before.
- [ ] The notes are the approved ones in the spec, in every UI language, with the reader names of ticket 04.
- [ ] Traits and stats share one check of the Gates. No second list of Gates exists.
- [ ] The percent warning on a Skill reads the users of the Skill (D9a), not every owner. One row: only a non-user's stat has a range, and the warning comes.
- [ ] Docs: the pages that describe moving a stat and stat Blueprints. One changelog fragment, or the entry of ticket 04 grows to cover stats.

For you: make a location's **Enabled** require a world stat, then drag the stat into **Blueprints**. Read the note.
