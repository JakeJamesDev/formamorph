# 08: Clock and Panel Actions

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the clock and panel family's bodies move into their module: the clock set and Wait, trait toggles, world options, persona change, the location offer's Go and Dismiss, and the Action List tray's undo and hide (spec, Game Actions; Q14, Q23).

- [ ] Each action in the family reads the stores when it runs; a write between binding and calling is seen.
- [ ] Each action has an unmounted test with real stores, a recording port and a test play context (seam 2).
- [ ] The render guard stays green.

For you: Nothing a player sees changes; toggle a trait, set the clock and undo a tray entry.
