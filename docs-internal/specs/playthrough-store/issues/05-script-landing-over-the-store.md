# 05: The Script Landing Over the Store

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: detached and parallel runs land through their own short drafts in the order they finish (Q10b).

**What to build:** the **Script Landing** runs each script over a read of the store and lands the result through one short draft with no await inside it (Q10). Detached runs (switch runs, item event runs) and parallel runs each land through their own draft, onto the latest state, as today. The item, Effect and Body settle moves into the module over the store (Q9). The Script Landing no longer waits for a render.

This ticket defines the shared effect capabilities (Q13, Q14) once; tickets 06, 08 and 09 compose them. The Script Landing's port holds only effects outside the playthrough. Its ref mirrors and adapter state members go. Its mounted tests move to its entry (Q7). Players see no change.

- [x] A run lands through one short draft with no await inside it. *(`storeLandTarget` refuses a thenable step and the store drops its draft: `landTarget.test.ts` "refuses an async step".)*
- [x] Tests show two runs between turns that finish in either order land as today. *(`scriptLandingBetweenTurns.test.ts` "two runs between turns", both orders.)*
- [x] A test shows a detached run that finishes after its parent landed lands onto the latest state. *("a detached run" in the same file.)*
- [x] The settle reads earlier writes in the same landing with no render wait; `useLandedWrites` has no caller from the Script Landing. *(`storeSettle.test.ts`; "Effect ticks between turns" runs the second tick over the first's writes. Its one remaining caller is the Turn Replay's `assembleOutput`.)*
- [x] The shared effect capabilities exist, and the Script Landing's port holds only effects. *(`playEffects.ts`: `PlayEffects`, `LandingStops`, `PlayLanding { target, reads, context, port }`. Port members kept by Q-c are listed below.)*
- [x] The Test Bench uses its own store and the same assembly as play. *(`turnOneRead.ts` seeds its own store and reads through `playthroughReadOf` and `assembleScriptRun`; the Test Bench only assembles, Q-f.)*

For you: Nothing a player sees changes.

## Landed

**For you:** nothing a player sees changes.

**What moved**
- `landTarget.ts`: `LandTarget` with `land`, `afterLand` (Q-a, Q-h), and `landed()` for a caller that needs a step's result. A step queued behind an open draft still hands back its unequips and events.
- `storeSettle.ts`: `commitItemInstances`, `settleLive`, `commitGatedTraits` over the store (Q-g). `scriptOps.ts`: `applyScriptOps`, `landStatEvents`.
- A landing is `{ target, reads, context, port }`. The context holds run control, authored data and helpers; the port holds effects.
- `latestTurnLanding.ts`: a run's world writes outside a turn (memory verbs, weather, pins, memory and diary lines, named writes) land on the latest turn inside the land step, so its written-slice record holds them. The held writes land the same way once the turn ends. `landOnLatestTurn` is no longer a port member.
- Removed mirrors (Q-e): `liveTraitStateRef`, `liveItemsRef`, `liveRuntimeItemsRef`, `inventoryReadsRef`, `betweenTurnsPortRef`.

**Port members kept (Q-c)**

| Member | Moves in |
|---|---|
| `barDeltas`, `traitCascade`, `effectTime` | 06 |
| `beforeBoxShare` | 08 |

Besides `log`, `callouts` and `startTotals`, the port has one new member: `weatherChange`, the Weather Change report a landed weather write starts after its land.

**Mirrors kept**
- Under Q-e, for 06: `entityStatsRef`, `rawGlobalStatsRef`, `weatherRef`, `effectTimeRef`.
- For 06's readers: `weatherRef`, `fullMessageHistoryRef`, `memoryNotesRef` (and `memoryPinsRef`, `turnTextEditsRef`, `deletedIdsRef`). They follow the committed store at render, as before. The latest-turn landing no longer writes them.
- `liveCodeStateRef`, a render-time code read for the run read (Q12 parity). Ticket 08 decides it. `playthroughReadNow` also keeps its render reads (entity stats, weather, Option values, persona, gates, library); 11 mounted re-roll tests failed without them. Ticket 13 should note these overrides.
- GameViewer's own `landMemoryWrites` stays for the Turn Landing (06); the Script Landing uses `landMemoryVerbs`.

**Other notes, for the spec session**
- Q-d: held writes already reset on load through `abandonPlay`. No changelog fragment: a player could not reach the bug. The new test loads a real save (`GameplayContext.store.test.tsx`).
- `heldWrites` and `heldChanges` are unsaved slices; the save shape is unchanged. The type-closure `.files.txt` manifests grew; the `.types.txt` files did not change.

**Not verified**
- The `committed` guard in `landScriptRun`: forcing it false fails no test.
- `GameViewer.uiLanguage` "byte-equal to English with thinking mode precall" failed once in a full mounted run under load 1.3x. It passes alone and at base.
- Ticket 08 decides `afterLand` and `landed()` over the re-roll draft.

**Judgment calls named, not fixed:** `commitItemInstances` takes 11 positional parameters; the trait-slice writers repeat.
