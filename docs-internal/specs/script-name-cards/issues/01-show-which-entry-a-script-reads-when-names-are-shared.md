# 01: Show Which Entry a Script Reads When Names Are Shared

Status: ready-for-agent
Blocked by: script-names/02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles which entry each form reads, and a test compares the lookup with the sandbox.
Spec: `docs-internal/specs/script-name-cards/spec.md` (Where a name comes from; Which card a name gets; The entry play reads; Q3, Q5, Q7, Q16, Q19; stories 25, 26, 27 and 35)

## What to build

Two traits are named Brave. The card of `traits.Brave` describes the one that the script reads, and a row says **Same Name: 2 traits**. Find All Uses on that trait lists the line, and Find All Uses on the other one does not.

This ticket covers map keys of the six kinds that have cards today: stats, traits, placeholders, entities, dictionaries and locations. 02 to 04 add the new kinds. 05 adds text.

- One lookup goes from a map key to the entry that play reads. The form decides: `locations.Cellar` reads the later Cellar, and today its card shows the first one. An enabled dictionary entry wins over a disabled one.
- **`script-names` 07 needs this lookup.** Look on main first. If 07 built it there, use that one and build no second.
- Placeholders inside an owner or another placeholder follow the same rule. The shared path walk takes the first of two children today, and the sandbox takes the later. Correct the walk itself, because warnings and renames use it too.
- When only play can decide, the card shows only the signature and the **Same Name** row. It has no details and no links. Find All Uses lists the line for each entry. The two cases are in the spec, under "Which card a name gets".
- The row counts inside one list. Two owners' stats with one name are no clash. A Blueprint and its links count as one entry. A disabled dictionary entry counts.
- A location that the world does not have gets no card. An id gets one only where play accepts an id.

The names come from the `script-names` module. The card model gains no reader of its own.

The Design System page of the code card gains the **Same Name** row and the clash card, in its text and in its showcase.

## Acceptance criteria

- [ ] For each of the six kinds, a test runs two entries of one name in the sandbox, and the card describes the entry that the script reads. The cases include an owner's placeholders, a placeholder inside another one, and a dictionary with a disabled entry.
- [ ] Each of those cards has the **Same Name** row with the right count. A name that no other entry has shows no row.
- [ ] A stat of Mara and a stat of Tom with one name show no row on `entities.Mara.stats`.
- [ ] With two stats named Health, where the later one has an Enabled requirement, `stats.Health` shows only the clash. Find All Uses on either one lists the line. The same holds for two entities named Mara where the earlier one can be the persona.
- [ ] With two locations named Cellar, Find All Uses lists `locations.Cellar` for the later one only.
- [ ] `locations.Celar` has no card, and neither has `locations["<an id>"]`.
- [ ] A screen reader hears the **Same Name** row with the other rows.
- [ ] The row is in all four language catalogs.
- [ ] Frames of the row and of the clash card from the showcase: `.scratch/frames/same-name-dark.png` and `.scratch/frames/same-name-light.png`, desktop width.
