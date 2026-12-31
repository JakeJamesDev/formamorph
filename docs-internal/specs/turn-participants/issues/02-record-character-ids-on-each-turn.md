# 02: Record Character Ids on Each Turn

Status: ready-for-agent
Blocked by: 01 — Give Every Reader of Past Names One Module
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: the save shape changes. A wrong or missing id gives a character's past to somebody else, and the save keeps that mistake.
Spec: `docs-internal/specs/turn-participants/spec.md` (The saved field; Who writes the map; The module that reads it; Deleted characters; Q1, Q2, Q6, Q12, Q13)

## What to build

A turn played from now on keeps its characters after an edit in the World Editor. A renamed character stays In Scene and keeps its diary. A deleted character is not described again from old turns. A rebuilt character takes over its past.

- Each stored turn gains the optional map from the spec, with its three states. Every write of a name to a turn updates the map in the same write.
- The map also covers the on-screen list and the player's diary edits.
- The module resolves a name by the spec's lookup, for past turns, the names that Character Mentions adds and the on-screen list, live and in page snapshots.
- A name with no id in the cast takes the id of the one character with the same name, when a turn lands and when a new character gets its description. The rule for earlier turns of a character that a turn introduced is part of this.
- A later write to a turn uses the name that the turn's map gives the character, or a numbered name when another character has it.
- A turn without a map keeps today's snapshot lookup. Ticket 03 fills those turns and removes it.

Not here: old names in a new reply (04), deleted characters in a new reply (05) and anything at the load (03).

⚠️ **This changes the save's export shape.** The map is one optional field on a stored turn, and it is additive. Name it in the landing message.

Grow the two unreleased changelog lines about renames, as the spec's Documents section says.

## Acceptance criteria

Each case plays its turns in this version, then edits the world.

- [ ] A character renamed in the World Editor stays In Scene, keeps its diary under the new name, and nobody is described or added for the old name. A stranger in the same reply is described.
- [ ] A character deleted in the World Editor leaves In Scene. Nobody is described for it from old turns. Its diary keeps its name.
- [ ] A character deleted and built again under the same name has the old turns and diary. It keeps them after a turn lands and it is then renamed.
- [ ] An existing character renamed to a deleted one's name takes over its turns and diary (Q12).
- [ ] A deleted character's turns do not go to a character that only had the name before.
- [ ] With "Guard" deleted, "Guard Captain Ilsa" does not get Guard's turns.
- [ ] Two characters that swap names keep their own turns and diaries. A script's diary line written to the stored turn after the swap goes to the right character.
- [ ] An After the AI script that swaps two participants leaves their script diary lines with the right characters.
- [ ] A character that is renamed while a gate turns it off has its past when it is on again.
- [ ] A persona the player switched away from keeps its turns. A library persona's script diary line stays with it, also when an authored character has the same name.
- [ ] A description that fails on one turn and succeeds on the next, then a regenerate of the second turn: the character is described again.
- [ ] A spelling that Character Mentions adds is nobody new after a rename.
- [ ] A deleted diary entry stays deleted, and under the right character, after an edit of the story and then a rename.
- [ ] The on-screen list shows the current name after a rename and no deleted character, live and after a page back.
- [ ] A save with the field opens in the save reader of v3.12.0, or the ticket states what was checked instead.
- [ ] The rename tests by script, Option and pin pass with no change to what they assert.
