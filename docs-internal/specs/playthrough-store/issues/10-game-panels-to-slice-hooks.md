# 10: Move the Game Panels to Slice Hooks

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: mechanical migration batch with the gates checking the whole result. No listed risk.

**What to build:** batch 1 of the consumer migration (Q3). The game panel components and their hooks read and write the store through slice hooks in place of `useGameplay()`. A component re-renders only when its slice changes. Players see no change.

- [x] Every game panel component and game hook reads playthrough state through slice hooks. A search of `src/components/game/` finds no store slice taken from `useGameplay()`.
- [x] No file in this batch calls `useGameplay()` for playthrough state; UI state reads stay as they are. The remaining calls take derived values, calls and UI state (spec session ruling).
- [x] The batch's existing tests pass unchanged. No assertion changed; one mock gained `usePlaythroughStore` (spec session ruling: a harness change).

For you: Nothing a player sees changes.

## Landed

`usePlaythroughSlice(key)` is in `src/contexts/usePlaythroughSlice.ts`. Writes go through `usePlaythroughStore().setters.<slice>`. Ticket 11 imports both.

Test harness: the new shared helper `src/test/seededPlaythroughStore.ts` gives a test that mocks GameplayContext a seeded real store. The changed mock is in `src/components/modals/MemoryManagerModal.diaries.test.tsx`.

Files in the batch with no `useGameplay()` left: `AvatarEditDialog.tsx`, `EntityBodySource.tsx`, `EntityEffects.tsx`, `PersonaRow.tsx`. Only `AvatarEditDialog` re-renders on its slices alone. The other three still reach the context through `useModifierBreakdowns` or `useResolvedWorld`.

Review: two agents (standards, spec) against `Base:`. No behavior change found.

**Not verified**

- No check in a live preview. The mounted tests cover the panels.

**For you**

- Nothing a player sees changes.
