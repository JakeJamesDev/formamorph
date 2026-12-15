# 04: Clock Edits Survive a Re-roll

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes the landing order around the stat re-roll, where a lost or doubled edit hides from the gates.

## What to build

A player waits, then re-rolls the last turn's stats or choices. The wait stays.

- After a stat or choice re-roll of the latest turn, every live clock entry lands again, in list order, from the re-rolled turn's end.
- Each entry keeps its place on the list, and its Undo snapshot becomes the state before its new landing.
- Regen for the turn ticks for the narrated span only; the clock edit's own span ticks once, in its new landing.

Spec: Q14; Implementation Decisions, Re-roll with a live clock entry.

## Acceptance criteria

- [x] Wait +8h, then a stat re-roll: the clock reads the re-rolled end plus 8h, and regen totals narrated span plus 8h once (GameViewer.clockWait test "a stat re-roll lands the wait again…": clock, Rest regen, the switch, page state)
- [x] The same with a choice re-roll (GameViewer.clockWait test "a choice re-roll keeps the wait…": no re-landing, clock and regen kept, the page stores the new choices without the wait)
- [x] Two live clock entries land again in list order (actionList test "lands each clock entry again in list order…")
- [x] Undo of the re-landed entry restores the re-rolled turn's state, not the replaced roll (stat re-roll view test: Undo keeps Grit +7, puts back Rest, Mark and the sun)
- [x] A backward entry lands again as a correction (actionList test "clamps a backward entry at the opening…"; the correction mode is landClockEdit's own, tested in ticket 03)

## Landed

Base 8681d6c1f. Review: both agents on Opus; findings folded in (save load and Stop during the re-landing, the wait's weather and cast in the page and in the new Undo snapshot).

**Not verified**
- Two entries and a backward entry go through the view only by reading: the view test runs one forward wait. The pure chaining is tested.
- The two render waits in the re-landing survive mutation: the landing's settle already renders in the test. Kept as the order guard.
- Stop or a save load during the re-landing: by reading. The re-landing counts as a panel run, so the list and the send wait for it; a save load ends it before the next landing.

**For you**
- Ruling 1: a stat re-roll still loses a live stat edit, trait switch or item use made after the turn, and their Undo snapshots hold the replaced roll. Only clock entries land again.
- A non-clock entry after the first clock entry that moved the cast (a travel) has its cast laid back to before the wait by a stat re-roll.
