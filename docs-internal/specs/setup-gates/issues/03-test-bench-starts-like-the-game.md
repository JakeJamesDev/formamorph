# 03: The Test Bench Starts Like the Game

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Ticket 01's table states the expected result of each row, and Q11 fixes the one open rule.

**What to build:** the Test Bench, the editor previews and the code hover cards start from the same default traits, cast and stats as a new game. Starting items, Default Time and Default Weather count in all of them (Q1, Q11, D5, D6; spec, The readers).

- [x] The Bench takes every default pick from Setup Gates, the world's own traits included. A lens pick or persona pick by the author still applies on top.
  - Evidence: `lensSetup` in `testBench/lens.ts`; `lens.newGame.test.ts` against the library-free gate rows.
- [x] In Emberwatch, Lucky Step is off for its two world personas in the Bench, as in Enter World.
  - Evidence: `lens.newGame.test.ts`, Emberwatch cases; also read in the preview for Albus and Sylvie.
- [x] All Bench tabs build the setup from the lens in the same way. The Opening tab still leaves out the shared Opening pick (Drawn Opening Q22) and keeps its own Starting Location.
  - Evidence: Every tab calls `lensSetup` or `lensInPlayWorld`.
- [x] A stat whose Enabled gate needs a starting item, a time of day or a weather follows the game in the AI Context tab (Q11). A Condition that a lens still cannot answer holds, as today. The tab has a case for an item and one for a time.
  - Evidence: `aiContext.test.ts`, the item and Default Time cases; `inPlayGates.statGates.test.ts`.
- [x] The Bench is compared to each table row that has no library character. The Opening Pool comparison takes the new rows and passes a row's World Options to both sides. A row with a closed start waits for ticket 04.
  - Evidence: `lens.newGame.test.ts` and `opening.newGame.test.ts`.
- [x] Editor previews and the Present row of a code hover card place a character that needs a starting item. The Requires text keeps the authored starts (D5).
  - Evidence: `codeCards.location.test.ts`, Present row; `authoredScene.test.ts` (D10).
- [x] An editor preview shows the default traits and stats that a new game starts with, and a caller's own traits, stats or placement still win (D10). The Authoring Tour's picked trait stays on when its requirement fails, and the other default picks settle around it (D9). Each has a case.
  - Evidence: `authoredScene.test.ts` (D10, three cases); `lens.newGame.test.ts` (D9).
- [x] The old start functions for the In-Play World, the travel gate, the Routine pick and the start sample are gone. Tests of behavior through them move to the module.
  - Evidence: Removed from `inPlayWorld.ts`; `setupGateStats.ts` is folded into `setupGates.ts`.
- [x] Docs: the Test Bench page says which default traits, items, time and weather the Bench starts from. One changelog fragment.
  - Evidence: `docs/Test-Bench.md`; `changelog.d/setup-gates-test-bench.md`.

Ticket 05 can run at the same time. Both read the setup stats. The one that lands second removes their old export.

For you: open Emberwatch in the Test Bench and compare the default traits of each persona with Enter World.

## Landed

- `setupWorldOf` now fails the typecheck when a caller's type does not declare a `SetupWorld` key.
- Ticket 05 landed first, so this ticket removed the `setupStatsOf` export.

**Not verified**

- Editor previews and code hover cards were not checked in the app. Tests cover them.
- A row with a closed start waits for ticket 04.

**For you**

- Open Emberwatch in the Test Bench and compare the default traits of each persona with Enter World.
- `docs/Test-Bench.md` says **Testing as** picks a trait, but the list shows only personas. That text predates this ticket.
