# 02: Know Every Name Used as a Map Key

Status: ready-for-human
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

- [x] After `items.` and inside the brackets of each map above, the list holds that map's names and no stat. Evidence: the suggestions test, one case for each table row, and the World Tool editor test.
- [x] `const traits = owner.traits; traits.` suggests the owner's traits. The same name in another function, or a variable set twice, does not. Evidence: the suggestions test and the certainty cases in the resolver test.
- [x] In `location.present.some((e) => self.value > 1 && e.)`, the list holds the entity's fields, not a stat's. Evidence: the row "a callback that also reads self" and the callback case in the suggestions test.
- [x] The answer for the whole code and the answer for one position agree on every row of the table. Evidence: the suggestions test compares both answers on every row.
- [x] A row for a new kind or form is required by the typecheck. The rows that expect no name, the certainty rows, and the backtick and escaped-quote rows from the spec are in the table. Evidence: `src/test/scriptNameTable.ts` types the rows by kind and form, and the typecheck gate passed.
- [x] The Test Code box, the Scripts tabs and the World Tool editor get the same suggestions. Evidence: the three boxes pass the same lists. A test covers the World Tool editor. No test covers the Test Code box or a user tool.
- [x] The time for the largest bundled script is measured before and after, and both numbers are in the landing message. Evidence: the commit message: check 0.55 ms to 0.60 ms, suggest 0.31 ms to 0.32 ms, on 2404 characters.

## Landed

### Not verified

- The running app. No check opened a code box in the preview.

### For you

- `e.traits.Brave`, where `e` is one element of a list, gives no Script Name. The owner types have no route for an unknown entity. Ticket 03 or 06 needs that route.
- A stat guess and a proven unnamed stat give the same value inside the module. Ticket 03 must tell them apart for compared text.
- In an item, Effect or Skill script, `self.placeholders.Edge` gives no Script Name. The box does not know the name of `self`.
- `let m; m = owner.traits;` leaves `m` unknown.
- The table has no script home for an entity-owned trait or a link override. Ticket 01 owns the full script list, so 06 must add those homes.
- The new suggested members also have hover cards, such as `items.Torch.name`. The new names themselves have none.
- The World Tool editor's Variable menu now lists items, Currencies, Effects and Skills, as the Scripts tabs do.
- One assertion in `codeCards.elements.test.ts` changed. A parameter name now reads by the array of its own callback.

### Mutation check

M1 test: the new cases in the resolver, suggestions and completions tests.
M2 test: the new cases in the resolver, suggestions and completions tests.
M3 test: the new cases in the resolver, suggestions and completions tests.
M4 test: the new cases in the resolver, suggestions and completions tests.
M5 test: the new cases in the resolver, suggestions and completions tests.
M6 test: the new cases in the resolver, suggestions and completions tests.
M7 test: the new cases in the resolver, suggestions and completions tests.
M8 test: the new cases in the resolver, suggestions and completions tests.
M9 test: the new cases in the resolver, suggestions and completions tests.
M10 test: the new cases in the resolver, suggestions and completions tests.
M11 test: the new cases in the resolver, suggestions and completions tests.
M12 test: the new cases in the resolver, suggestions and completions tests.
M13 test: the new cases in the resolver, suggestions and completions tests.
M14 test: the new cases in the resolver, suggestions and completions tests.
M15 test: the new cases in the resolver, suggestions and completions tests.
M16 test: the new cases in the resolver, suggestions and completions tests.
M17 same-behavior: the memo only saves time. Without it, each read computes the same value again.
M18 test: the new cases in the resolver, suggestions and completions tests.
M19 test: the new cases in the resolver, suggestions and completions tests.
M20 same-behavior: the branch still needs `def` to be the first parameter of the callback, and only a `ParamList` child can be that.
M21 test: the new cases in the resolver, suggestions and completions tests.
M22 test: the new cases in the resolver, suggestions and completions tests.
M23 same-behavior: the memo reads each definition once, so no code asks `reading` about that definition again.
M24 same-behavior: the memo reads each definition once, so no code asks `reading` about that definition again.
M25 test: the new cases in the resolver, suggestions and completions tests.
M26 test: the new cases in the resolver, suggestions and completions tests.
M27 test: the new cases in the resolver, suggestions and completions tests.
M28 test: the new cases in the resolver, suggestions and completions tests.
M29 test: the new cases in the resolver, suggestions and completions tests.
M30 test: the new cases in the resolver, suggestions and completions tests.
M31 test: the new cases in the resolver, suggestions and completions tests.
M32 test: the new cases in the resolver, suggestions and completions tests.
M33 test: the new cases in the resolver, suggestions and completions tests.
M34 same-behavior: without this line the switch reaches `default` and also returns `null`. The line narrows the type.
M35 test: the new cases in the resolver, suggestions and completions tests.
M36 same-behavior: for a rest property the change adds a binding named `...`, and no code can read that name.
M37 test: the new cases in the resolver, suggestions and completions tests.
