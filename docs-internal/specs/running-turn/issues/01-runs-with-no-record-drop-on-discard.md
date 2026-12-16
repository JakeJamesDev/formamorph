# 01: Runs With No Record Drop on Discard

Status: ready-for-human
Source: close review 2026-12-16: an item or Each Turn run with no Running Turn lands over a later turn's discard (R3)
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk, concurrency: a run between turns is still in flight when a later turn is discarded.

**What to build:** a between-turns item or Each Turn run that is still running when a later turn is discarded lands nothing, as before the Running Turn landed. Today it lands its writes over the discard's put-back. Example: the player uses an item, sends at once, then presses Stop before narration arrives. The item's writes must not survive the Stop. A run whose own record landed counts as a run with no record (R3). A run whose own record is discarded keeps its R3 check. Only a discard that puts back Item Instances drops these runs, as before; a stat re-roll's put-back does not (spec session ruling, 2026-12-16).

- [x] An item run started with no record, still running when a later turn is discarded, lands nothing. `scriptLandingBetweenTurns.test.ts` › "lands nothing from an item run once a later turn is discarded"; the landed-record case in `runningTurn.test.ts` › "with a landed record, is dropped by a later discard that puts items back".
- [x] An Each Turn run in the same case lands nothing. "ticks no Each Turn script once a later turn is discarded".
- [x] A run started with no record still lands when no turn is discarded while it runs. `runningTurn.test.ts` › "still writes when a later turn lands, or a later discard puts no items back" (covers the re-roll ruling); the existing between-turns landing tests run with no record.
- [x] An undone listed action still drops its item runs. "an undone listed action › lands nothing from an item run it started" (new; the guard had no test).
- [x] Each new test fails when the drop is removed. Six mutations, each killed by the expected test: count removed, count on every discard, put-back check ignored, item-run drop removed, item-run generation removed, tick drop removed.

## Landed

**Not verified**

- Nothing in the live game view. The discard path in `GameViewer.tsx` is unchanged; the drop lives in `runningTurn.ts` and is covered at module level.

**For you**

- Nothing for a player to judge: the fix restores the behavior of the last release.
