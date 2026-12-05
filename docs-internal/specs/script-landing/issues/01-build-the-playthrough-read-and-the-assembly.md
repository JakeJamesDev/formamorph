# 01: Build The Playthrough Read And The Assembly

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: concurrency. The assembly mixes ref reads and render-captured reads, and a moved read point passes the gates unseen. Prior art: Turn Landing ticket 01.

## What to build

The Script Landing module exists and builds what one run reads. The game plays exactly as before. This is a prefactor: no player-visible change.

- The module sits outside React, beside the Turn Landing (spec, Implementation Decisions; ADR-0020).
- It takes one playthrough read for each run and builds the sandbox state, the turn input and the inventory step (apply and settle) that the game view builds today.
- The read names its source: live, pre-turn, or live state passed as the base. It can carry a base from the run before and a world override (spec, "The playthrough read").
- Each field keeps the read point it has today: a ref read at call time, or the value of the render that sent the turn. This ticket moves none.
- The game view builds the read and calls the module. The landing closures stay in the view; ticket 02 moves them.
- This ticket owns the module, the read's type and the read-point table. Later tickets build against them.

## Acceptance criteria

- [x] The game view's script set-up calls the module for the sandbox state, the turn input and the inventory step, and holds no second copy of the assembly. `prepareStatCode` builds the read and calls `assembleScriptRun`; `scriptInventoryRef` is gone.
- [x] The spec's Further Notes gain a read-point table: every field of the read, its source for each of the three sources, and whether it is a ref read or a render-captured read. "Read-point table (ticket 01)".
- [x] Each live-only read is named as such in the module. `PlaythroughRead` TSDoc, `Live-only:` on each.
- [x] An interface test builds a run from a live read and from a pre-turn read of the same playthrough and shows the fields that differ are the ones the table names. `scriptLanding.test.ts`, "a pre-turn read differs from a live read only in the fields…"; reinstating live pins or live traits under a base turns it red.
- [x] An interface test shows the inventory step settles: a write that breaks an equip requirement returns the automatic unequip. `scriptLanding.test.ts`, "settles a script's inventory write…", real QuickJS sandbox; the no-settle step and a settle that ignores the chain both turn it red.
- [x] A read point found to be wrong is recorded in the ticket's Landed findings for the Q10 triage and is not changed. No new one found; see Landed findings.
- [x] No existing test expectation changed. `git diff` touches no existing test file; gates green.
- [x] The module imports nothing from React and nothing from the game view. Read from its import block.
- [x] World and save `.json` shape unchanged. No type in a save or world changed.
- [x] No changelog fragment: nothing a player can see changed.

## Landed

**Findings (Q10 triage):** no read point beyond the spec's Q10 table looked wrong. The read keeps two the table already holds: the inventory step reads the latest render's gated world at each write (Turn Landing Q40, Q47), and text pins in a replay stay unverified. Review found one dependency-list change in `applyScriptOps`; it was put back.

**Not verified:** nothing unticked. The mounted script tests ran only through the gates, not by hand. Module coverage from its own tests: 81.7 % statements, 66 % branches; `writtenBy`, the quiet-replay step, the text pins and the health penalty run only through the mounted tests.

**For you:**
- Play three turns in a world with scripts on stats, traits and items, and check the stat bars, the log and the choices read as before.
