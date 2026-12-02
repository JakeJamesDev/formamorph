# 13: Re-Roll Resets Bar Deltas As The Live Turn

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

## What to build

After a stat re-roll, the stat bars show the same held changes as after the turn (Q26, from Q3).

Read from source by ticket 02, not reproduced: the live turn resets the bar deltas after the Inventory pass and lays the before box's share back over the reset. The stat re-roll resets them to empty before the replay and has no reset after the pass. Bar movement from a trait-switch script that ran during the replay stays on the bars in the re-roll, where the live turn drops it.

- Start with a test that reproduces it. If it does not reproduce, record the state read and close the ticket as a finding.
- In stat re-roll mode the Turn Landing resets the bar deltas at the same step as the live mode, over the before box's share from the replay.
- Remove this named mode difference from the module.

## Acceptance criteria

- [x] An interface test lands a commit in both modes; both make the bar delta reset at the same step with the before box's share. It fails on the code before this ticket. (`turnLanding.test.ts`: "Q26: both modes reset the bar deltas once…"; failed when the reset was limited to the live mode again. The share itself is read in the view's `resetBarDeltas`, which both modes call.)
- [x] A mounted test plays a turn in a world whose trait-switch script moves a stat during the before box, then re-rolls the stats: the held bar deltas match the turn. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read. (`GameViewer.rerollBarDeltas.test.tsx`; did not reproduce, see Landed.)
- [x] A stopped re-roll still shows the turn's deltas (ticket 03's test passes untouched, when 03 has landed). (`GameViewer.rerollStop.test.tsx` "brings the bar bands and chips back" passes untouched.)
- [x] The parity test from 02 no longer lists this difference. (The `Q26 (bar reset)` entry is gone from `ONLY_IN_ONE_MODE`; the parity tests pass.)
- [x] Changelog fragment written, under Fixed, if the mounted test reproduced a visible difference. (Not reproduced, so no fragment.)
- [x] World and save `.json` shape unchanged. (No type or stored field changed.)

For you: none.

## Landed

**Not verified**
- Criterion 2 "fails on the code before this ticket": the mounted test passes on the old code. State read: the world's before script adds 7 to Nerve and enables the Spark trait. Its switch script adds 9 to Calm and 3 to Nerve. After the live turn the held player deltas are `{ nerve: 10, calm: 9 }`. After a stat re-roll on the old code they are the same. The live turn does not drop the switch run's movement: the run lands after the reset, at the commit's settle, in both modes. The test stays as a guard.

**For you**
- None.

**Spec session check (Q1):** with the pre-replay empty hold kept and the landing's reset now in both modes, the bars after a completed re-roll equal the bars after the turn (the mounted test), and a stopped re-roll still shows the turn's deltas (ticket 03's test).
