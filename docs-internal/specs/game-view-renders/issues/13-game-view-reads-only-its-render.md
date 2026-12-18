# 13: Game View Reads Only Its Render

Status: ready-for-agent
Blocked by: 07, 08, 09, 10, 12, 16
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: removing reads that the family tickets made dead; the guard checks the result.

**What to build:** the game view drops the whole-state subscription and the composite hook reads it no longer needs, and reads per slice only what its own render shows (spec, The game view; Q4, Q9, Q22).

- [ ] The game view has no whole-state subscription; its remaining slice reads are listed in the Landed section.
- [ ] Each composite hook read moved to the render, panel, call time or effect that needs it.
- [ ] The render guard asserts the game view renders zero times on a write to a slice its render does not read.
- [ ] Every ADR-0023 edit the spec's Records section lists is in place.
- [ ] The settle after a loaded save reads its inputs from the stores when it runs, not from a render ref (ticket 05 left it).
- [ ] The Tools and Help snapshots read the stores at call time; the game view's scene-on-screen adapter that a persona-readers test checks is gone or moved (ticket 05 left it).
- [ ] The Game View Store's state types import nothing from components; the command choices and read-aloud types live in lib or `@/types` (ticket 04 left them).
- [ ] No `react-hooks/exhaustive-deps` warning in the game view names a run-control holder field (ticket 03 left about 12).
- [ ] The narration tools module takes the AI request from the turn transport module, not through a port member that the game view wires (ticket 10 left it).

For you: Nothing a player sees changes.
