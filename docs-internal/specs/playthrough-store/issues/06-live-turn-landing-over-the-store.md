# 06: The Live Turn Landing Over the Store

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: step order while an After the AI script waits on the player, and the regen invariant (Q10c, Q12).

**What to build:** the **Turn Landing** in live mode and in the clock edit writes the store directly, step by step, with no draft (Q10). The regen tick writes at today's point. The After the AI batch is assembled from the stats before the tick and folds the tick in itself, so regen applies once (Q12). A throw mid-landing leaves the writes so far, as today. Its port composes the shared effect capabilities and holds only effects. Its render waits, the settle effect and its ref mirrors go. Its mounted tests move to its entry (Q7). Players see no change.

- [x] Tests show the regen tick and the After the AI batch compose as today, at the same values, with regen applied once.
- [x] A test shows an After the AI script that waits on the player leaves the stat changes, regen and the clock already in the store.
- [x] Tests show the settle and the Each Turn ticks see earlier writes in the same landing.
- [x] The clock edit lands as today.
- [ ] The Turn Landing's port holds only effects; the settle effect and `useLandedWrites` are gone.

For you: Nothing a player sees changes.

## Landed

- The Turn Landing writes the store step by step in live mode, in a stat re-roll and in the clock edit. It takes `{ target, reads, context, port }`, and its port holds only effects (`TurnLandingEffects`). The re-roll keeps its own members in `StatRerollEffects` until ticket 08.
- `useTurnSettle` and its settle effect are gone. The settle runs inside the landing over the store, and its switch runs land through `TurnScripts.runSettleRuns`.
- The bar deltas, the trait cascade banner and the Effect time are unsaved slices (`statDeltas`, `traitCascade`, `effectTime`). A load behaves as before: it clears the bar deltas and the Effect time (`LOAD_RESETS`) and keeps the banner (`KEPT_ON_LOAD`). `saveCodec.test.ts` covers both.
- The unmounted tests at `landTurn` and `landClockEdit` hold the Turn Landing subjects: `turnLanding.test.ts`, `turnLanding.scripts.test.ts` (the real Script Landing on one store), `turnLanding.clockEdit.test.ts`, `turnLanding.effects.test.ts` and `turnLanding.memory.test.ts`.

### Not verified

- **ticket 08:** the live After the AI batch's no-base entity read stays render-held (`entityStatsNow` reads `entityStatsRef`).
- **ticket 08:** one render wait stays, before the Each Turn ticks only (`awaitRender`), because pins stay render-held (Q27). So the "port holds only effects; `useLandedWrites` gone" line stays unticked for live mode.
- **tickets 08 and 09:** `useLandedWrites` keeps its other users (turnReplay.ts render waits, the Action List Runner's `awaitRender`). The ticket that drops the last user deletes the hook.
- No mounted case was deleted. Each subject case is mixed, so it stays for 08 and 09:
  - turnSettle: one case that also re-rolls stats. Unmounted: `turnLanding.scripts.test.ts` "settles over the After the AI batch's writes", and the settle cases in `turnLanding.test.ts`.
  - eachTurnLanding: every case also re-rolls or runs a Before script. Unmounted: "runs the Each Turn scripts over the After the AI batch's writes" and the Each Turn block in `turnLanding.test.ts`.
  - clockAdvance "charges the clock, regen and starvation once": it also checks On Call tool calls and the narration prompt. Unmounted: "applies regen once with the After the AI batch" and the starvation block in `turnLanding.test.ts`.
  - clockWait forward and set-back: they also check the undo tray and the next turn's prompt. Unmounted: `turnLanding.clockEdit.test.ts`.
- Judgment calls:
  - The starvation log line uses `i18n` directly in the landing.
  - The memory mirrors stay for the re-roll; live mode writes notes, meets and memory verbs on the store.
  - The view's `code` and `statEnabled` reads stay render-held, because they hold the turn's sent Options.
  - The context's helpers (`moveByCode`, `placeFollowers`, the Inventory pass) still write through the view's setters, which are synchronous store writes. A later ticket can move them into land steps.
  - While a live turn runs, the view's runs read `entityStats`, `weather` and met characters from the store, not the render-held refs (`liveLanding` in `playthroughReadNow`). The mounted landing tests pass unchanged with it, and they fail without it.
  - The turn fakes moved to `src/test/` (`turnLandingFakePort.ts`, `statRerollFakePort.ts`), because the bundle check reads every non-test file in `src/lib`.
  - `turnLanding.ts` line 361 is not covered: starvation that lands on an entity holder. The fixture reads hold no entity owners.
