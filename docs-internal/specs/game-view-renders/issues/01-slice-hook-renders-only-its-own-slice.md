# 01: Slice Hook Renders Only Its Own Slice

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a small hook change with a unit seam and no listed risk.

**What to build:** the slice hook renders its reader once on a write to its slice and never on a write to another slice (spec, The slice hook; Q5, Q21). The hook compares before it sets state, still never forces a synchronous render, and accepts any slice store so the Game View Store can use it.

- [x] A unit test over a real slice store with two readers of two slices shows exactly one render on a related write and zero on an unrelated write, for the first write after mount, repeated writes and alternating writes (seam 0). `storeSlice.test.tsx`: 5 of 6 cases failed on the old hook; with the compare removed 4 fail.
- [x] The hook is generic over any slice store; the Playthrough Store hooks keep their signatures. Typecheck green; `usePlaythroughSlice` files untouched.
- [x] A write still schedules its render; no reader renders synchronously inside a write. Test "schedules the render and never renders inside the write" fails with `flushSync` added.

For you: Nothing a player sees changes.

## Landed

**Not verified**
- None.

**For you**
- Nothing a player sees changes.

Review: own read replaced the two agents (93 changed lines, effort medium). `usePlaythroughSelector` and `usePlaythroughState` stay untouched by the spec session's ruling.
