# 03: Know Every Name Written as Text

Status: ready-for-human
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
- The module tells a guessed stat from a proven one. After 02, a guess and a proven stat without a name give the same value. A guess gives suggestions, but its compared text is of an unknown kind.
- The table gains a row for each form, for suggestions. The other readers mark these rows "not yet" with 05 or 07.

The old readers for `location.move`, media, Openings, Bodies and compared stats stay until their callers move (05, 07, 09).

## Acceptance criteria

- [x] Each form in the spec's table suggests its own kind and no other, in both orders of a comparison and in a `switch` case.
- [x] `items.Torch.give("")` suggests entities and locations.
- [x] `persona.skills.some((skill) => skill.name === "")` suggests Skills. A `skill` of an unknown value suggests stats, as today.
- [x] `const place = instance.location; place === ""` suggests locations.
- [x] `args.x === ""` in a World Tool suggests stats, as today.
- [x] A callback variable that is a stat only by a guess gives an unknown kind for its compared text. A stat from `stats` gives a certain kind.
- [x] Text with a `${}` is no name. Text in plain backticks is one.
- [x] `opening.name === ""` suggests the world's Opening names. `entities.Mira.image = ""` suggests nothing.

## Landed

Evidence for the boxes: `scriptNames.suggestions.test.ts` (254 tests) runs every text row of the shared table in both comparison orders and `switch`, plus the cases for each criterion.

- `src/lib/codeNameShapes.ts` is new. It reads which kind of name a text place holds.
- Kinds added: `body`, `equipSlot`, `opening`, `mediaEntry`, `layer`. `slot` stays the template slot.
- The review added `world.music`, a `location` alias, `"" in <owner>.layers`, owner-held stats and placeholders, and Tool `args` as unknown.
- A Tool's script box now redraws on a Body write. The Tools redraw row writes item folders in its place.
- Only a quoted `location.move` has a hover card and a place in Find All Uses, as before. Other text waits for 07.

**Not verified:**

- No run in a real editor. The suggestions are proven through `codeCompletions` and `resolveCodeName` only.
- No test gives an open script box a new Body or Slot list.
- `"" in owner.traits` and `"" in dictionaries.Fauna.entries` list every owner's names, not only that owner's.

**For you:**

- 05 and 07: the text rows are "not yet" for warnings, rename and Find All Uses. Rename already rewrites `move the player`.
- The new strings exist in English only, as for 02.

**Mutation check:**

- M7 same-behavior: the caller keeps each variable's value, so `readVariable` runs once for each binding.
- M8 known-debt: the guess condition predates this ticket. Only the guess mark is new.
- M9 same-behavior: the key is null whenever there is no slot.
- M10 known-debt: `playStats ?? []` predates this ticket. The line changed to add two names.
- M12 known-debt: the effect that passes new record lists to an open box predates this ticket.
- M13 known-debt: the same effect.
- M22 same-behavior: every caller treats undefined as null.
- M23 same-behavior: every caller treats undefined as null.
- M30 same-behavior: another node has no member key, so it reaches the same fallback.
- M33 same-behavior: the later `methodCall` check returns null for the same code.
- M36 same-behavior: only an incomplete comparison lacks a side.
- M38 same-behavior: the equality set rejects every other operator.
- M39 same-behavior: every caller treats undefined as null.
- M40 tested-elsewhere: `scriptNames.suggestions.test.ts`.
- M41 tested-elsewhere: `scriptNames.suggestions.test.ts`. Put in by hand, it fails 100 tests.
- M42 tested-elsewhere: `scriptNames.suggestions.test.ts`.
- M43 tested-elsewhere: `scriptNames.suggestions.test.ts`.
