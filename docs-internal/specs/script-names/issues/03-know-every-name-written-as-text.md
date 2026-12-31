# 03: Know Every Name Written as Text

Status: ready-for-agent
Blocked by: 02 — Know Every Name Used as a Map Key
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The forms table in the spec lists each call, member and comparison, and the shared table checks them.
Spec: `docs-internal/specs/script-names/spec.md` (The forms of a Script Name; When a kind is certain; Suggestions; Q4, Q6)

## What to build

Inside the quotes of a call, an assignment or a comparison, the editor suggests names of the kind that fits. `location.move("")` suggests locations, `entry.equip("")` Slots, `persona.body = ""` Bodies, and `location.name === ""` locations.

- The module names every text form of the spec's table, for one position and for the whole code. Body, Slot, Opening, Media Entry and Layer join the kinds here.
- A place that accepts an entity or a location gives both kinds, and the list holds both.
- The four places that accept an id say so in the answer, so that a caller can look for the id.
- The kind of compared text follows the rule for a certain kind. Text of an unknown kind still suggests stat names.
- The table gains a row for each form, for suggestions. The other readers mark these rows "not yet" with 05 or 07.

The old readers for `location.move`, media, Openings, Bodies and compared stats stay until their callers move (05, 07, 09).

## Acceptance criteria

- [ ] Each form in the spec's table suggests its own kind and no other, in both orders of a comparison and in a `switch` case.
- [ ] `items.Torch.give("")` suggests entities and locations.
- [ ] `persona.skills.some((skill) => skill.name === "")` suggests Skills. A `skill` of an unknown value suggests stats, as today.
- [ ] `const place = instance.location; place === ""` suggests locations.
- [ ] `args.x === ""` in a World Tool suggests stats, as today.
- [ ] Text with a `${}` is no name. Text in plain backticks is one.
- [ ] Opening and media suggestions work as before.
