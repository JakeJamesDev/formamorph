# 09: Letters, Find and Drops Match the Boxes

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. D10 fixes the letter order, and the spec lists where Find places a Chip.

**What to build:** Every Unique Chip shows its letter, in the order the author sees the fields. Find places a Chip exactly where the box takes one. The library editors keep a used Placeholder shared on a drop (Q4, Q7, D10, D11; stories 16, 17, 20 and 25).

- [x] Every Unique Chip in the shared world has a letter. The order follows the field table and D10. Checked: `placementLetters.test.ts` letters the shared world in Unique mode and checks the order. Own traits and stats follow the panel trees.
- [x] Fields that have letters today keep their order among themselves. Checked: Read by the spec review against the old walk. The order tests cover the collections.
- [x] The letters keep their memo: an edit to one record reads that record again and no other. Checked: Test with a read counter. It fails without the memo.
- [x] Find can place a Chip in Image Tags, in Placeholder values, and in the name and value of a regex entry. Checked: `worldSearch.test.ts`, "the Chip Fields Find can place a chip in".
- [x] Find refuses regex keywords, a Blueprint Chip where it is refused today, and a Chip that would make a Placeholder contain itself, directly or through another one. Checked: `worldSearch.test.ts`: keyword and Blueprint rows, and the self-containing cases (direct, indirect, one pass).
- [x] Find keeps its set of searched fields and its labels. Checked: The older field and label tests pass. Only `chipCapable` changed, as the spec review confirmed.
- [x] A drop in the character and dictionary library editors follows D11, with a row for Stranger Name and one for an Opening. Checked: `EntityEditorModal.store.test.tsx` (Stranger Name, Opening) and `DictionaryEditorModal.placeholders.test.tsx`.
- [x] Each helper that this ticket leaves with no caller is gone. The only field lists left outside the module are in the code that turns Chips into text in play (Q12), and those that tickets 06 to 08 still replace. Name the second kind in the Landed section. Checked: `connectionHints`, `itemTexts.ts` and `worldPlacementTexts` are gone. Searched by name.
- [x] Docs: the find section of the World Editor page, if it says where a Chip can go. One changelog fragment. Checked: One line in `docs/WorldEditor.md` and the changelog fragment.

For you: place the same Unique Placeholder in a location's Locked Text and in its Openings. The letters run in the order of the tabs.

## Landed

Field lists left outside the module, for tickets 06 to 08:

- `src/lib/placeholderBlueprints.ts`: the trait list, the location list and the overview's `description`.
- `src/lib/blueprintCopies.ts`: `TEXT_FIELDS`.

Also changed:

- `chipFields.ts` exports `LIST_PATHS`, the dotted paths that callers pass to `takesChips`.
- `chipWorld.ts` exports `worldChipRefs` and `ownedChipRefs`.
- Find refuses a self-containing Chip with its own line. Replace All counts it with the other refused matches.

Not verified:

- Nobody looked at the letters or the Find line in the running app.
- The de, es and ru lines had no native review.

For you:

- Place the same Unique Placeholder in a location's Locked Text and in its Openings. The letters run in the order of the tabs.
