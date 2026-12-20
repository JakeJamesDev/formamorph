# 01: Save Actions Family With Save and Autosave

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a new family built like the page and history actions, with no save-shape change and no open decision.

**What to build:** the **Save Actions** family exists as the sixth Game Actions family, and the menu save and the autosave after a turn go through it (spec, The family; Q1, Q7). Saving behaves exactly as today. This is the expand step: GameplayContext keeps its save and autosave calls so its own suites still pass; ticket 04 removes them.

- [ ] The family is built once for the mounted game over the Playthrough Store, the Game View Store, run control, the play context, outside actions and an effects port, like the page and history actions. The Game Actions object and its family shape list include it.
- [ ] The menu save calls the family's save with the name and the menu's options. It waits for outside actions to go idle first, as today.
- [ ] The autosave after a turn calls the family's autosave, under the settings and the world as they stand.
- [ ] GameplayContext's save and autosave calls and the family share one save implementation; nothing is copied.
- [ ] The test gameplay helper's save member forwards to the family; the GameViewer suites that call it keep their steps and assertions.
- [ ] Unmounted family tests over real stores and fake-indexeddb: save waits for outside actions to go idle; autosave writes its slot.
- [ ] The glossary's Game Actions entry and the Game Actions object's code comment name six families.
