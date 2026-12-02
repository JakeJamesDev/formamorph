# 13: Re-Roll Resets Bar Deltas As The Live Turn

Status: ready-for-agent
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

- [ ] An interface test lands a commit in both modes; both make the bar delta reset at the same step with the before box's share. It fails on the code before this ticket.
- [ ] A mounted test plays a turn in a world whose trait-switch script moves a stat during the before box, then re-rolls the stats: the held bar deltas match the turn. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read.
- [ ] A stopped re-roll still shows the turn's deltas (ticket 03's test passes untouched, when 03 has landed).
- [ ] The parity test from 02 no longer lists this difference.
- [ ] Changelog fragment written, under Fixed, if the mounted test reproduced a visible difference.
- [ ] World and save `.json` shape unchanged.

For you: none.
