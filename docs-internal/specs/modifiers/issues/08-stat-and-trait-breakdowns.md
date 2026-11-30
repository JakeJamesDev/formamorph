# 08: Stat and Trait Breakdowns

Status: ready-for-agent
Blocked by: 05, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Player display)

Model rationale: a new view-model plus a new visual pattern that needs a mock and the user's approval before building.

## What to build

A player hovers or taps a stat and sees every source acting on it, with amount and time left. Expanding a trait shows what granted it. The body view names what set the Body. A Hidden Effect's line reads "Unknown source"; hidden and unidentified items use the log's names. Entity panels and the entity modal get the same. One breakdown view-model per holder feeds all of these.

## Acceptance criteria

- [ ] A mock of the stat breakdown is approved by the user before the build (Design System: new pattern).
- [ ] A breakdown view-model returns, per stat, the Modifiers in force with source name, amount and time left; per trait, its granting sources; for Body, the winning source chain. Tested directly.
- [ ] Hidden Effects read "Unknown source"; hidden and unidentified items use the log's names. Tested in the view-model.
- [ ] Stats show the breakdown on hover and tap; traits show sources when expanded; the body view names the source. GamePanels harness tests for the player and an entity.
- [ ] The stat and trait rows keep their positions while a breakdown opens.
- [ ] Frames `.scratch/frames/stat-breakdown-light.png` and `.scratch/frames/stat-breakdown-dark.png` at 1280 wide, and `.scratch/frames/stat-breakdown-mobile.png` at 375 wide.
- [ ] Changelog fragment written.

For you: the breakdown's feel on hover and tap in play, on the player and a companion.
