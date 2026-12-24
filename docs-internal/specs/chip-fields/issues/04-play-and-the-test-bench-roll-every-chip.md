# 04: Play and the Test Bench Roll Every Chip

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The save format does not change, and repeated reads reproduce the fault.

**What to build:** Each Chip in play keeps one value for the whole playthrough, in every Chip Field and through every kind of Pin. The Test Bench shows the same Rolls that a new game makes (D7, D12; stories 15, 26 to 29).

- [x] In the mounted session, every Chip in the shared world has a Roll. Repeated reads give one value. *Checked: `PlaceholderSessionContext.test.tsx` "holds one value for the Chip of every field" (20 reads each). Chips inside values roll when their value is drawn.*
- [x] One row for each kind of Pin: a Chip that the Pin holds keeps one value. World Option Pins and stat Link band Pins fail today. *Checked: `PlaceholderSessionContext.test.tsx` "holds one value for the Chip in the $field", one row per Pin kind; off and choice values in `placeholderPins.test.ts`.*
- [x] An older save that lacks these Rolls gains them on load. Its existing Rolls do not change. *Checked: `PlaceholderSessionContext.test.tsx` "gives a save that lacks them the missing Rolls and keeps the ones it has".*
- [x] Owned trait text still rolls once for each owner, through that owner's Copies. *Checked: `ownedTraitsInPlay.test.ts` copy-lookup cases, unchanged.*
- [x] The Rolls for a library persona, characters and books at Enter World read the module, with one row for a field that is missed today. *Checked: `PlaceholderSessionContext.test.tsx` "rolls a library character’s own stat at Enter World"; books read through `chipFields`.*
- [x] The Test Bench's opening Rolls cover every Chip and the same Pin rows. *Checked: `opening.test.ts` "rolls $field, and again on a reroll".*
- [x] Regex keywords and Pin texts get Rolls. The world's player description and old stat updates do not (D2). *Checked: both passes read `worldChipRecords` and every Pin text; neither list has the two D2 fields (read in code).*
- [x] The Roll pass reads no translated text. *Checked: reviewer read the inputs; `chipFields.test.ts` "reads no Catalog text while it walks" covers the walk.*
- [x] Each helper that this ticket leaves with no caller is gone. *Checked: `OwnerPriming.texts`, `openingPinTexts` and two exports removed; grep found callers for the rest.*
- [x] One changelog fragment, for the player. *Checked: `docs-internal/changelog.d/chip-fields-04.md`.*

For you: put a Placeholder with several values in a locked location's Locked Text. Open the location a few times in play. The text stays the same.

## Landed

`src/lib/playRolls.ts` is the one roll pass for play and the Test Bench. The shared test world's trait link now points at a Blueprint trait, because load drops any other link. One test left with its field: "walks every owner's own trait and group text".

**Not verified**
- Nothing. No criterion is unticked. The running app was not opened; the mounted session tests cover play.

**For you**
- Put a Placeholder with several values in a locked location's Locked Text. Open the location a few times in play. The text stays the same.
