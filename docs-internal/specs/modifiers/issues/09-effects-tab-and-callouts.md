# 09: Effects Tab and Callouts

Status: ready-for-agent
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Player display)

Model rationale: wires two approved patterns into player and entity panels and the apply flow.

## What to build

A new Effects tab lists held named Effects with description, time left and copies. Plain Modifiers and Hidden Effects do not appear. Inventory no longer shows Effects. When an Effect or Modifier applies, the touched panel shows a short callout naming the cause and the change. Entity panels and the entity modal get the same tab and callouts.

## Acceptance criteria

- [ ] The Effects tab and the callout use ticket 11's approved components, wired to real data.
- [ ] The Effects tab lists named Effects only, with name, description, time left and copies; an Effect that touches no panel appears there.
- [ ] Each Effects tab row's collapsed changes list comes from a `changes` list in the view-model: stat amounts summed over copies and scaled by power, traits granted, Body set.
- [ ] Inventory shows no Effects, for the player and entities.
- [ ] Applying an item, Effect or script change shows a callout on the touched panel naming the cause; hidden sources follow the breakdown's naming.
- [ ] Every screen and modal touched has a dev-route entry.
- [ ] Frames `.scratch/frames/effects-tab-light.png`, `.scratch/frames/effects-tab-dark.png` and `.scratch/frames/stat-callout-light.png` at 1280 wide.
- [ ] Changelog fragment written.

For you: the callout's timing and noise level during a few turns of play with potions and an Effect-applying script.
