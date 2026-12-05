# 11: A Live Run's Text Reads The Turn's Latest Pins

Status: ready-for-human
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

- [x] A deterministic test first fails: the After the AI script of a live turn resolves text under a placeholder value from before that turn's before box pinned it. `scriptLanding.liveTextPins.test.ts`, first case: red before the fix ("The gate is angry."), and red again with the live check removed.
- [x] After the fix the script resolves the text under the before box's pin, in every run of the test. Same case, green; it has no timing input.
- [x] A test shows a live run with no base resolves text as before. Second case in the same file.
- [x] The re-roll text tests from ticket 10 pass unedited. `GameViewer.rerollTextPins.test.tsx` (2) and the replay case in `scriptLanding.textPins.test.ts`, both unchanged and green.
- [x] The Landed section says what the runs between turns do, with the evidence. Below.
- [x] The spec's read-point table shows the new read point for a live run's text. The `resolve*` row, plus a fault-table row.
- [x] A changelog fragment in the Fixed bucket for players. `docs-internal/changelog.d/script-landing-11.md`.
- [x] World and save `.json` shape unchanged. The diff touches no type of either.

## Landed

**The fix (Q34, Q35):** in `assembleScriptRun`, text reads the run's start pins when `read.textAtBase || (read.source === 'live' && read.base)`. The live runs with a base are the before box after the start scripts (opening turns), On Call runs, the Tool-script source, the output run and the After batch. Each base is what the run before it left.

**The test:** `scriptLanding.liveTextPins.test.ts` runs the before box through `runScriptRun` and takes what it left as the After run's base. The render still holds the roll, as when the AI answers before React commits. The view-level lag is shown only by ticket 10's 2-of-4 observation; no mounted test covers it, since the lag depends on React's scheduler.

**Replaced test (Q35):** "leaves a live run's text on the render's pins, even where its base differs" in `scriptLanding.textPins.test.ts`. Its replacements are the three cases in `scriptLanding.liveTextPins.test.ts`.

**Runs between turns (`liveBase`):** no change. Their base is copied from `liveCodeStateRef`, which updates in the same render as `resolvePH` (GameViewer.tsx, at `liveCodeStateRef.current =`), so their text and base read one render. The third case pins that path, and it went red with the `source` check removed.

**Findings for the close triage:**
- Two between-turns runs that land before one commit read a base and a text that lag together (Q35).
- Text and `placeholders.X.value` can disagree in one live run with a base: text reads `startSet` (traits, stats and entity-stat bands from the base; `entityStats` is the post-ask `entityTurn.values` on the After batch), while `placeholders` reads `runPins` (the base's Code Pins under the render's bands). Only a pin banded on a stat, trait or entity stat shows it. Untested.
- A World Option the before box writes still lags in text: with no `optionValues`, the pins read `optionsRead()`, which reads the render.

**Not verified:**
- The no-base case cannot go red from this check: with no base, the start pins are the live Code Pins, so both paths agree. It shows the behavior, not a guard.
- The test executes the After run through `replayQuietly`, not live mode; the text read happens at assembly, which both share.

**For you:**
- In a world whose Before the AI script sets a placeholder and whose After the AI script offers a choice built from a dictionary entry that uses it, play several turns and check the choice always shows the value the Before script set.
