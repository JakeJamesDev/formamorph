# 07: Narrator Sees Effects

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/effects/spec.md` (Narrator context, Q14)

Model rationale: a prompt change; it needs probe numbers with in-batch controls on the cloud model.

## What to build

Each Effect has a tell-narrator switch. The narrator gets, for the player and each entity in scene, the active Effects with the switch on: name plus description. Hidden does not change this, so the AI can hint at a curse the player cannot see.

## Acceptance criteria

- [ ] The editor has a tell-narrator switch per Effect, on by default.
- [ ] The narration request carries switched-on Effects for the player and in-scene entities only; a test shows an out-of-scene entity's Effects left out and a Hidden, told Effect included.
- [ ] Probe numbers (cloud default endpoint, in-batch control) show the narrator mentions a told Effect more often than the control, with no rise in mentions of untold Effects.
- [ ] Changelog fragment written.

For you: read a few turns with a poisoned companion and judge whether the mentions feel natural.
