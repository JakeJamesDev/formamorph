# 06: Move the State-Only Tests

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical test move under a fixed contract (Q8), with the family's own tests as the example.

**What to build:** mounted cases that check only the state a start or a redraw leaves now run in the family's unmounted tests, with the same assertions (Q8; spec, Moved cases). A case that plays a turn, saves, loads or reads the screen stays mounted.

- [ ] Every suite that passes setup picks is read. The Landed section lists which cases moved and which stayed, with the reason in a few words.
- [ ] Each moved case keeps its assertions and its setup. No case is dropped or merged into a weaker one.
- [ ] At least one mounted case stays for each of: a start with an Opening Action, a start with an Opening Narration, and a cold load.
- [ ] The Landed section states the run time of the touched suites before and after.

For you: nothing to judge in play; behavior stays the same.
