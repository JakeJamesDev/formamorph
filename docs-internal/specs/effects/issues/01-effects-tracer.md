# 01: Effects Tracer

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/effects/spec.md` (World shape, Save shape, Effect settle module, Turn Pipeline, UI)

Model rationale: new world and save shapes, a new pure settle module and its Turn Commit placement; later tickets build on these shapes.

## What to build

An author creates an Effect in a new Effects manager in the World Editor: name, description, default duration (Permanent or story time), stat rows and trait rows. An item's After Use section can apply an Effect, with an optional duration override. In play, using that item puts an Effect Copy on its owner, the player or an entity. The Inventory tab's Effects section lists the player's Effects with time left, soonest end first. At its end time the Effect ends and reverses exactly the value it moved. Min, max and regen derive from active copies. A second application refreshes the timer (Refresh is the only stack mode here). Existing timed After Use rows keep working unchanged; ticket 02 migrates them.

## Acceptance criteria

- [ ] The world holds an Effects list with the fields this ticket uses; the editor creates, edits and deletes Effects, with a dev-route entry.
- [ ] An item's After Use section offers an apply-Effect row with a duration override.
- [ ] A pure Effect settle module applies, refreshes and expires copies against the story clock time, tested directly: expiry at the exact end time, Permanent never ends, refresh sets a new end time.
- [ ] A value row reverses only what it moved when the stat changed in between; min, max and regen derive from active copies and are never written into stats.
- [ ] An Effect row naming a stat its holder lacks produces a diagnostic.
- [ ] The Effect settle runs in the Turn Commit after the turn's time passes; a `computeTurnCommit` test shows an Effect ending mid-rest.
- [ ] The save holds the Effect ledger; save and load restore copies with the same time left.
- [ ] Undo of a panel item use removes the Effect Copy it applied.
- [ ] The Inventory tab's Effects section lists Effect Copies (name, stat summary, time left) beside the old timed rows, soonest end first. Frames `.scratch/frames/inventory-effects-light.png` and `.scratch/frames/inventory-effects-dark.png` at 1280 wide.
- [ ] Log lines show an Effect starting and ending, with stat deltas.
- [ ] CONTEXT.md gains **Effect** and **Effect Copy**.
- [ ] Changelog fragment written.

For you: the Effects manager layout in the World Editor, before any new visual pattern is adopted.
