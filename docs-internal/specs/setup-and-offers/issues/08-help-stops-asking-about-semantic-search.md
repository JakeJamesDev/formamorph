# 08: Help Stops Asking About Semantic Search

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The change removes a card, and Q10 and D17 settle what stays.

**What to build:** the Help window opens with no Semantic Search card (Q10, D17; spec, Help window).

- [x] No chat style shows the card, on a device with the model or without it. Its download view and its copy go too, with every translation. (Component and copy deleted; DOM read of Help on the main menu, Auto style, model on device.)
- [x] Semantic Search still turns on by itself when the model is on the device, unless the player turned it off. (Tests under "Semantic Search at the open of the help window".)
- [x] The Semantic Search switch, its progress and its Retry in Help's settings work as today. (Settings row tests in Formaquestion.semantic.test.tsx.)
- [x] A device that answered the card earlier keeps its answer. (Test "keeps the stored answer of a player who said no".)
- [x] No dev route, sample or test still names the card. (Card tests replaced; one stale click removed from captureSiteShots.)
- [x] Docs: Formaquestion and Formaquestion Settings. One changelog fragment. (Both pages; fragment setup-and-offers-08.)

## Landed

Reviewed by two reviewer agents (standards, spec).

**Not verified**

- No criterion is unticked. The preview did not check the other chat styles or a device with no model. The code and tests cover them.

**For you**

- Open Help on a device without the Semantic Model: no card shows.
