# 04: Choices Re-Roll Fires After Tool Calls

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

## What to build

When a player re-generates a turn's choices, the turn's After Script World Tool calls fire again, so a choice edit that depends on a Tool's After call is on the new list as it was on the old one (Q15). A Tool's own `turn.choices` write still drops (Turn Reply Q21).

Read from source, not reproduced: the choices re-roll replays the turn up to After the AI and then reruns the choice scripts without the replay's After triggers.

- Start with a mounted test that reproduces it.
- The choices re-roll passes the replay's After triggers to its script rerun. Nothing else about it changes, and it stays outside the Turn Landing (Q4).

## Acceptance criteria

- [x] A mounted test re-generates choices on a turn whose After Tool call writes a stat that an After the AI script reads to edit the choices, and the new list carries the edit. It fails on the code before this ticket. (`GameViewer.choicesReRollTools.test.tsx`, first two tests, failed before the fix and pass after.)
- [x] A turn with no Tool calls re-generates choices as before. (`GameViewer.choicesWrite.test.tsx`, 18 tests green.)
- [x] A stopped choices re-roll still puts the turn's own choices back. (`puts the turn's lists back when stopped`, green.)
- [x] Changelog fragment written, under Fixed. (`docs-internal/changelog.d/turn-landing-04.md`.)
- [x] World and save `.json` shape unchanged. (No saved field added; the diff touches no type or migration.)
- [x] A Tool's own `turn.choices` write changes nothing in the live turn or the re-roll. (Third mounted test; it passed before and after the fix.)

For you: in a world with a Tool that writes a stat after the AI and an After the AI script that edits choices from that stat, re-generate choices and check the edit is on the new list.

## Landed

Not verified:
- None.

For you:
- In a world with a Tool that writes a stat after the AI and an After the AI script that edits choices from that stat, re-generate choices and check the edit is on the new list.
