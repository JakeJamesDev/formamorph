# 12: Authoring Tour over the Editor Keeps the Selected World

Status: ready-for-agent
Source: close review 2026-12-01: Start Authoring Tour from Settings over the World Editor may leave the selected world holding the tour's blank world.
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

Start Authoring Tour over the World Editor runs the editor's close, which reads the committed world back into the selected world after the library store settles. The tour loads its blank world at once, so the read-back may find the tour's world instead. The world dialog that opened the editor stays open behind, and Enter World there could start the wrong world. Reproduce it first; if it holds, the read-back must take the world the editor closed with.

## Acceptance criteria

- [ ] Reproduced in an App-shell test before the fix, or the ticket closes as not reproducible with the test that shows it.
- [ ] After Start Authoring Tour over the editor, the selected world and its card hold the world the editor closed, and Enter World from the dialog behind starts that world. App-shell test, proved to bite.
- [ ] Close and Play from the editor still update the selected world from the editor's committed world.
