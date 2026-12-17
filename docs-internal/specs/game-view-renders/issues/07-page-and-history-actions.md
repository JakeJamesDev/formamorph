# 07: Page and History Actions

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the page and history family's bodies move from the game view into their module over both stores, an effects-only port and the play context (spec, Game Actions; Q12 to Q15).

- [ ] Each action in the family reads the stores when it runs; a write between binding and calling is seen.
- [ ] Each action has an unmounted test with real stores, a recording port and a test play context (seam 2).
- [ ] The render guard stays green.

For you: Nothing a player sees changes; page back and forth through history.
