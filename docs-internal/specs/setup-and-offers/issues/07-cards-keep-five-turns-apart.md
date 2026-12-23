# 07: Cards Keep Five Turns Apart

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Q8 and D22 to D25 settle every rule, and the card rules and their tests are the example.

**What to build:** the offer cards and the like prompt share one place, with at least 5 player turns between them (Q8, D22 to D25; spec, Card gap).

- [ ] Character Mentions is still due at turn 3. A Formamorph AI card that is due at turn 5 now shows at turn 8.
- [ ] The gap runs from the turn the last card showed, also when the player answered it later. It counts player turns across all games on the device. The opening, a regenerate and a loaded save do not count.
- [ ] The like prompt keeps its own trigger at 15 turns, takes the same place, and waits for the gap. A card waits for the gap after a like prompt.
- [ ] When two are due on one turn, a Formamorph AI card goes first, then Character Mentions, then the like prompt. The others wait for the next gap.
- [ ] A card on screen keeps its place until it closes. Only one shows at a time.
- [ ] A like prompt that waits is not recorded as asked.
- [ ] A device with no record of a last card waits for no gap.
- [ ] The first-time browser test plays the extra turns to reach the card. It does not seed the count.
- [ ] One changelog fragment.
