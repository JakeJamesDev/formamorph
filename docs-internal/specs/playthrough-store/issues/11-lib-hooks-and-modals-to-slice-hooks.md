# 11: Move the Lib Hooks and Modals to Slice Hooks

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: mechanical migration batch with the gates checking the whole result. No listed risk.

**What to build:** batch 2 of the consumer migration (Q3). The shared lib hooks and the modals that read playthrough state move to slice hooks in place of `useGameplay()`. Players see no change.

- [ ] Every lib hook and modal in this batch reads playthrough state through slice hooks.
- [ ] No file in this batch calls `useGameplay()` for playthrough state.
- [ ] The batch's existing tests pass unchanged.

For you: Nothing a player sees changes.
