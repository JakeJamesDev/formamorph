# 06: Entity Effects And Hidden

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (UI, Q7, Q13)

Model rationale: display work over the ledger ticket 01 built, plus one flag checked at every surface.

## What to build

An entity's panel lists its visible Effects the same way the Inventory tab lists the player's. An Effect can be marked Hidden: it still works, but no panel, log line or tooltip names it. An Effect on an entity that left the scene keeps running.

## Acceptance criteria

- [ ] The editor has a Hidden switch per Effect.
- [ ] An entity's panel shows its visible Effects with time left. Frames `.scratch/frames/entity-effects-light.png` and `.scratch/frames/entity-effects-dark.png` at 1280 wide, and `.scratch/frames/entity-effects-mobile.png` at 375.
- [ ] A Hidden Effect appears in no panel, log line or tooltip; a test covers each surface.
- [ ] An Effect on an entity out of scene ends on time.
- [ ] Changelog fragment written.
