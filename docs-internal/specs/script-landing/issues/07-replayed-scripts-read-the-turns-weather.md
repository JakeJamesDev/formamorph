# 07: Replayed Scripts Read The Turn's Weather

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope fix that a test at the module's interface checks. Prior art: Turn Landing ticket 14, the re-roll's stat gates.

## What to build

A script replayed by a stat re-roll or a choices re-roll reads the weather the turn started with (Q14).

- The fix covers the runs before the Turn Landing's weather step: the start scripts, the before box, On Call, During AI Output and After the AI.
- Runs after the weather step (Each Turn, the settle, item events) keep the landed weather, as in the live turn.
- The value comes from the pre-turn state, which the replay's stat gates already read. No saved field is added.
- The ticket starts with a test that reproduces the fault. If it does not reproduce, the ticket closes with that finding.

## Acceptance criteria

- [x] A test first fails: a before-box script that branches on the weather takes another branch on a re-roll of a turn that changed the weather. The three cases in `a re-roll of a turn that changed the weather (Q14)` ([GameViewer.rerollStatGates.test.tsx](../../../../src/views/GameViewer.rerollStatGates.test.tsx)) ran red before the fix: Calm 2 for 1, choice "Shelter" for "Bask".
- [x] After the fix the replayed script reads the turn's starting weather in both re-rolls. Same block, green: the stat re-roll (twice) and the choices re-roll, where the before box and the After batch both read it. Module case: `reads the weather a replay caller sets in place of the live weather (Q14)` in [scriptLanding.replay.test.ts](../../../../src/lib/turnPipeline/scriptLanding.replay.test.ts).
- [x] A test shows an Each Turn script on the re-roll reads the landed weather, as live. `runs an Each Turn script under the landed weather…`. It bites: when the Each Turn read was mutated to the start weather, it went red (3 for 7), and the source was restored.
- [x] The live turn's weather read is unchanged, shown by an existing or new test. The same Each Turn case reads the landed rain on the live turn. The before-box cases read the start weather on the live turn (Calm 1).
- [x] The spec's live-only table marks the weather row fixed. The read-point row for `weather` is updated too.
- [x] A changelog fragment in the Fixed bucket for players. `docs-internal/changelog.d/script-landing-07.md`, In Game.
- [x] World and save `.json` shape unchanged. The value comes from the pre-turn `GameState.weather`, and no type in a save changed.

## Landed

**Not verified:** none. Covered by construction only, with no test of their own: the stat re-roll's start scripts, On Call and During AI Output runs. They read the same `replayViewOf(frame)` the tested runs read.

**For ticket 09's keep-list:** keep the Q14 block in `GameViewer.rerollStatGates.test.tsx`. The fault lived in the view's wiring (`replayToAfter` and `replayViewOf`), which no module test reaches. The spec session ruled this on 2026-12-05.

**For you:** none. Nothing a player sees changes beyond a re-roll's scripts agreeing with the first roll.
