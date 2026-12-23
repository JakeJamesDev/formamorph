# 08: Help Stops Asking About Semantic Search

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The change removes a card, and Q10 and D17 settle what stays.

**What to build:** the Help window opens with no Semantic Search card (Q10, D17; spec, Help window).

- [ ] No chat style shows the card, on a device with the model or without it. Its download view and its copy go too, with every translation.
- [ ] Semantic Search still turns on by itself when the model is on the device, unless the player turned it off.
- [ ] The Semantic Search switch, its progress and its Retry in Help's settings work as today.
- [ ] A device that answered the card earlier keeps its answer.
- [ ] No dev route, sample or test still names the card.
- [ ] Docs: Formaquestion and Formaquestion Settings. One changelog fragment.
