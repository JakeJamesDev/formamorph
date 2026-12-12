# 05: Selection In The Request Inspector

Status: wontfix
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: a UI addition to the request inspector, which is the example. Component tests and a frame check it.

Closed 2026-12-11 (Q55). The work moved to `docs-internal/specs/story-planning/spec.md`, where the inspector lists the records a plan brought in.

## What to build

The request inspector shows why each record reached narration (Q18).

- For an Experimental-mode turn, it lists each selected record with its tier, its here mark, and the keys that found it.
- Turns in other modes show nothing new.
- Copy follows the Writing Guide; layout follows the Design System.

## Acceptance criteria

- [ ] A component test renders a turn with a selection and shows each record's tier, here mark and keys.
- [ ] A turn without a selection renders as today.
- [ ] The frame `.scratch/frames/inspector-selection.png`, dark theme, 1280 wide, shows the list.

For you: open the inspector on an Experimental turn and judge whether the list reads clearly.
