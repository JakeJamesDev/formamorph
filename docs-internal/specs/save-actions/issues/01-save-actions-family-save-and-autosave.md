# 01: Save Actions Family With Save and Autosave

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a new family built like the page and history actions, with no save-shape change and no open decision.

**What to build:** the **Save Actions** family exists as the sixth Game Actions family, and the menu save and the autosave after a turn go through it (spec, The family; Q1, Q7). Saving behaves exactly as today. This is the expand step: GameplayContext keeps its save and autosave calls so its own suites still pass; ticket 04 removes them.

- [x] The family is built once for the mounted game over the Playthrough Store, the Game View Store, run control, the play context, outside actions and an effects port, like the page and history actions. The Game Actions object and its family shape list include it. (`saveActionsOver` in `useState`; `GameActions.save`, `SAVE_SHAPE`)
- [x] The menu save calls the family's save with the name and the menu's options. It waits for outside actions to go idle first, as today. (`saveActions.test.ts`: waits for idle)
- [x] The autosave after a turn calls the family's autosave, under the settings and the world as they stand. (`autosaveTurn` calls `saveActions.autosave()`; settings from the port getter)
- [x] GameplayContext's save and autosave calls and the family share one save implementation; nothing is copied. (`createSaveWriter` in `saveWriter.ts` serves both)
- [x] The test gameplay helper's save member forwards to the family; the GameViewer suites that call it keep their steps and assertions. (`testGameplay.ts` forwards where a host is mounted; mounted suites run in prepare's gates)
- [x] Unmounted family tests over real stores and fake-indexeddb: save waits for outside actions to go idle; autosave writes its slot. (`saveActions.test.ts`, 5 cases; removing the idle wait fails 2)
- [x] The glossary's Game Actions entry and the Game Actions object's code comment name six families. (`GLOSSARY.md`; `gameActions.ts` comment)

## Landed

**Not verified**
- The 13 mounted GameViewer suites that call the helper's save: they run in prepare's gates, not in the review gates. The helper's save now waits for outside actions to go idle, as the menu save does.

**For you**
- Nothing for a player: saving and autosave behave as before.
