# 11: A Live Run's Text Reads The Turn's Latest Pins

Status: ready-for-agent
Blocked by: 04, 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: concurrency, and a bug with no deterministic reproduction yet. The fix moves a read point in the live turn, which the gates cannot judge.

## What to build

In a live turn, a script's text no longer depends on when React commits (Q34). A before box that pins a placeholder is read by the same turn's later scripts when they resolve text.

- The fault: a live run that has a base resolves text under the render's pins, which can be older than what the runs before it left. Ticket 10's Landed section holds the repro: 2 of 4 runs with an AI that answers at once.
- The fix: a live-turn run that has a base resolves its text under that base's pins, as a replay does since ticket 10.
- The text in scope is what the script resolves: dictionary entry values, place names and item worth. The names in log lines and callouts stay as they are.
- The ticket starts with a deterministic test that reproduces the race. A test that passes or fails by timing is not accepted. If no deterministic test can be made, stop and tell the spec session.
- Check the runs between turns (switch, item and Effect runs). Their base is a copy of the live state. If their text can also lag, report it to the spec session before changing them.
- No saved field is added.

## Acceptance criteria

- [ ] A deterministic test first fails: the After the AI script of a live turn resolves text under a placeholder value from before that turn's before box pinned it.
- [ ] After the fix the script resolves the text under the before box's pin, in every run of the test.
- [ ] A test shows a live run with no base resolves text as before.
- [ ] The re-roll text tests from ticket 10 pass unedited.
- [ ] The Landed section says what the runs between turns do, with the evidence.
- [ ] The spec's read-point table shows the new read point for a live run's text.
- [ ] A changelog fragment in the Fixed bucket for players.
- [ ] World and save `.json` shape unchanged.
