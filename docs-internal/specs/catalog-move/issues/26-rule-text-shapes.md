# 26: Rule Text Shapes

Status: ready-for-agent
Blocked by: 20, 21
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The same clause builder feeds prompts, scripts, stored comparisons and screens. A wrong split changes model input or a script value, and a wrong shape gives a translator a sentence that cannot be reordered.

## What to build

A trait rule line reads in the UI Language on every screen. Prompts, scripts and stored comparisons keep today's English, byte for byte.

**Owns:** the trait gate clause builder and the rule line module in the library folder, and the read of them in each screen that renders clause parts.

The clause builder makes each Condition as ordered parts with roles (subject, verb, target, comparison, value, set, word) and a broken mark. Today the words of the parts are English fragments. Ticket 21 moved the frames around a rule (`Requires: {{rule}}.`, `Shown while {{rule}}.`, `Unlocked by: {{rule}}.`) and the list joins, and left the clause's words fixed English.

- Give the clause reader a text mode.
  - **Fixed mode** keeps today's English parts. Its readers: the equip refusal that a script reads, the Formaquestion world index, the stored condition text that update notes compare, the sandbox media, and the in-play world.
  - **UI mode** builds the parts from one catalog key per clause shape, with one named tag per part, as ticket 15 did for the modifier sentence. The key gives the order of the parts, so a translator can reorder them. The part renderers keep their roles and broken marks.
- One key per shape, not one key with optional parts. A shape whose words depend on the subject (the player, `you`, a named owner) has one key per subject kind.
- Weather and daypart names inside a clause come from the catalog label tables in UI mode and stay fixed English in fixed mode.
- No English word is joined in code in UI mode: no possessive mark, no verb table lookup outside a key.
- Tickets 20 and 21 left these words of a clause English, with reasoned disables that name this ticket: the owner name `Persona`, the opening condition's `a missing Opening`, the unnamed host's `this entity`, and the used-by nouns in the body and currency delete modules. Move them in UI mode and remove the disables.

**Second part: the in-use delete confirm.** The used-by text module builds the sentence of a delete confirm (`This also deletes its 2 Body entries and clears the slot on 3 items.`) from nouns, clause functions and names that its callers pass, and joins them with `and`. Ticket 21 left it English. No prompt reads it.

- Callers pass a kind and counts, not nouns and clause functions. The module writes one whole sentence per combination of kinds through a written-out switch, with plural keys for the counts.
- The callers are in the body and currency delete modules and in five editor managers. Edit only the call in each.

Follow the translation guide. The rules of the spec apply: English is equal, character for character; faults are reported, not fixed.

## Acceptance criteria

- [ ] Every screen that shows a rule clause shows it from the catalog in UI mode: the requirement clause, the trait requires field, the image rule cog, the trait tree, the setup trait list, the traits tab, the play panels and the Test Bench.
- [ ] In English, each shape renders the same text as before, character for character, with the same roles and broken marks. A test covers every shape.
- [ ] Every fixed mode reader gets the same English as before. A test pins each one under the test language.
- [ ] The prompt request test stays green.
- [ ] Every in-use delete confirm reads from the catalog as a whole sentence, and in English each one equals the text before, character for character. A test covers every combination that a caller can make.
- [ ] The guard is clean on the owned files with no disable that lacks a reason, and the guard bites on one clause word put back inline.
- [ ] The generated test language keeps the named tags, and the catalog test of the surface passes.
- [ ] The Landed section reports: shapes and keys, tests edited, copy faults, and text that stayed English with its owner.

For you: open a trait with a requirement in the World Editor and in play. The rule line must read as before.
