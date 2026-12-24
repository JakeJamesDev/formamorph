# 07: Exports Carry Every Placeholder

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The file format does not change, and the spec says what travels.

**What to build:** An exported character or dictionary carries every shared Placeholder that its content uses, through a Chip or a Pin. It then works in another world (D12, story 24).

- [ ] A character card carries a shared Placeholder that only its own traits, stats, stat groups or Overrides use. One row for each.
- [ ] It carries a shared Placeholder that only a Pin holds: on an own trait, an own stat band, and a trait or stat Link Override.
- [ ] A dictionary export passes the same check for its fields.
- [ ] Card replacement keeps the Placeholders that the fields it keeps use, through Chips and Pins.
- [ ] The library update review counts the same uses.
- [ ] Export followed by import into an empty world leaves no Chip and no Pin at a missing Placeholder.
- [ ] A Placeholder that nothing in the card uses does not travel. The fields that a card leaves out on purpose are the exception: today's extra Placeholder for them is harmless and is not tested.
- [ ] Each helper that this ticket leaves with no caller is gone.
- [ ] The final report reminds the user that exported cards can carry more Placeholders, and that the file format did not change.
- [ ] One changelog fragment.

For you: use a world Placeholder only in a character's own stat, export the character, and import it into another world. The stat text shows a value.
