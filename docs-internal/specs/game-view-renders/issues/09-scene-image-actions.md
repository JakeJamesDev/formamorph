# 09: Scene Image Actions

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the scene image family's bodies move into their module: start, tags, cancel and delete (spec, Game Actions).

- [x] Each action reads the stores when it runs; the scene image job lives in the Game View Store and its handles in the run-control holder. (`sceneImageOver`; tests write the stores after binding)
- [x] Each action has an unmounted test with real stores, a recording port and a test play context, covering cancel (seam 2). (`sceneImageActions.test.ts`, 21 tests; cancel of a render, of the tag pass and of a queued click; dropping the post-render abort check turns the render cancel test red)
- [x] The render guard stays green. (`App.shell.test.tsx` and `GameViewer.panelActions.test.tsx` pass)

For you: Nothing a player sees changes; generate and cancel a scene image.

## Landed

Review: both agents ran on opus (the diff is about 980 lines). Standards findings folded in: the queue replay shares `jobFor` and `begin` with the click path, the abort check narrows with `instanceof Error`, and future-tense comments are gone. The spec review found no behavior drift.

**Not verified**
- The 191 dom test files that relate to the game view ran only in prepare's gate, not here.

**For you**
- Generate a scene image, then cancel one mid-render and mid-tag pass: the card clears and no image lands.
- Click Generate while a turn runs: it waits, then draws once the turn ends. The replay now fires on a microtask after the store write instead of a React effect; the order is the same.
- Roll back a turn while its queued click waits: nothing draws.

**Notes**
- The port carries `standalonePassInput` and `contextValues` until ticket 11's module owns them; ticket 15 swaps them.
- `imageGenDisabled` comes from the settings getter; no extra port getter was needed.
- `personaReaders.test.ts`'s source guard for the scene cast now reads the module.
