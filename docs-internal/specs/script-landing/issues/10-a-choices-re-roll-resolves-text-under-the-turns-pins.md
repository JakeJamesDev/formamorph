# 10: A Choices Re-Roll Resolves Text Under The Turn's Pins

Status: ready-for-human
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

- [x] A test first fails: an After the AI script builds a choice from a dictionary entry that holds a placeholder and then sets that placeholder; the choices re-roll shows the later value. Red before the fix with "The gate is angry.": `GameViewer.rerollTextPins.test.tsx` and `scriptLanding.textPins.test.ts`.
- [x] After the fix the choices re-roll shows the text the live turn showed. "offers the text the live turn offered, on a choices re-roll".
- [x] A test shows the stat re-roll's replayed text matches the live turn (Q33: it was not unchanged). "offers the text the live turn offered, on a stat re-roll"; red with the key removed.
- [x] The live turn's text is unchanged, shown by an existing or new test. "leaves a live run's text on the render's pins, even where its base differs"; red with the key check removed.
- [x] The spec's live-only table marks the text-pin row fixed. The read-point row for the text resolvers too.
- [x] A changelog fragment in the Fixed bucket for players. `docs-internal/changelog.d/script-landing-10.md`.
- [x] World and save `.json` shape unchanged. The key lives on the run's read only; no type in `src/types` changed.

## Landed

**The fix (Q28, Q32, Q33):** `PlaythroughRead.textAtBase`, a replay-view key that `replayViewOf` sets on every replay. With it and a base, `assembleScriptRun` resolves `state.resolveText` (dictionary entry values, place names, item worth) under the base's start pins: the pin set `previous` already read. Live and between-turns runs keep the render's resolvers.

**Ticket 03's finding was wrong for the stat re-roll.** It lays the pre-turn pins, but its After batch runs before the render commits them, so `resolvePH` read the turn-end pins there too. Shown by the view test with the key removed: both re-rolls showed "The gate is angry."; the live turn showed "calm".

**Finding for the close triage, the live-turn race (Q33, not fixed here):** a live run with a base resolves text under the render's pins, which can lag what the runs before it left. Repro: a world whose before box pins Mood calm over a random calm/angry roll, and an After script that offers a Lore entry "The gate is {Mood}." then pins Mood angry, played with the stubbed AI (which answers at once). The live turn showed the random roll, "angry", in 2 of 4 runs. Not landed as a test: it is not deterministic. In real play the AI's latency likely lets the render commit first.

**Kept on the render's resolvers (Q-B):** `statNameOf`, `itemNameOf` and `traitNameOf` (log and callout names). A quiet replay lands no log line, and the stat re-roll's log names are out of the ruled scope.

**Tests:** `scriptLanding.textPins.test.ts` (2) and `GameViewer.rerollTextPins.test.tsx` (2). Two guards reinstated once each: the module's key check (the live-run test went red) and the key in `replayViewOf` (both view tests went red).

**Not verified:**
- Place names and item worth share the one resolver the tests drive, but only a dictionary entry is tested. "Item names" in What to build means item worth: the item names in log lines stay on the render (Q32).
- Two inputs of the start pins, from the review: `entityStats` is `entityBase`, which on the After batch holds the AI's entity asks, so entity text under a stat-banded pin could differ from the live render. The After and output replays pass no `pinsAt`, so their pins read the render's location. Both match what `previous` reads; neither is tested.

**For you:**
- In a world whose After the AI script builds a choice from a dictionary entry and then changes that entry's placeholder, re-roll the choices and the stats, and check the choice reads as the turn first showed it.
