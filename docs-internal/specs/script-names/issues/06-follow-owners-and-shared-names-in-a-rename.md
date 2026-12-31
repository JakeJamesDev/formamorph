# 06: Follow Owners and Shared Names in a Rename

Status: ready-for-agent
Blocked by: 01, 02, 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Stat renames hold the owner rule and the check list that this ticket copies to the other kinds.
Spec: `docs-internal/specs/script-names/spec.md` (Renames; When a kind is certain; Q2, Q8, Q15; stories 3 to 6, 15, 16, 39 and 40)

## What to build

Renaming a trait updates `owner.traits.Brave`, and `traits.Brave` after `const traits = owner.traits`. When the editor cannot tell which entry a script means, the **Update Code References** dialog lists the reference for the author to check.

- Renames read map keys from the module, for every kind that has a rename today. Locations gain `locations.Cellar`.
- One owner rule serves stats, traits and placeholders. An unclear `owner.` reference goes on the check list in every script, Blueprint scripts included. Stats change here too.
- A name that two entries of a kind share puts each reference on the check list. Locations gave no offer before, and Effects, Skills, World Options, entities, dictionaries and traits changed them all.
- The check list has text that fits every kind.
- A placeholder rename also updates code that uses the names of items, Effects, Skills, Currencies, World Options and locations that hold its Placeholder Chip. It updates `items.Sword.placeholders.Edge` too. 08 adds Bodies and Slots.
- The `persona.` rules, and the rules of Openings and Layers, stay.

Names in calls, assignments and comparisons wait for 07. `location.move` keeps its current rename until then.

The Scripts Reference says what a rename updates and when it asks.

## Acceptance criteria

- [ ] A trait rename updates `owner.traits.Brave` where the owner is certain, and lists it where it is not. The same holds for `owner.placeholders.Hair`.
- [ ] An `owner.` reference in an item, Effect or Skill script, and an unclear one in a Blueprint script, is on the check list for stats, traits and placeholders.
- [ ] A rename updates a name that code reaches through a variable set once, and leaves the same name in another function alone.
- [ ] With two locations, Effects, Skills or World Options of one name, a rename of one lists every reference and changes none until the author picks it.
- [ ] A placeholder rename updates `items["Iron Sword"]` when "Iron" comes from its chip.
- [ ] A rename to a name that another entry has raises no dialog, as today.
- [ ] The check list reads correctly for a stat, a trait, a location and an Effect. A frame of the trait list is stored: `.scratch/frames/check-list-trait.png`, dark theme, desktop width.
- [ ] This reader has no "not yet" row for a map key left.
