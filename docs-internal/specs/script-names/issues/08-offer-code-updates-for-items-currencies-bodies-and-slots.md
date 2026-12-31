# 08: Offer Code Updates for Items, Currencies, Bodies and Slots

Status: ready-for-agent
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

- [ ] From each of the four name fields, a rename raises the dialog, and accepting it changes the scripts in every form.
- [ ] Declining it changes the name and no script.
- [ ] Find and Replace on the name of an item, an Effect and a Skill raises the dialog for each changed name.
- [ ] Two items named "Torch": a rename of one lists the references and changes none until the author picks it.
- [ ] The dialog's title and rows read correctly for each of the four kinds.
- [ ] A placeholder rename updates `entry.equip("Iron Hook")` when "Iron" comes from its chip.
