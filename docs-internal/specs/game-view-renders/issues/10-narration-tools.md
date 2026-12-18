# 10: Narration Tools

Status: ready-for-human
Blocked by: 06, 11
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the narration tools family's bodies move into their module: memory, diary and read-aloud regenerate, the slash commands and their preview, the narration rescan, and the mention correction; the mention cards' pick and correct callbacks read the stores when they run (spec, Game Actions; Q17, Q23).

- [x] Each action reads the stores when it runs; a write between binding and calling is seen. (`narrationToolActions.test.ts`: history, readings, location, discovered characters)
- [x] The mention pick and correct callbacks act on the latest reading even when two corrections land before a render. ("keeps both of two corrections")
- [x] Each action has an unmounted test with real stores, a recording port and a test play context (seam 2). (31 tests; guards proven by putting back six bugs)
- [ ] The render guard stays green.

For you: Nothing a player sees changes; correct a mention card and run a slash command.

## Landed

Review: both agents ran against `fac45aafd`. The standards agent found no hard violation. The spec agent found one behavior shift, in the turn's meet-named call; it now reads the cast as the send found it (`startReads`).

**Not verified**
- The render guard stays green: the mounted `GamePanels`, `GameViewer` and guard suites ran in prepare's gates only, not by hand here.

**Helpers and mocks touched**
- `src/test/gamePanels.tsx`: `RescanningMiddlePanel` calls the module's `rescanSceneOver` over the staged store. No member name changed.
- `src/lib/personaReaders.test.ts`: two source-scan patterns now point at the moved readers (`rescan`, `present ids`).

**For you**
- Nothing a player sees changes; correct a mention card and run a slash command (`/markdown test`, `/choices test`).
