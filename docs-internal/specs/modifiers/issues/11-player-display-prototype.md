# 11: Player Display Prototype

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Player display)

Model rationale: design-heavy, iterative work with the user across four new visual patterns; it needs no back end.

## What to build

The in-game display changes, built as presentational components that read fixture data only: the stat breakdown (hover and tap), the trait expansion's source list, the body view's source line, the Effects tab and the on-apply callout, for the player and an entity. A dev-route showcase shows each one in its states. The user reviews them and approves the designs before tickets 08 and 09 wire them to real data. No settle or view-model code is written here.

## Acceptance criteria

- [ ] Each component takes plain props shaped like the spec's breakdown view-model (source name, amount, time left, copies, hidden marking) and reads no game state.
- [ ] The showcase covers: a stat with several sources, an "Unknown source" line, a hidden item's log name, a trait with a granting item and an Effect, a Body set by an Effect, an Effects tab with a stacked and a Permanent Effect and an empty state, a callout for an item use and for a script change.
- [ ] Opening a breakdown or expanding a trait moves no other row (positions measured across every state).
- [ ] Mobile tap works at 375 wide.
- [ ] Each screen state has a dev-route entry.
- [ ] Frames for each component in light and dark at 1280 wide and at 375 wide, in `.scratch/frames/`.
- [ ] The user approved each pattern; the approvals and any design rulings are folded into the spec through the spec session.
- [ ] The design system showcase lists the approved patterns.
- [ ] Changelog fragment written (developer bucket).

For you: approve the stat breakdown, trait sources, body source line, Effects tab and callout in the showcase.
