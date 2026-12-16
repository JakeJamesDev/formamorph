# 01: Quiet Replay in Turn Replay

Status: ready-for-human
Status note: Waits for the running-turn spec to land. Do not start before it.
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk: the quiet replay writes nothing to the game, and the mounted choices tests check the whole result.

**What to build:** the Turn Replay module exists with its effects port, and the scripted choices rerun goes through it. A choices re-roll in a world whose scripts change choices reruns them through the module's quiet replay. The choices re-roll's short flow (request, hold, show, patch) stays in the view (Q1). Players see no change.

The module owns the quiet run order (Q2): the start scripts on a fresh game's first page, the before box, each On Call write, then the During AI Output writes. Each run goes through the Script Landing. The turn's script view, its memory at its start and the threshold stats move with it. The replay stops on its signal only, and it starts no Running Turn. The port gives a fresh playthrough read per run (Q10).

- [x] The scripted choices rerun is the module's entry point; the view's copy of the quiet replay is gone. (`rerunChoiceScripts`; the view's copy removed)
- [x] The view's quiet-mode code path and the frame helpers it alone used are deleted, not left beside the module. (grep: no `quietly`, `quietItems`, `PreparedStatCode.quiet`)
- [x] A module test with the recording port and the real sandbox reads the quiet run order from what each script reads and the choices it returns. (`turnReplay.test.ts` order test; reversed and swapped runs fail it)
- [x] A module test shows the quiet rerun makes no write call on the port. (`turnReplay.test.ts`; an added write fails it)
- [x] Module tests cover a rerun that changes the choices and one that does not, and a Stop that ends the rerun. (`turnReplay.test.ts`, 8 tests)
- [x] `GameViewer.choicesWrite`, `choicesCast`, `choicesRerollStop` and `choicesRerollTools` pass unchanged. (run with the reroll files)
- [x] The view's land-mode replay still works for the stat re-roll until 03 moves it; the 15 `GameViewer.reroll*` files pass unchanged. (run with the choices files)

## Landed

The quiet replay is in `src/lib/turnPipeline/turnReplay.ts`. The view keeps the land replay until 03 and imports the shared helpers (Q13). The Inventory pass is a port callback (Q14).

**Not verified**

- Nothing.

**For you**

- Nothing.
