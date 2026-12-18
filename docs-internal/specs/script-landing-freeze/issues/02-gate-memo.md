# 02: Gate Memo

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: the memo sits under every land step's reads; a stale key lands wrong traits and the gates see only the bundled worlds.

**What to build:** Trait gates are evaluated once per distinct input, and every reader shares the result: the play reads and the hooks that resolve the in-play world (Q13). The key is the identities of the state slices the evaluation reads, never a whole-state version, because a land step's state is one view whose slices change. One bounded cache per mounted game, never a module-level store (ADR-0023); this ticket decides where it hangs.

- [x] A draft write inside a land step shows at the next gate read; a key that misses a slice fails this test. `gateMemo.reads.test.ts`: one case per state slice and per authored list, plus the library persona. Dropping each of the 23 key items in turn failed a case (scripted mutation run).
- [x] N readers of one state cost one evaluation, counted through a test seam. `gateMemo.readers.test.tsx`: 4 hook readers and 3 play reads after one store write cost 1 `evaluateGates` call; a turn's frozen reads share it too.
- [x] Every bundled world gives the same gate results with the memo as without it, over a scripted turn. `gateMemo.bundled.test.ts`: gates added over each world's own ids (no bundled world ships one), writes landed through `storeLandTarget`, each world flips a verdict; a stale memo fails all 8.
- [x] The cache is bounded and is dropped when the game unmounts. Bounded at 8 (`gateMemo.test.ts`); cleared on the provider's unmount (`gateMemo.readers.test.tsx`).
- [x] On the large community world (kept outside the repo; the throwaway handoff probe drives it), gate time per turn is recorded before and after in the Landed section.

## Landed

**Where it hangs:** the per-game play context (`createPlayContext`), shared by the play reads, a running turn's frozen reads and `useInPlayWorld`.

**Gate time per turn, Glowing Forest 0.9** (headless probe, cloud default endpoint, `evaluateGates` profile time from send to choices):

| Run | Gate time | Turn profiled |
|---|---|---|
| Before (base) | 3716 ms | 35.7 s |
| After | 31 ms | 26.4 s |

- ⚠️ The probe takes Cancel on each `player` prompt, so prompting runs fail and drop their writes. That undercounts misses; real play should miss about once per writing run.
- A first build missed half the gain (1866 ms): a turn's `frozenPlay` context had no memo. A debug run then counted 1469 hits and 25 misses.

**Not verified**

- None.

**For you**

- On the large community world, play one turn and watch for the stall before the choices appear. It should be far shorter.
