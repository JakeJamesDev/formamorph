# 09: Memory Tab Controls

Status: ready-for-agent
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: judgment: a new visual pattern for fixed-place row controls, and player-facing copy (the "Let the Story Decide" wording goes).

## What to build

Turn memories in the Memory tab and Manage Memories show the player's choices only, with controls that never move (spec: The build — Pins, Memory tab; Q15, Q18).

- Every turn memory shows Pin and Forget in fixed places; Clear Pin has its own fixed slot. Using one never moves the others.
- The **Let Go** filter holds forgotten memories. A pin that left for room shows as held.
- Player-written memories keep their current controls.
- The layout follows the Design System; a new visual pattern needs the user's approval first.

## Acceptance criteria

- [ ] Pin, Forget and Clear Pin positions measured in every state, and they do not move
- [ ] Let Go filter and held state shown per the ledger
- [ ] Frames at a realistic width in both themes: `.scratch/frames/memory-tab-dark.png`, `.scratch/frames/memory-tab-light.png`, `.scratch/frames/manage-memories.png`
- [ ] Copy checked against the Writing Guide; changelog fragment written

For you: approve the row layout before it lands.
