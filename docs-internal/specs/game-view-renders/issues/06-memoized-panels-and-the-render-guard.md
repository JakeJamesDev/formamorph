# 06: Memoized Panels and the Render Guard

Status: ready-for-agent
Blocked by: 04, 05
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a test-led ticket with a written count design (seam 1); no listed risk.

**What to build:** Left, Middle and Right are wrapped in React.memo, each with its unwrapped function exported, and a permanent mounted guard counts each panel's renders inside the memo boundary (spec, Panels, seam 1; Q3, Q5, Q6).

- [ ] The guard shows zero renders per panel on a Playthrough Store write it does not read and exactly one on a write it reads.
- [ ] The guard shows zero renders per panel on a Game View Store field it does not read, and zero Left and Right renders per keystroke and per read-aloud frame.
- [ ] The guard runs desktop docked, desktop collapsed with the right drawer open, and mobile, counting each mounted panel instance.
- [ ] Each failure message names the panel, the layout and the write.

For you: Typing and narration streaming feel as smooth or smoother in a long game.
