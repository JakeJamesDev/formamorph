# 06: Copies and Imports Keep Their Chips and Pins

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The file format does not change, each fault was reproduced, and the shared world checks every field.

**What to build:** A duplicated or imported character, a duplicated item and an imported dictionary point at their own Placeholders in every Chip Field and every Pin (Q2, D1, D6, D12; stories 21 to 23).

This ticket owns two things that tickets 07 and 08 use: the rewriting half of the module, and one place that reads and rewrites every Pin of a record.

- [x] A rewrite uses the field table that the readers use. It covers Overrides together with their snapshots. *(Mutations: skipping snapshots, or dropping `strangerName` from the table, turns tests red.)*
- [x] Duplicate from the entity menu: no Chip and no Pin in the copy points at the original's Placeholders. This includes own traits, own stats and bands, own stat groups, and trait and stat Link Overrides. An Override counts even when the Link's original is gone. *(`duplicates a character onto its own Placeholders`, on the shared world through `duplicateEntityNode`.)*
- [x] Import of a character passes the same check. *(`imports a character onto the imported Placeholders`.)*
- [x] Duplicate of an item covers Unidentified Name and Unidentified Description. *(`duplicates an item onto its own Placeholders`.)*
- [x] A dictionary's rewrite covers names, both keyword lists and values, regex entries included. *(`imports a dictionary onto the imported Placeholders, regex entries included`.)*
- [x] The connection repair of a library copy ("Save Connections") covers the same fields and Pins. *(`repairs a library copy’s connections, its own Placeholders included`.)*
- [x] Import drops Blueprint Chips only from the places in D6. An owned trait keeps its own. *(`drops a Blueprint Chip from Stranger text on import…`, and a mutation that widens the drop.)*
- [x] A rewrite that changes nothing returns the same object. *(`returns the same object when nothing maps`.)*
- [x] Each helper that this ticket leaves with no caller is gone. *(`rg` finds no `mapEntityChips`, `remapEntityChips`, `mapOwnedTraitRefs`, `remapOwnedTraitRefs` or `mapItemChips` in `src`.)*
- [x] One changelog fragment. *(`docs-internal/changelog.d/chip-fields-06.md`.)*

Export is ticket 07. The Copies step and Blueprint travel are ticket 08.

For you: give a character its own Placeholder, use it in Stranger Name and in one of its own stats, then duplicate the character. Rename the copy's Placeholder. Only the copy's Chips change.

## Landed

Two `reviewer` agents reviewed the diff against `ee978aef7`. Their findings are fixed, except those noted here.

- The rewriters are `mapChipTexts`, `readPins` and `mapPins` in `src/lib/chipFields.ts`. `pinRepointer` in `src/lib/placeholders.ts` moves a Pin.
- A Pin on a Placeholder value now follows its value id on duplicate, not only its text.
- `bindCarriedBlueprints` now binds Stranger Name and Stranger Description too, as D6 allows. Ticket 08 owns the rest of travel, and its local list of owned records.
- World Option Pins are not in the Pin table. No rewrite of one record needs them.

**Not verified**

- Nothing was checked in the running app. The change does not render.

**For you**

- Give a character its own Placeholder, use it in Stranger Name and in one of its own stats, then duplicate the character. Rename the copy's Placeholder. Only the copy's Chips change.
