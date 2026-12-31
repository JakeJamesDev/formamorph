# 05: Mark Unknown Names in the Editor

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec gives each severity, and the messages follow the current ones.
Spec: `docs-internal/specs/script-names/spec.md` (Warnings; Q5, Q10, Q14; stories 18 to 22 and 42)

## What to build

The editor marks a name that the world does not have, in every form. `effects.Poisned.apply(persona)` and `location.move("Celar")` are errors. `location.name === "Celar"` is a warning. Each message offers the closest name, and one click fixes it.

- Warnings read the module. The severities are those of the spec's table.
- The editor gets lists of all Bodies and Slots of the world, under their code names.
- `owner.traits` is checked as `owner.stats` is, and gives a warning at most.
- In an item, Effect or Skill script, `self.placeholders` is checked and suggests names, from the placeholders of the entry that has the script. The module names it since 06, but these two readers have no answer for it. An entity that the code does not name, as in `e.traits.Brave`, gets no mark.
- A caller without a list for a kind gives no mark for it: a user Tool, and the editor of a library entity for the new kinds and locations.
- The old marks keep their severity and their text, except where the spec changes them.
- This reader fills its "not yet" rows for all forms.

Compared text of an Opening keeps its current rule for empty text.

## Acceptance criteria

- [ ] For each kind, a typo as a map key, in a call, in an assignment and in a comparison gets the severity from the spec's table, with the closest name.
- [ ] In an item's script, `self.placeholders.` suggests that item's placeholders, and a typo there gets the severity that a placeholder typo has today. `e.traits.Brvae` with an unnamed entity gets no mark.
- [ ] The quick fix replaces only the name and keeps the quote style.
- [ ] A correct name in each form gets no mark. So does an id in the four places that accept one, empty compared text, and `discover("Someone New")`.
- [ ] A name that is only a location or only an entity is correct in a call that accepts both.
- [ ] The message for an unknown character says that a library or discovered character can have the name.
- [ ] In a user Tool and in the editor of a library entity, no name of a new kind and no location gets a mark.
- [ ] No script of a bundled world gets a new mark, or the ticket fixes the script.
- [ ] This reader has no "not yet" row left.
