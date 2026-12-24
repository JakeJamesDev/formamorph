# 06: Copies and Imports Keep Their Chips and Pins

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The file format does not change, each fault was reproduced, and the shared world checks every field.

**What to build:** A duplicated or imported character, a duplicated item and an imported dictionary point at their own Placeholders in every Chip Field and every Pin (Q2, D1, D6, D12; stories 21 to 23).

This ticket owns two things that tickets 07 and 08 use: the rewriting half of the module, and one place that reads and rewrites every Pin of a record.

- [ ] A rewrite uses the field table that the readers use. It covers Overrides together with their snapshots.
- [ ] Duplicate from the entity menu: no Chip and no Pin in the copy points at the original's Placeholders. This includes own traits, own stats and bands, own stat groups, and trait and stat Link Overrides.
- [ ] Import of a character passes the same check.
- [ ] Duplicate of an item covers Unidentified Name and Unidentified Description.
- [ ] A dictionary's rewrite covers names, both keyword lists and values, regex entries included.
- [ ] The connection repair of a library copy ("Save Connections") covers the same fields and Pins.
- [ ] Import drops Blueprint Chips only from the places in D6. An owned trait keeps its own.
- [ ] A rewrite that changes nothing returns the same object.
- [ ] Each helper that this ticket leaves with no caller is gone.
- [ ] One changelog fragment.

Export is ticket 07. The Copies step and Blueprint travel are ticket 08.

For you: give a character its own Placeholder, use it in Stranger Name and in one of its own stats, then duplicate the character. Rename the copy's Placeholder. Only the copy's Chips change.
