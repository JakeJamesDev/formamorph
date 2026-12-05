# 02: Land The Live Turn's Runs

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the landing hooks and concurrency. Writes land on the latest state while a run waits. Prior art: Turn Landing ticket 01 and its recording fake port.

## What to build

The runs of a live turn land through the Script Landing: the start scripts, the before box, On Call, During AI Output and After the AI. The game plays exactly as before.

- The module owns the order in which a run's writes land (spec, "The effects port", "Modes").
- The game view passes one effects port of trusted callbacks: the commits, the two waits that need a render, and the stop inputs. The module decides when each runs.
- The run and the landing stay two halves. During AI Output executes apart from its landing.
- A stopped or unmounted run lands nothing. A failed set-up returns nothing, as today.
- Inventory, Effect and Body writes of a run still reach the view's land helpers through the port in this ticket. Ticket 04 moves those helpers.
- This ticket owns the effects port's type, the mode input with one mode (live), and the recording fake port that later tickets' tests use.
- Replay and the runs between turns are not touched.

## Acceptance criteria

- [x] A live turn's script runs land through the module; the game view holds no second copy of that landing order. `landScriptRun` and `runScriptRun` in `scriptLanding.ts`; the view's `finish` calls them and keeps only the switch branch (Q22).
- [x] An interface test with the recording fake port and the real sandbox asserts the landing order for one After the AI run that writes stats, a trait, a pin, a lore toggle, media, an Option, inventory, an Effect and a Body. `lands an After the AI run’s writes in one order`.
- [x] An interface test shows the Body write settles after the inventory writes; swapping them fails it. `settles the Body write after the inventory writes…`; the swap was reinstated once and turned it red.
- [x] An interface test shows a run whose stop signal fires while it executes lands nothing. `lands nothing from a run whose stop signal fires…`, plus the unmount and re-roll signal; dropping the play check turned it red.
- [x] An interface test shows stats land onto the latest values: a change the port applies during the run survives. `lands the stats onto the latest values…`; a blanket set turned it red.
- [x] The before-box share of the bar deltas adds up across the start, before and output runs, shown by a test. `adds up across the start, before and output runs`; the output run executes through `openOutputRun` apart from its landing.
- [x] No existing test expectation changed. The old module test only moved its fixture to `scriptLandingFixture.ts`; the gates' affected tests ran green.
- [x] World and save `.json` shape unchanged. No type in `src/types` changed.
- [x] No changelog fragment: nothing a player can see changed.

For you: play a turn with a before box, a During AI Output script and an After the AI script that each move one stat, and check the bars animate as before.

## Landed

**The port (Q22):** the effects port carries the commits and the stop inputs only. The wait between Effect ticks joins in ticket 04; the per-turn settle stays a Turn Landing port key. The port's `mode` takes `'live'` and no branch reads it yet.

**For ticket 03, replay callers that land in the live mode now:** `replayToAfter`'s `land` path (`runBeforeAI` with a `preTurn` source, and each On Call write's `call.finish`), and the stat re-roll's After the AI batch through `applyStatChanges` and the Turn Landing port's `runStatCode`.

**For ticket 04, the one duplicate:** the stat-event log lines and the callouts run in `landScriptRun` and again in the view's switch branch of `finish`, ahead of `landSwitch`. `PreparedStatCode.runAndLand` lands through `landScriptRun` with no switch branch; today every `runStatCode` caller passes `start`, `before` or `after`.

**Tests:** `scriptLanding.landing.test.ts` with the recording fake port `scriptLandingFakePort.ts`. Module coverage from its own tests: 90.4 % statements, 78.5 % branches; the run's catch is not covered. Five guards were reinstated once each and turned their test red.

**Not verified:** nothing unticked. The mounted script tests ran only through the gates.

**For you:**
- Play a turn with a before box, a During AI Output script and an After the AI script that each move one stat, and check the bars animate as before.
