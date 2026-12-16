# 06: The Live Turn Landing Over the Store

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: step order while an After the AI script waits on the player, and the regen invariant (Q10c, Q12).

**What to build:** the **Turn Landing** in live mode and in the clock edit writes the store directly, step by step, with no draft (Q10). The regen tick writes at today's point. The After the AI batch is assembled from the stats before the tick and folds the tick in itself, so regen applies once (Q12). A throw mid-landing leaves the writes so far, as today. Its port composes the shared effect capabilities and holds only effects. Its render waits, the settle effect and its ref mirrors go. Its mounted tests move to its entry (Q7). Players see no change.

- [ ] Tests show the regen tick and the After the AI batch compose as today, at the same values, with regen applied once.
- [ ] A test shows an After the AI script that waits on the player leaves the stat changes, regen and the clock already in the store.
- [ ] Tests show the settle and the Each Turn ticks see earlier writes in the same landing.
- [ ] The clock edit lands as today.
- [ ] The Turn Landing's port holds only effects; the settle effect and `useLandedWrites` are gone.

For you: Nothing a player sees changes.
