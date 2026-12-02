# 19: The Extra-Hours Tick Uses The Turn's Gates

Status: ready-for-agent
Blocked by: 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

When an After the AI script advances the clock, the extra regen and starvation tick in the live turn counts the same stats every time (Q40).

Read from source by ticket 14, the race not run: the live turn's extra-hours tick reads the Stat Enabled gates again from the latest render. A gate that the AI's own stat change or the clock crosses then counts or not by whether React rendered during the wait for stat code. The stat re-roll already uses the landing's fixed gates there (Q36).

This is a live-turn behavior change, ruled in by the user (Q40). It is the one exception to the spec's "no live-turn change" rule so far.

- Start with a test that shows the two outcomes: the same landing, with and without a render during the stat-code wait, ticks different stats. If it cannot be shown, record what was read and close the ticket as a finding.
- The live extra-hours tick takes the landing's fixed gates, the ones the first tick used. Both modes then make the same call.
- A gate that a script of the turn switched still counts as it does today in the measured case (ticket 14's "one hour added" row).
- Remove this named mode difference from the module.

## Acceptance criteria

- [ ] An interface test lands a commit in live mode where the stat change crosses a gate and After the AI code adds an hour; the extra tick receives the same gates as the first tick, whatever the port's rendered gates say. It fails on the code before this ticket.
- [ ] The parity test no longer lists the Q36 extra-hours difference.
- [ ] Ticket 14's mounted "one hour added" case passes untouched.
- [ ] A mounted test fixes the outcome for a turn whose AI stat change crosses the gate: the value is the same on repeated runs.
- [ ] The Landed section states which outcome is now fixed (the gate as it stood when the landing started) and whether the feature involved is in a released build.
- [ ] Changelog fragment written, under Fixed, only if the Stat Enabled gate is in a released build.
- [ ] World and save `.json` shape unchanged.

For you: none.
