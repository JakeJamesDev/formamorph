# 09: Letters, Find and Drops Match the Boxes

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. D10 fixes the letter order, and the spec lists where Find places a Chip.

**What to build:** Every Unique Chip shows its letter, in the order the author sees the fields. Find places a Chip exactly where the box takes one. The library editors keep a used Placeholder shared on a drop (Q4, Q7, D10, D11; stories 16, 17, 20 and 25).

- [ ] Every Unique Chip in the shared world has a letter. The order follows the field table and D10.
- [ ] Fields that have letters today keep their order among themselves.
- [ ] The letters keep their memo: an edit to one record reads that record again and no other.
- [ ] Find can place a Chip in Image Tags, in Placeholder values, and in the name and value of a regex entry.
- [ ] Find refuses regex keywords, a Blueprint Chip where it is refused today, and a Chip that would make a Placeholder contain itself, directly or through another one.
- [ ] Find keeps its set of searched fields and its labels.
- [ ] A drop in the character and dictionary library editors follows D11, with a row for Stranger Name and one for an Opening.
- [ ] Each helper that this ticket leaves with no caller is gone. The only field lists left outside the module are in the code that turns Chips into text in play (Q12).
- [ ] Docs: the find section of the World Editor page, if it says where a Chip can go. One changelog fragment.

For you: place the same Unique Placeholder in a location's Locked Text and in its Openings. The letters run in the order of the tabs.
