# 17: Game View Renders Nothing It Does Not Show

Status: ready-for-human
Blocked by: 13
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: stale closures. Each read that leaves the render can freeze a value that a snapshot or handler still needs, and ticket 13 stopped short here.

**What to build:** the game view finishes Q4 and Q22: a write to the clock, the stats or the history no longer renders it, because it shows none of them (spec, The game view; Q4, Q21, Q22, Q43, Q44). The Tools and Help snapshots go first, so that no closure goes stale when the reads leave the render.

- [x] The Tools and Help snapshots (`toolMemorySource`, `playerViewReach`, the Help worlds) read the stores at call time, and the `sceneOnScreen` adapter is gone or moved out of the view. *Verified: `gameSnapshots.ts` reads the play reads per call; the `GameViewer.helpWorld` tests and the `personaReaders` scans pass; `sceneOnScreen` is gone.*
- [x] Each composite hook read in the game view moves to the render, panel, call time or effect that needs it; the Landed section lists the reads that stay and why. *Verified: `useResolvedWorld` and every `usePlaythroughSlice` are gone from `GameViewer.tsx`; see Landed.*
- [x] The render guard asserts 0 game view renders for `gameTime`, `globalStats` and `fullMessageHistory` writes, in all three layouts. *Verified: the guard counts at `useProvideGameActions` (Q2); a re-added `gameTime` read in the view fails all three layouts.*
- [x] The `bodyPicks` push is a store subscription per Q43, not a layout effect, and the render guard writes a trait change and asserts the view's count. *Verified: a `useStoreLayoutWatch`; the `disabledTraitIds` row asserts view 0, Left 1 and Right 1 (both resolve names under the traits in force), Middle 0; a re-added `disabledTraitIds` read in the view fails all three layouts.*
- [x] Every panel count in the render guard stays as it is. *Verified: the spec review compared each count with the base version.*

For you: Open Tools Try It and the Help window mid-game, and play a turn with a Stop; nothing a player sees changes.

## Landed

**What changed**

- The game view reads no Playthrough Store slice in its render. The backdrop, the weather, the soundtrack and each dialog are small components in `GameViewLayers.tsx` that read their own slices (Q1).
- Slice-keyed effects are store watches (`storeWatch.ts`, `useStoreWatch.ts`). The right rail's dots live in the Game View Store, kept by a Game Actions watch (`changeDotsWatch.ts`, Q3).
- The log's scroll to a new line moved into the Left panel, which renders the log.

**Reads that stay in the view's render, and why**

| Read | Why it stays |
|---|---|
| `useGameData()` | The authored world; immutable in play, so no play write renders it. |
| `useSettings()` | The prompts and toggles every call reads; a settings change rightly rebuilds the calls. |
| `useGameplay()` | Stable save and load actions. |
| `useLibraryPersona()`, `usePlaceholderSession()` | Play inputs `useProvideGameActions` hands to the actions. They change on a start, a load or a persona switch, not on a clock, stat or history write. |
| `useGameView('saveLoads')` | Each load reruns the load-settle effects. |
| `useGameView('debugTurns')` | The AI Context dialog's pager, which the view lays out. |
| `useIsMobile()`, `useDevRoute()`, `usePrefersReducedMotion()` | The layout the view owns. |

**Not verified**

- The Body picks push is not seen to render the view only once when the picks themselves change: the guard's trait changes no Body pick.
- The early quote read's cast is cached per store state; its streaming cost is not measured.
- No browser run: Tools Try It, the Help window and a Stop mid-turn are covered by the unit and view tests only.

**For you**

- Open Tools Try It and the Help window mid-game, and play a turn with a Stop. Nothing a player sees changes.
