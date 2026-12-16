# 11: Move the Lib Hooks and Modals to Slice Hooks

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: mechanical migration batch with the gates checking the whole result. No listed risk.

**What to build:** batch 2 of the consumer migration (Q3). The shared lib hooks and the modals that read playthrough state move to slice hooks in place of `useGameplay()`. Players see no change.

- [x] Every lib hook and modal in this batch reads playthrough state through slice hooks. Typecheck, affected tests.
- [x] No file in this batch calls `useGameplay()` for playthrough state. A scan of every destructure against the slice keys found none.
- [x] The batch's existing tests pass unchanged. No assertion changed; mocks moved to the seeded store (Q24).

For you: Nothing a player sees changes.

## Landed

- `useViewedMediaOverrides` works outside a game, so it uses the new `usePlaythroughSliceOptional`.
- `seededPlaythroughStore` gained `onState` and setter overrides.

**Not verified**

- No preview check. The change is a refactor with no rendered difference.

**For you**

- Nothing a player sees changes.
