# 05: Mark Unknown Names in the Editor

Status: ready-for-human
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

- [x] For each kind, a typo as a map key, in a call, in an assignment and in a comparison gets the severity from the spec's table, with the closest name. Verified: `scriptNames.warnings.test.ts` > "marks a misspelled name and fixes it", one row for each kind and form.
- [x] In an item's script, `self.placeholders.` suggests that item's placeholders, and a typo there gets a warning. `e.traits.Brvae` with an unnamed entity gets no mark. Verified: `scriptNames.warnings.test.ts` > "placeholders through self"; live editor in `ScriptBox.lint.test.tsx`.
- [x] The quick fix replaces only the name and keeps the quote style. Verified: `scriptNames.warnings.test.ts` > "fixes it" rows and "keeps the quote and the escape in a fix".
- [x] A correct name in each form gets no mark. So does an id in the four places that accept one, empty compared text, and `discover("Someone New")`. Verified: `scriptNames.warnings.test.ts` > "leaves a correct name unmarked" and "text that names nothing".
- [x] A name that is only a location or only an entity is correct in a call that accepts both. Verified: `scriptNames.warnings.test.ts` > "leaves a correct name unmarked", the rows of calls that take both.
- [x] The message for an unknown character says that a library or discovered character can have the name. Verified: `statCodeAnalysis.entities.test.ts`. The text says "entity".
- [x] In a user Tool and in the editor of a library entity, no name of a new kind and no location gets a mark. Verified: `scriptNames.warnings.test.ts` > "a box with no world" and "marks nothing only the world can name"; `ScriptBox.lint.test.tsx` for the library box.
- [x] No script of a bundled world gets a new mark, or the ticket fixes the script. Verified: a probe over the 8 bundled worlds gave the same marks before and after. `drone.json` had 9 before.
- [x] This reader has no "not yet" row left. Verified: `scriptNames.warnings.test.ts` has no skipped row.

## Landed

**Not verified**

- The editors of a World Tool and a user Tool were not driven. Their new props have no test of their own.
- The marks were not looked at in the running app.

**For you**

- World Editor, a script box: write `location.move("Celar")` and use the fix on the underline.

**Mutation check**

- M1 same-behavior: no list holds layers or media entries, so no mark reads that sentence. New tests reach the other two lines.
- M2 test: scriptNames.warnings.test.ts > leaves self.placeholders unmarked in an item box that was given no item
- M3 test: scriptNames.warnings.test.ts > keeps the quote and the escape in a fix
- M4 test: scriptNames.warnings.test.ts > reads persona stats from the entities that can be the persona
- M5 test: scriptNames.warnings.test.ts > checks no owner trait where the box does not check owner stats
- M6 test: scriptNames.warnings.test.ts > names one owner, and no owner of several
- M7 same-behavior: `names` is null whenever `owners` is, so both forms return for the same inputs.
- M9 test: scriptNames.warnings.test.ts > gives a run the route to add a placeholder by, on the routes it can add on
- M10 same-behavior: the world and persona routes have no owner name, so neither form adds a segment.
- M11 test: scriptNames.warnings.test.ts > gives a run the route to add a placeholder by, on the routes it can add on
- M12 same-behavior: no text place for an entity takes an id. The fold-in removed the line's ids.
- M13 same-behavior: a layer then gives undefined, which every caller reads as null.
- M14 test: scriptNames.warnings.test.ts > the sentence of each kind
- M16 test: scriptNames.warnings.test.ts > the sentence of each kind
- M17 test: scriptNames.warnings.test.ts > the sentence of each kind
- M18 test: scriptNames.warnings.test.ts > the sentence of each kind
- M19 test: scriptNames.warnings.test.ts > the sentence of each kind
- M20 test: scriptNames.warnings.test.ts > the sentence of each kind
- M21 test: useScriptWorldNames.test.ts > reads an open world’s places and records as known
- M22 same-behavior: no other home has a `skill` field, so they still give undefined.
- M23 test: ScriptBox.lint.test.tsx > marks only the item’s placeholder where no world is open
- M24 same-behavior: the key of a member expression never starts at its object.
- M25 test: ScriptBox.lint.test.tsx > marks only the item’s placeholder where no world is open
