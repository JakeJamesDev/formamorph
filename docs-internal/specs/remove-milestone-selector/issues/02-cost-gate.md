# 02: Cost Gate

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: extends the existing turn cost model (memory-turn-model, memory-cost-model) with no prompt, save or world change; token counting only.

## What to build

The gate that decides, with no generation, whether removing the selector saves money (spec: Cost gate; Q7, Q10, Q23, Q24).

- Build every request a turn sends with the app's own builders, in both arms, at each band from 01 and at all three tier windows: narration, planner, Formaquestion, selector, summary.
- Today's arm drops summaries at 01's estimated keep rate, across its sensitivity range. Run with Limit Memories off and on.
- Simulate prefix caching per arm over consecutive turns: a band that changes misses the cache from the change onward. Report the no-cache and the prefix-cached bound per band and tier.
- Price with production's prices and each request type's own cached share from the private note.
- Formaquestion enters at a fixed assumed rate of questions per turn; report the break-even rate.
- Net cost per turn = the selector's cost minus the added cost of every request that carries more memories.
- The plan states what differs from Keep Every Memory ticket 03's cost result.

## Acceptance criteria

- [ ] Net cost per turn by band and tier, both bounds, across the keep-rate range and Limit Memories off/on
- [ ] Spend-weighted total across tiers for the long-save bands (Q23), with each tier reported
- [ ] Short-save band against Q10's 2%
- [ ] Formaquestion break-even rate
- [ ] A `## Verdict`: pass or fail against Q23 and Q10, the numbers as percentages, and what they do not show. On a fail, the landing message to the spec session says so in its first words; by Q22 the effort stops.
- [ ] Prices and production figures stay in the private note
