# 02: Know Every Name Used as a Map Key

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles the forms, the rule for certainty and the callers, and the shared table checks them.
Spec: `docs-internal/specs/script-names/spec.md` (The module; the first row of the forms table; When a kind is certain; Suggestions; The shared table; Speed; Q6)

## What to build

Typing in `items.`, `effects[""]`, `skills[""]`, `currencies[""]` and `options[""]` suggests the names of that kind. A variable that is set once to a map, such as `const traits = owner.traits`, suggests what the map suggests.

- The module gains World Option, Effect, item, Skill and Currency as map keys. Names on `owner.` and an item's own placeholders are map keys too.
- It gains an answer for the whole code beside the answer for one position. Both give the kind, the name, its place, the form and the route. 03 adds the text forms to both, and later tickets and `script-name-cards` read both.
- It follows the spec's rule for a certain kind: variables set once, the scope of a variable, proof before a guess, and the `args` of a World Tool.
- Suggestions for map keys come from it. The editor gets the lists of names it lacks for these kinds.
- This ticket builds the shared table of Q11. The rows stand in one file, typed by kind and form. **Each of the four readers has its own test file**, which holds its own list of rows that are "not yet" with the ticket that fills them. So 05, 06 and 07 never edit the same list.

Not here: names in calls, assignments and comparisons (03), warnings (05), renames (06, 07). `script-name-cards` adds the hover cards for the new kinds. A name of a new kind shows no broken card before that.

## Acceptance criteria

- [ ] After `items.` and inside the brackets of each map above, the list holds that map's names and no stat.
- [ ] `const traits = owner.traits; traits.` suggests the owner's traits. The same name in another function, or a variable set twice, does not.
- [ ] In `location.present.some((e) => self.value > 1 && e.)`, the list holds the entity's fields, not a stat's.
- [ ] The answer for the whole code and the answer for one position agree on every row of the table.
- [ ] A row for a new kind or form is required by the typecheck. The rows that expect no name, the certainty rows, and the backtick and escaped-quote rows from the spec are in the table.
- [ ] The Test Code box, the Scripts tabs and the World Tool editor get the same suggestions.
- [ ] The time for the largest bundled script is measured before and after, and both numbers are in the landing message.
