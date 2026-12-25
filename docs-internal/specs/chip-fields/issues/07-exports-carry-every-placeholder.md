# 07: Exports Carry Every Placeholder

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The file format does not change, and the spec says what travels.

**What to build:** An exported character or dictionary carries every shared Placeholder that its content uses, through a Chip or a Pin. It then works in another world (D12, story 24).

- [x] A character card carries a shared Placeholder that only its own traits, stats, stat groups or Overrides use. One row for each. (rows `a character card carries own trait.* / own stat.* / own stat group.* / stat link.* / copy.reworded` in `chipFields.test.ts`)
- [x] It carries a shared Placeholder that only a Pin holds: on an own trait, an own stat band, and a trait or stat Link Override. (`... pin target` and `pin text` rows, plus the snapshot Pin rows)
- [x] A dictionary export passes the same check for its fields. (`a dictionary file carries entry.*` rows)
- [x] Card replacement keeps the Placeholders that the fields it keeps use, through Chips and Pins. (`mergeCardIntoHeld and a kept field’s Pins` in `arrivalContent.test.ts`)
- [x] The library update review counts the same uses. (`carries across the placeholders a kept copy’s own traits and Pins use`)
- [x] Export followed by import into an empty world leaves no Chip and no Pin at a missing Placeholder. (the two `imports ... into an empty world` tests)
- [x] A Placeholder that nothing in the card uses does not travel. The fields that a card leaves out on purpose are the exception: today's extra Placeholder for them is harmless and is not tested. (`leaves behind a placeholder nothing in the record uses` and the snapshot rows)
- [x] Each helper that this ticket leaves with no caller is gone. (`chipTexts` is deleted; `entityTexts` still has callers)
- [x] The final report reminds the user that exported cards can carry more Placeholders, and that the file format did not change. (the closing report carries the reminder)
- [x] One changelog fragment. (`docs-internal/changelog.d/chip-fields-07.md`)

For you: use a world Placeholder only in a character's own stat, export the character, and import it into another world. The stat text shows a value.

## Landed

**Not verified**

- Nothing unticked. No live game run: the change has no screen.

**For you**

- Use a world Placeholder only in a character's own stat, export the character, and import it into another world. The stat text shows a value.
