# 04: Play and the Test Bench Roll Every Chip

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The save format does not change, and repeated reads reproduce the fault.

**What to build:** Each Chip in play keeps one value for the whole playthrough, in every Chip Field and through every kind of Pin. The Test Bench shows the same Rolls that a new game makes (D7, D12; stories 15, 26 to 29).

- [ ] In the mounted session, every Chip in the shared world has a Roll. Repeated reads give one value.
- [ ] One row for each kind of Pin: a Chip that the Pin holds keeps one value. World Option Pins and stat Link band Pins fail today.
- [ ] An older save that lacks these Rolls gains them on load. Its existing Rolls do not change.
- [ ] Owned trait text still rolls once for each owner, through that owner's Copies.
- [ ] The Rolls for a library persona, characters and books at Enter World read the module, with one row for a field that is missed today.
- [ ] The Test Bench's opening Rolls cover every Chip and the same Pin rows.
- [ ] Regex keywords and Pin texts get Rolls. The world's player description and old stat updates do not (D2).
- [ ] The Roll pass reads no translated text.
- [ ] Each helper that this ticket leaves with no caller is gone.
- [ ] One changelog fragment, for the player.

For you: put a Placeholder with several values in a locked location's Locked Text. Open the location a few times in play. The text stays the same.
