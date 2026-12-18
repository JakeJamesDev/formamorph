# 17: Game View Renders Nothing It Does Not Show

Status: ready-for-agent
Blocked by: 13
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: stale closures. Each read that leaves the render can freeze a value that a snapshot or handler still needs, and ticket 13 stopped short here.

**What to build:** the game view finishes Q4 and Q22: a write to the clock, the stats or the history no longer renders it, because it shows none of them (spec, The game view; Q4, Q21, Q22, Q43, Q44). The Tools and Help snapshots go first, so that no closure goes stale when the reads leave the render.

- [ ] The Tools and Help snapshots (`toolMemorySource`, `playerViewReach`, the Help worlds) read the stores at call time, and the `sceneOnScreen` adapter is gone or moved out of the view.
- [ ] Each composite hook read in the game view moves to the render, panel, call time or effect that needs it; the Landed section lists the reads that stay and why.
- [ ] The render guard asserts 0 game view renders for `gameTime`, `globalStats` and `fullMessageHistory` writes, in all three layouts.
- [ ] The `bodyPicks` push is a store subscription per Q43, not a layout effect, and the render guard writes a trait change and asserts the view's count.
- [ ] Every panel count in the render guard stays as it is.

For you: Open Tools Try It and the Help window mid-game, and play a turn with a Stop; nothing a player sees changes.
