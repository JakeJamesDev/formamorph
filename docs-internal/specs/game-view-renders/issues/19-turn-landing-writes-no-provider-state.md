# 19: The Turn Landing Writes No Provider State

Status: ready-for-human
Blocked by: None (17 is done)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The cause is measured but not located; the fix size depends on what the writes are.

**What to build:** when choices show and the turn lands, `GameplayProvider` and `SettingsProvider` each call setState. Every context reader then renders again, including the game view and its closed dialogs: one traced landing had 487 ForwardRef, 246 Tip and 170 Dialog renders (Q46). Find each write. Remove it from the landing, or move it to a store slice that its readers subscribe to.

- [x] Landed names each landing-time `GameplayProvider` and `SettingsProvider` setState, with its source. A fiber probe named each changed state hook per commit; see the table below.
- [x] Each one is gone from the landing or moved to a slice. The render guard asserts 0 game view renders for a turn landing. `the turn landing › renders no game view and no Gameplay or Settings provider` asserts view, Gameplay provider and Settings provider renders all at 0. It is red on Base only through ticket 18's `debugTurns` read, and goes green at prepare's rebase.
- [x] The `LeftPanelBody` (2–6 times) and `MiddlePanelBody` updates at the landing are counted. Any beyond one per write are cut. After the fix, the browser probe shows Left, Middle and Right render once at the turn commit and once at the wait end. That is one per write, so nothing further was cut.
- [x] The handoff probe (`e2e/perf/choices-handoff.spec.ts`, untracked on the main checkout; it runs only with `E2E_PERF`) reports the landing's dropped frames before and after. Paired runs; the numbers are below.

Measured after ticket 17: the landing's worst frame gap had a median of 100–133 ms, about 10 dropped frames at 60 fps. React was busy for 321–444 ms across the landing window.

For you: play three turns with choices on. The choices appear without a visible hitch.

## Landed

Order: lands after ticket 18 (Q48), so the guard's view count reads 0 on main.

| Landing-time write | Source | Where it went |
|---|---|---|
| `GameplayProvider`, `statDeltas` slice | the provider built the bar deltas for `StatDeltasContext` | Gone from the provider. `useStatDeltaBars` reads the delta slices in its reader; the provider keeps only the timer calls. |
| `GameplayProvider`, `entityStats` and `entityStatBaseline` slices | the same deltas, plus the library persona's backfill effect | Gone. The reader computes the followed deltas. The backfill follows a store subscription with an updater write. |
| `GameplayProvider`, `gameTime` slice | `addSystemLogEntry` stamped the render's clock | Gone. The log line reads the clock when it is written. |
| `GameplayProvider`, `isWaitingForAI` slice (wait end) | the `turnActivity` effect | Gone. A store subscription sets `turnActivity`. |
| `SettingsProvider`, `reasoningObserved` counter | `noteReasoningReply` bumped it to wake the observation resolve | Gone. The reply calls the resolve through a ref. |
| `SettingsProvider`, `FORMAMORPH_reasoningSupport` cache | the resolve stored a record equal to the cached one | An equal record now keeps the cache (`sameReasoningCapability`). |

Handoff probe, paired runs in this worktree with only the four changed source files swapped (median of runs 1–4; run 0 warms the server):

| Landing window, choices shown −400 to +600 ms | Before | After |
|---|---|---|
| Live cloud endpoint: JS time | 371 ms | 214 ms |
| Live: main thread busy | 501 ms | 330 ms |
| Live: dropped frames (5 runs) | 6 | 4 |
| Mock endpoint: JS time (8 runs) | 115 ms | 106 ms |
| Mock: worst frame gap | 67 ms | 67 ms |

On the mock endpoint the Settings writes never fire, and a `GameplayProvider` render is cheap because its children bail out, so the mock shows no measurable change. Both sides include ticket 18's `debugTurns` view render.

**Not verified**

- First-ever capability record: on a new endpoint and model, the first resolve still writes a new record, and every settings reader renders once. It happens once per endpoint, not per landing, so the guard measures the second turn.
- jsdom only: after the landing, Middle renders about 11 more times with no store write. The browser probe does not show this. The cause was not found.
- The landing guard runs in the desktop docked layout only.
- Live probe: after the choices show, three more `choices` writes render Left and Middle once each. That is one per write, and the duplicate writes were not traced.

**For you**

- Play three turns with choices on. The choices appear without a visible hitch.

