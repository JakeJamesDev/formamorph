# 08: Replayed Scripts Read The Turn's Cast

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope fix that a test at the module's interface checks. Prior art: Turn Landing ticket 08, replayed scripts read the turn's cast.

## What to build

A script replayed by a re-roll reads the discovered cast the turn started with (Q15). A character the narration introduced on that turn is not in the script's entity map.

- The fix covers the runs before the Turn Landing's discoveries step.
- The pre-turn state holds the list. The run takes the pre-turn membership with the live records, so a player's later edit of a character survives. No saved field is added.
- The ticket checks the listed-action replay path, which the spec marks unverified, and fixes it the same way if it has the fault.
- The ticket starts with a test that reproduces the fault. If it does not reproduce, the ticket closes with that finding.
- If the fix needs a new saved-turn field after all, stop and ask the spec session; that is an export-shape change for the user.

## Acceptance criteria

- [ ] A test first fails: a before-box script that counts entities counts one more on the re-roll of a turn whose narration introduced a character.
- [ ] After the fix the replayed script counts the cast the first run counted, in both re-rolls.
- [ ] A test shows a discovered character the player edited after the turn reads with the edit in the replay.
- [ ] The character stays in the playthrough after the re-roll.
- [ ] The Landed section says what the listed-action path does, with the test.
- [ ] The spec's live-only table marks the discovered-cast row fixed.
- [ ] A changelog fragment in the Fixed bucket for players.
- [ ] World and save `.json` shape unchanged.
