# 06: Re-roll Applies Every Live Action Again

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes the landing order around the stat re-roll for every Listed Action kind, where a lost or doubled change hides from the gates.

## What to build

A player edits a stat, switches a trait, uses an item or travels after a turn, then re-rolls that turn's stats. Every change stays.

- After a stat re-roll, every live Listed Action lands again, in list order, on top of the re-rolled turn, as clock entries already do (Q16).
- Each entry keeps its place, and its Undo snapshot becomes the state before its new landing.
- The re-rolled page snapshot holds the turn without any live entry, so location and cast agree.
- An entry that cannot land again on the new state (for example an item the re-roll removed) is named in Landed with the chosen behavior; send the case to the spec session first.

Spec: Q16; gap triage of 2026-12-15.

## Acceptance criteria

- [ ] A stat edit after the turn, then a stat re-roll: the edit holds on the re-rolled stats, and Undo returns the re-rolled turn's state
- [ ] The same for a trait switch and an item use
- [ ] A wait then a travel, then a stat re-roll: the stored page has the pre-wait location and cast; the live state has the travel's location and placement
- [ ] Mixed kinds land again in list order
- [ ] A choice re-roll still lands nothing again

For you: none.
