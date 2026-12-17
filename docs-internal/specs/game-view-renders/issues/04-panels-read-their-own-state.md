# 04: Panels Read Their Own State

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: pattern work following the Playthrough Store hooks; no listed risk.

**What to build:** each panel reads its own slices and Game View Store fields, and the game view passes only layout props (spec, The game view; Q1, Q9). The state-dependent slots (story card, memory bar, progress bar, like prompt, location offer, Action List tray, badge lines) read their own state. The mention card rows and colors come from a component that wraps Middle; the stat callouts are a Game View Store field.

- [ ] Left, Middle and Right take only placement, rail and drawer state and the tab request as props.
- [ ] No slot prop carries state from the game view's render; each slot component reads its own sources.
- [ ] The mention cards provider and the callouts provider take no value from the game view's render.
- [ ] Panel-only slices (the memory bar inputs, scene images, the Action List, the trait cascade and the rest in the slice map) leave the game view's reads.
- [ ] The seven bound methods ticket 03 left without a reader (the location offer's Go and Dismiss, the Action List undo and hide, the slash commands, the mention pick and correct) reach their slots and the mention cards provider through the Game Actions context, not as raw functions.

For you: Nothing a player sees changes; check the memory bar, story card and Action List tray during a turn.
