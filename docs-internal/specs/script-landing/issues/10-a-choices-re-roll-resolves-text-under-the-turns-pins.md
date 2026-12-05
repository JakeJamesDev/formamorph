# 10: A Choices Re-Roll Resolves Text Under The Turn's Pins

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope fix that a test at the module's interface checks. Prior art: Turn Landing ticket 18, replayed scripts read the turn's Options.

## What to build

A script replayed by a choices re-roll resolves its text under the placeholder pins the turn started with (Q28). Today it reads the pins the turn ended with, so a choice built from a dictionary entry can show a value the script set later in the same turn.

- The fix covers text a replayed script resolves: dictionary entry values, place names and item names.
- The stat re-roll lays the pre-turn pins first and does not have the fault. Its behavior does not change.
- The value comes from the pre-turn state. No saved field is added.
- Ticket 03's Landed section holds the finding and an example. It was read from source and not run.
- The ticket starts with a test that reproduces the fault. If it does not reproduce, the ticket closes with that finding.

## Acceptance criteria

- [ ] A test first fails: an After the AI script builds a choice from a dictionary entry that holds a placeholder and then sets that placeholder; the choices re-roll shows the later value.
- [ ] After the fix the choices re-roll shows the text the live turn showed.
- [ ] A test shows the stat re-roll's replayed text is unchanged.
- [ ] The live turn's text is unchanged, shown by an existing or new test.
- [ ] The spec's live-only table marks the text-pin row fixed.
- [ ] A changelog fragment in the Fixed bucket for players.
- [ ] World and save `.json` shape unchanged.
