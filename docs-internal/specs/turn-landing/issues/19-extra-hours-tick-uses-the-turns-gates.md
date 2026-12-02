# 19: The Extra-Hours Tick Uses The Turn's Gates

Status: ready-for-human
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

- [x] An interface test lands a commit in live mode where the stat change crosses a gate and After the AI code adds an hour; the extra tick receives the same gates as the first tick, whatever the port's rendered gates say. It fails on the code before this ticket. Verified: `turnLanding.test.ts`, 'ticks the extra hours under the gates of the first tick when the rendered gates moved during stat code (Q40)'; red with the old read reinstated.
- [x] The parity test no longer lists the Q36 extra-hours difference. Verified: `turnLanding.test.ts`, the parity list holds one live `readStatGates`, the landing's single read.
- [x] Ticket 14's mounted "one hour added" case passes untouched. Verified: `GameViewer.rerollStatGates.test.tsx`, 'switched off by an After script that adds an hour', case unedited.
- [x] A mounted test fixes the outcome for a turn whose AI stat change crosses the gate: the value is the same on repeated runs. Verified: same file, the four '(Q40)' cases, each a turn and two re-rolls with different Calm changes.
- [x] The Landed section states which outcome is now fixed (the gate as it stood when the landing started) and whether the feature involved is in a released build. Verified: below.
- [x] Changelog fragment written, under Fixed, only if the Stat Enabled gate is in a released build. Verified: `docs-internal/changelog.d/turn-landing-19.md`, on the spec session's ruling (below).
- [x] World and save `.json` shape unchanged. Verified: read from the diff; no stored type changes.

For you: none.

## Landed

**The race, shown on the code before this ticket** (mounted; Health / player stat / entity stat; the AI's change to Calm crosses the gate at 50, the After script adds an hour)

| Calm | No wait | Render forced by an open question | Now, both |
|---|---|---|---|
| 10 to 90, opens the gate | 500 / 100 / 100 | 495 / 103 / 100 | 500 / 100 / 100 |
| 90 to 10, shuts the gate | 495 / 103 / 114 | 495 / 103 / 114 | 490 / 106 / 114 |

The shutting case rendered during the wait in both columns, so it does not show the two outcomes. The opening case does.

**Outcome fixed.** Every hour of a turn counts under the gates as they stood when the landing's stat step starts. The landing reads them once, in both modes. `liveStatGates` now names only where the read comes from: the port in a live turn, the saved turn in a re-roll.

**Released builds.** The Stat Enabled gate (6981d0690) is not in v3.9.0. 3.9.0 had Stat Availability on traits and Options, and its extra-hours tick read the rendered `statEnabledRef` (v3.9.0 `GameViewer.tsx:2863` and `:3485`). That race was read from source at those lines and not run in 3.9.0. The spec session ruled that the released read is the fault a player could hit, so the changelog has a Fixed entry.

**Not verified**

- None of the criteria. The clock crossing a gate has no mounted case of its own; it passes through the same single read.

**For you**

- None.
