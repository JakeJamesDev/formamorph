# 03: Steps After the Load Become Steps of the Action

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The wait must key on the render that carries the loaded persona, which a fake port cannot prove (spec Q5 amendment, A6, A7).

**What to build:** the load runs its steps after the load itself, in order, and the four effects keyed on the save-load counter go (spec, The load order steps 7 to 9; Q5, Q13). Every load starts with no change dots, a library persona's included.

- [x] Before moving them, the ticket records today's order of the counter effects, the end of play and the dots rebase against the mounted suites, and keeps that order except where Q13 moves the rebase. Logged in the departed library persona and persona hand-over suites; see Recorded order below.
- [x] The load waits through its port until the render that carries the loaded state has refreshed the play context and the loaded library persona is no longer pending. If the game unmounts meanwhile, it stops. `loadRenderWait.test.ts` (5 cases); the mounted case "settle a library persona's traits only once its entry is in".
- [x] It then ends the new playthrough and abandons re-rolls, runs the trait settle with its history migration, seeds the Avatar, re-places the cast under the loaded state's gates, and rebases the change dots last. `saveActions.test.ts`, "the steps after the load".
- [x] The four counter effects are gone from the game view. The save-load counter stays a Game View Store field for the backdrop swap. Read in the diff: the view reads `saveLoads` only for the wait.
- [x] Unmounted family tests: the settle and the Avatar seed do not run until the port's wait resolves; the rebase runs after them. "runs the settle and the Avatar seed only after the port's wait"; red with the settle before the wait and with the rebase before the settle.
- [x] The mounted departed library persona suite passes unchanged and proves the wait under a real render. It passes unchanged. It stays green with the pending check removed, so `GameViewer.loadSteps.test.tsx` adds the case that goes red.
- [x] A changelog fragment: one 👤 Fixed entry for the change dots after a load, with the same Topic as ticket 02's entry. `In Game`.

For you: load an older save while playing a library persona, and check the panels show no change dots right after the load.

## Landed

**Recorded order (before the move).** Logged in the departed library persona and persona hand-over suites:

- In the load's own block: end of play, then the dots rebase.
- After the render, with no persona pending: end new playthrough → settle → Avatar seed → cast re-place.
- With a library persona pending: end new playthrough → cast re-place on the first render, then settle → Avatar seed on the render where the persona lands.

The build follows spec step 8 literally (spec-session ruling 1): all four steps run after the wait, then the rebase. The seed and the re-place also wait for the settle's landing.

**The load resolves at the apply.** A load awaited inside `act()` waited for a render that `act` held back, so the mounted suites hung. Load now resolves true at the end of step 6, and steps 7 to 9 run detached (spec-session ruling). The chain catches and logs its own errors. No production caller reads what the steps produce:

| Caller | Reads step output after `await load` |
|---|---|
| Dev fixture | no: nothing follows |
| Cold load | no: `void load`, then returns |
| Menu load | no: closes the dialog, clears its loading flag |
| Cross-world load | no: the same dialog path |

**Mounted suites reach the family.** `renderGameViewer` mounts one `GameActionsProvider` around `GameViewerView` (a new named export) and the probe. Before this, the test helper's `loadGame` and `saveGame` fell back to GameplayContext in every mounted suite. All 14 suites that call them pass with their assertions unchanged.

**Also in this unit (spec-session rulings).**

- Autosave captures its record before it waits for outside actions. Case: "autosaves the turn that called it when another turn lands during its wait".
- The settle and seed hooks are now plain functions (`settleOnLoad`, `seedAvatarOnLoad`). Five suites call them directly.
- Three hook cases moved to family cases.
- A family case is new: a second load before the first load's render runs only the second load's steps.
- Two mounted cases are new: a re-render settles nothing, and a pending persona's traits settle only once its entry is in.
- The choices re-roll fake in "abandons a running choices re-roll" now clears its handle on abandon, as the real re-roll does. Step 8 abandons a second time, and the real handle is already gone by then.

**Guards proven red.**

| Mutation | Red case |
|---|---|
| Settle before the wait | the wait case and the two-loads case |
| Settle on a stale store | "settles once per load, over the store as that load left it" |
| Settle on a re-render | "settle once for the load, and not again as the game renders a turn" |
| Rebase before the settle | the wait case |
| Autosave captured after the wait | the autosave case |
| No load-count check | "runs only the later load's steps…" and "ends the steps when a later load comes while the settle waits to land" |
| No check after the settle's landing | "ends the steps when a later load comes while the settle waits to land" |
| Wait ignores the pending flag | `loadRenderWait.test.ts` and the mounted persona case |
| Wait ignores the load count | `loadRenderWait.test.ts` and the mounted persona case |
| Wait misses a render before it starts | `loadRenderWait.test.ts` only. The mounted suites never reach that branch. |

### Not verified

- The cast re-place's placement call when a location is off. No unit case reaches it; the mounted parity suites are its only cover.

### For you

- Load an older save while playing a library persona, and check the panels show no change dots right after the load.
