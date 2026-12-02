# 01: Extract The Live Turn Landing

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

The live turn lands through the Turn Landing module, and the game plays exactly as before. This is a prefactor: no player-visible change.

- The Turn Landing is a plain async operation outside React, placed with the Turn Pipeline after the commit computation (spec, Implementation Decisions; ADR-0019).
- It owns every step from the During AI Output writes to the armed snapshot and the cleared before-box undo, in the order the spec lists for live mode (Q5).
- The game view passes one effects port: its existing domain operations, as trusted callbacks. Pure helpers are direct imports of the module. Values that can change across an await are read through the port at the moment of use.
- The move offer, the reveal hold, the Stop check after the reveal, the turn count, the started flag and the scene image stay in the game view (Q5).
- This ticket owns the module, the port type and the recording fake port that later tickets' tests use. It takes a mode input with one mode, live; ticket 02 adds the stat re-roll.
- The Effect time, the copy retime, the early Go, the World Weather report, Effect expiry and the Each Turn scripts are landing steps and move with the rest. In this ticket the Effect step still comes from the Turn Commit; ticket 11 moves it (Q21).
- The stat re-roll and the choices re-roll are not touched.

## Acceptance criteria

- [x] The live turn's landing runs through the Turn Landing; the game view holds no second copy of the live order. `applyTurnCommit` calls `landTurn` with `turnLandingPort`; an independent spec review compared the removed body step by step and found no reorder, drop or moved read.
- [x] An interface test with the recording fake port asserts the full live order from the spec, step by step. `turnLanding.test.ts` "lands every step in the live order", plus "skips the steps a plain turn has nothing for".
- [x] An interface test shows the wait for stat code falls after time passes and before the code writes merge; moving the wait fails it. "waits for stat code after time passes and before the code writes merge"; moving the wait before `passTime` failed 3 tests, merging before the wait failed 3 tests.
- [x] An interface test shows a Stop signal raised during the landing still lands every step and only gates the choices, as today. "lands every step when Stop is raised…" and "shows the scripted choices of a turn that held none…"; a mutant that ends the landing on Stop failed both.
- [x] No existing test expectation changed. The diff adds `turnLanding.test.ts` only and touches no existing test file; prepare's affected tests run the mounted game-view tests.
- [x] The module imports nothing from React and nothing from the game view. Its direct imports are lib modules only (read from source). See the Landed finding on a transitive edge.
- [x] World and save `.json` shape unchanged. No type in `src/types` or the save envelope changed (diff read).
- [x] No changelog fragment: nothing a player can see changed. None written.

For you: play three turns in a world with scripts, an Inventory pass and a follower, with one move, and check the turn log, stat bars and choices read as before.

## Landed

**Findings**

- Spec order wording: the spec lists "Effect time set → Effect copies read"; the live code read the copies first, then set the time. The landing keeps the code's order, and the order test asserts it. The two steps touch separate refs, so either order lands the same. The spec line can be aligned.
- Transitive React edge, pre-existing: `computeTurnCommit` reaches React through `src/lib/worldPrompt.ts` and `@dnd-kit` (esbuild metafile). The Turn Landing imports `computeTurnCommit`, so a bundle of it holds React. The module's own imports are React-free.
- Turn count: `cardTurns.countTurn` now runs right after the landing, after the before-box undo clear (ruling Q25). Checked: it reads neither `beforeBoxUndoRef` nor `turnStartItemsRef`.
- The worktree setup hook could not rename the branch; the user approved a manual `git branch -m ticket/turn-landing-01`.

**Not verified**

- Nothing in the live game was played: the turn-by-turn feel is the For-you step.

**For you**

- Play three turns in a world with scripts, an Inventory pass and a follower, with one move, and check the turn log, stat bars and choices read as before.
