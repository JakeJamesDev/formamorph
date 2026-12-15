# 06: Re-roll Applies Every Live Action Again

Status: ready-for-human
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

- [x] A stat edit after the turn, then a stat re-roll: the edit holds on the re-rolled stats, and Undo returns the re-rolled turn's state (`GameViewer.rerollList.test.tsx`, "keeps a stat edit…"; mutation: no re-landing turns it red)
- [x] The same for a trait switch and an item use ("keeps a trait switch…", "keeps an item use with its script…")
- [x] A wait then a travel, then a stat re-roll: the stored page has the pre-wait location and cast; the live state has the travel's location and placement ("stores the page at the pre-wait location and cast…"; Bram's routine moves him at evening; mutations dropping the page's location or cast turn it red)
- [x] Mixed kinds land again in list order ("lands mixed kinds again in list order"; `actionList.test.ts` "lands every entry again in list order…")
- [x] A choice re-roll still lands nothing again ("a choice re-roll lands nothing again"; the ticket 04 clock test still passes)

For you: none.

## Landed

**Rulings applied** (spec session, 2026-12-15):

| Kind | Lands again as | Cannot land when |
|---|---|---|
| Stat edit | its absolute `to`; `from` becomes the re-rolled value; already at `to` → stays, lands nothing | the stat is gone |
| Trait switch | the same switch, switch scripts fire | the switch changes nothing or is gated |
| Item use, equip, unequip | the named instance, else one of the item held in the needed state | no such instance |
| Give, drop, pick up, delete | the same quantity from where it was taken | too few left there, or the op changes nothing (receiver gone) |
| Travel | `changeLocation` to the same place | travel gate refuses, or already there |
| Option | set to `to` and settle | the Option no longer accepts the value |
| Runtime item edit | its `to` fields re-applied; already equal → stays, lands nothing | the runtime item is gone |
| Persona | the handover and settle again, from the entry's before persona and seeded owners | no before snapshot |

- The re-rolled page holds no live entry, except manual stat edits: a re-landed stat edit patches the page as the original edit did, and Undo reverts it (spec session ruling A).
- An entry that cannot land leaves the list and a system log line names it, once per entry. A repeat that cannot land lowers the count.
- Q16 replaces Q35's roll-back of a between-turns panel equip: `GameViewer.scriptImagesSources.test.tsx` now asserts the Helm stays equipped through a stat re-roll and its equipped tell shows once (spec session ruling).
- **Persona case the code shows:** the stat re-roll writes over what a persona change moved (it lays the pre-turn items, stats, owned and global traits), and leaves `personaRef`, `seededOwnerIds` and `playedLibraryPersonaIds`. So persona entries re-land their settle. Each re-landed snapshot takes the persona from before its entry, so Undo puts the persona back.

**Not verified**
- The dropped-entry log line in the live game: covered by `relandEntries` unit tests only; no view test makes the re-roll remove an item.
- Option, runtime item edit, entity-stat and give/drop/pickup/delete re-landing: covered by `panelOpOf`/`optionValueOfRef` unit tests, not by a view test.
- A save from before the script memory record: its re-roll keeps live World Option values, so an Option entry re-lands nothing and the page holds the value.
- Entries before a persona entry re-land under the final persona, since the live persona is not laid back first.

**For you**
- None beyond the ticket's line.
