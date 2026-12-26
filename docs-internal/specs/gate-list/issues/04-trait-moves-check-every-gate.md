# 04: Trait Moves Check Every Gate

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The "can read" test exists, and the spec fixes the rule and the notes.

**What to build:** The editor refuses to move a trait or a trait group when anyone who could read it before cannot after. This covers a move into Blueprints and a move between owners. The note names what reads it (Q2, Q5, Q11, D2, D3, D4, D9; spec, The move checks).

This ticket owns the reader names for every Gate. Ticket 05 uses them.

- [ ] Each Gate in the shared world stops a trait's move into Blueprints when it would lose the trait, one row per Gate.
- [ ] Each Gate stops a trait's move between owners in the same way. The moves are world to entity, entity to entity, and entity to world.
- [ ] A Skill with two users stops the move when only one of them keeps the trait.
- [ ] A linked Blueprint's Gate stops a move. One that no entity links does not.
- [ ] A trait Link dragged to another entity counts as a move of its traits.
- [ ] A move that takes the last trait out of a group is refused when a Condition reads the group.
- [ ] One row each goes through: the Condition can still read the trait, it was already broken, it moves along, and the moved trait's own Gate. A move into a Blueprint group that the reader links also goes through.
- [ ] A group drag is refused when something inside it is read, and the note names that trait.
- [ ] The notes are the approved ones in the spec, in every UI language, with the reader names from the spec.
- [ ] Stat code that reads the trait still stops a move into Blueprints, and does not stop a move between owners.
- [ ] Docs: the Blueprints page and the page that describes moving a trait. One changelog fragment.

For you: make a Skill require a world trait, give the Skill to two entities, and drag the trait onto one of them. Read the note.
