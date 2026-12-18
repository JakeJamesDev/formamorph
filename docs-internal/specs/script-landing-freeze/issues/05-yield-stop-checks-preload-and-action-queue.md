# 05: Yield, Stop Checks, Preload and Action Queue

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency inside the Script Landing; an interleave bug writes into a closed game or overwrites a player's mid-turn action.

**What to build:** The Script Chain gives the browser a frame between runs, and the page keeps drawing on many-runs worlds (Stage 1). The 50 ms gate goes on for the first fixture.

- Yield with `scheduler.yield()` where present, a MessageChannel post otherwise. The budget keeps the longest slice under about 33 ms.
- The yield and its clock sit behind an injectable port in the chain's loop, so tests force a yield after run N.
- Stop checks at each yield: unmounted, the play signal, the re-roll signal; for During AI Output runs, the output run's round.
- Panel actions that write the playthrough during a Script Landing queue and apply when it ends, in click order (Q6).
- The sync engine preloads when a game with Scripts mounts; the Asyncify engine too when any Script names `player`.
- Correct the **Script Landing** glossary line about the Test Bench.

- [ ] The first fixture's E2E gate fails when the longest slice on the second turn exceeds 50 ms, and passes with the yield in.
- [ ] Interleave tests: a panel stat write, an inventory write and an equip wait and apply after the landing; a save waits or captures the pre-chain state; an unmount stops the chain and nothing writes after; a Stop during the live After landing does not cancel it; a retract stops a During AI Output run's chain.
- [ ] Every fake-timer suite that reaches a Script Chain runs green, and no MessageChannel port holds a test process open.
- [ ] The first turn of a session pays no engine load in the recorder's numbers.
- [ ] The Landed section records the yield's render cost on the second fixture.
