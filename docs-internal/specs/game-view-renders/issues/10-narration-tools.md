# 10: Narration Tools

Status: ready-for-agent
Blocked by: 06, 11
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the narration tools family's bodies move into their module: memory, diary and read-aloud regenerate, the slash commands and their preview, the narration rescan, and the mention correction; the mention cards' pick and correct callbacks read the stores when they run (spec, Game Actions; Q17, Q23).

- [ ] Each action reads the stores when it runs; a write between binding and calling is seen.
- [ ] The mention pick and correct callbacks act on the latest reading even when two corrections land before a render.
- [ ] Each action has an unmounted test with real stores, a recording port and a test play context (seam 2).
- [ ] The render guard stays green.

For you: Nothing a player sees changes; correct a mention card and run a slash command.
