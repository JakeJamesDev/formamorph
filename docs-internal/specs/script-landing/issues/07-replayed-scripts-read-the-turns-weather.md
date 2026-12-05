# 07: Replayed Scripts Read The Turn's Weather

Status: ready-for-agent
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

- [ ] A test first fails: a before-box script that branches on the weather takes another branch on a re-roll of a turn that changed the weather.
- [ ] After the fix the replayed script reads the turn's starting weather in both re-rolls.
- [ ] A test shows an Each Turn script on the re-roll reads the landed weather, as live.
- [ ] The live turn's weather read is unchanged, shown by an existing or new test.
- [ ] The spec's live-only table marks the weather row fixed.
- [ ] A changelog fragment in the Fixed bucket for players.
- [ ] World and save `.json` shape unchanged.
