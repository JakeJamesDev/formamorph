# 10: Move the Game Panels to Slice Hooks

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: mechanical migration batch with the gates checking the whole result. No listed risk.

**What to build:** batch 1 of the consumer migration (Q3). The game panel components and their hooks read and write the store through slice hooks in place of `useGameplay()`. A component re-renders only when its slice changes. Players see no change.

- [ ] Every game panel component and game hook reads playthrough state through slice hooks.
- [ ] No file in this batch calls `useGameplay()` for playthrough state; UI state reads stay as they are.
- [ ] The batch's existing tests pass unchanged.

For you: Nothing a player sees changes.
