# 08: Offer Code Updates for Items, Currencies, Bodies and Slots

Status: ready-for-human
Blocked by: 07 — Follow Names in Text in Renames and Find All Uses
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The other name fields already raise the dialog, and this ticket copies them to four more kinds.
Spec: `docs-internal/specs/script-names/spec.md` (Renames; Q3; stories 7 to 10 and 17)

## What to build

Renaming an item, a Currency, a Body or a Slot raises the **Update Code References** dialog. **Find and Replace** raises it too when it changes the name of an item, an Effect or a Skill.

- The four name fields raise the dialog with the timing of the other name fields.
- Every form counts: `items.Lantern`, `currencies.Coin`, `persona.body = "Wolf"`, `body.name === "Wolf"`, `entry.equip("Left Hand")` and `entry.item === "Lantern"`.
- A shared name goes on the check list.
- A placeholder rename also updates code that uses the name of a Body or Slot that holds its Placeholder Chip.

The Items guide, which also covers Currencies, says that a rename offers to update scripts. The Scripts Reference gains the four kinds.

## Acceptance criteria

- [x] From each of the four name fields, a rename raises the dialog, and accepting it changes the scripts in every form.
- [x] Declining it changes the name and no script.
- [x] Find and Replace on the name of an item, an Effect and a Skill raises the dialog for each changed name.
- [x] Two items named "Torch": a rename of one lists the references and changes none until the author picks it.
- [x] The dialog's title and rows read correctly for each of the four kinds.
- [x] A placeholder rename updates `entry.equip("Iron Hook")` when "Iron" comes from its chip.

## Landed

**Evidence, by criterion**

1. `CodeRenameOffer.nameFields.test.tsx` covers the four name fields. `scriptNames.rename.test.ts` covers each form.
2. `CodeRenameOffer.nameFields.test.tsx`: "changes the name and no script on Leave Code".
3. `CodeRenameOffer.nameFields.test.tsx`: one Find and Replace test each for an item, an Effect and a Skill.
4. `statCodeRename.text.test.ts`: "lists every reference and changes none where another item has the name".
5. `CodeRenameOffer.nameFields.test.tsx` reads the English text for each kind.
6. `statCodeRename.text.test.ts` and `CodeRenameOffer.test.tsx`: "holds its chip", for Bodies and slots.

**Not verified**

- Nobody saw the dialog in the running app.
- A native speaker did not check the de, es and ru strings.

**For you**

- **Replace All** also replaces matching text inside scripts. The dialog then has nothing to ask about.
- Find and Replace does not search Currency, Body or slot names. The spec adds only items, Effects and Skills.

**Mutation check**

- 16 lines checked, 16 caught, 0 findings.
