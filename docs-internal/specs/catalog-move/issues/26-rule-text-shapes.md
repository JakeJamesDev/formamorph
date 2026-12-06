# 26: Rule Text Shapes

Status: ready-for-human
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

- [x] Every screen that shows a rule clause shows it from the catalog in UI mode: the requirement clause, the trait requires field, the image rule cog, the trait tree, the setup trait list, the traits tab, the play panels and the Test Bench. (Each reader passes `'ui'`: `TraitRequiresField`, `ImageRuleCog` ×2, `TraitTree`, `EnterWorldFlow`, `GamePanels`, `testBench/rules` ×6, the lock line through `lockGateOnScreen`, the comparison picker, the Opening trigger. Readers tested in `conditionClauseWords.test.ts` and `inPlayWorld.locks.test.ts`; no DOM read per screen.)
- [x] In English, each shape renders the same text as before, character for character, with the same roles and broken marks. A test covers every shape. (`conditionClauseWords.test.ts`: every shape leaf equals its fixed copy; the UI parts equal the fixed parts for each family × subject kind × Not × lead; the unchanged `traitGates.*.test.ts` pin the English.)
- [x] Every fixed mode reader gets the same English as before. A test pins each one under the test language. (Equip refusal: `settle.test.ts`; world index: `codeCards.opening.test.ts`; stored text and default rule states (sandbox media): `conditionClauseWords.test.ts`; gate verdict: `inPlayWorld.locks.test.ts`.)
- [x] The prompt request test stays green. (Prepare's full gates.)
- [x] Every in-use delete confirm reads from the catalog as a whole sentence, and in English each one equals the text before, character for character. A test covers every combination that a caller can make. (`usedByText.test.ts`, 21 combinations in English and in the test language; the serial comma at 3+ names is the ruled change.)
- [x] The guard is clean on the owned files with no disable that lacks a reason, and the guard bites on one clause word put back inline. (`'a missing stat'` put back in `traitGates.ts` drew one `i18next/no-literal-string` error; restored.)
- [x] The generated test language keeps the named tags, and the catalog test of the surface passes. (`conditionClauseWords.test.ts` compares every shape to `accentText` of its English; `catalog.test.ts` green.)
- [x] The Landed section reports: shapes and keys, tests edited, copy faults, and text that stayed English with its owner.

For you: open a trait with a requirement in the World Editor and in play. The rule line must read as before.

## Landed

**Rulings applied (spec session, 1 to 4):** the gate verdict keeps fixed clauses, and the lock line reads them again in UI mode from the gate that reached the verdict (1); one token phrase key per comparison, read by the clause and the comparison picker (2); Currency names join through `formatList` conjunction (3); a shape that starts with a fixed word has lead forms, read by a row's first clause, and code never changes the case of catalog text (4).

**Shapes and keys** (`game` +172 keys):
- `game.conditionClause`: 123 shape keys (71 shapes and 52 lead forms) under `trait`, `group`, `owned`, `equipped`, `stat` (each per subject kind `you`, `player`, `named`, `thisEntity`, `itemOwner`, and `none` where it exists), `playingAs` (`you`, `player`), `time`, `weather`, `opening` and `option`. Each has `plain` and `not`, plus `plainLead` and `notLead` when its first part is a fixed word. One tag per part: `<subject/>`, `<target/>`, `<value/>`, `<set/>`, `<comparison/>` take values; `<verb>…</verb>`, `<subject>…</subject>`, `<value>…</value>` hold words; untagged words are `word` parts.
- Token phrases: `comparison.*` (6), `missing.*` (9), `pick.*` (3), `openingCount` (plural), `value.number`, `value.percent`, `checks`, `withChecks` (the item checks wrap). Weather reads `WEATHER_LABELS`; dayparts read the existing in-sentence table `game.gameClock.dayparts` through `daypartWord` (now exported), since `DAYPART_LABELS` is capitalized and a clause reads `evening`.
- `game.usedBy`: 25 keys, one whole sentence per combination of kinds with plural counts; `itemCount` and `bodyRowCount` are the second count of a two-count sentence.
- Fixed copy: `src/lib/conditionClauseWords.ts` holds the shapes and words as `fixedEnglish` text and parses a shape into parts (`shapeParts`); `conditionClauses`, `gateStates` and `ruleStates` take `text` (`'ui'`, absent = fixed).

**API changes:** `COMPARISON_WORDS` gone (`COMPARISONS` + `clauseWords(text).comparison`); `openingNames(req, labels, missing, locale?)`; `weatherKindsText(kinds, locale?, names?)`; `locationRuleStates(input, rows, text?)`; `inPlayWorldFrom(source, verdicts, playedEntityId, gate?)`; new `lockGateOnScreen`. `usedByText` takes one `UsedBy` kind with counts or names; `ReferenceKind`, `linksKind`, `backingStatKind`, `currencyItemKind` gone, `backingStatNames` and `currencyItemUses` new. `ownerName` (the `Persona` word) became `entityName` + `ownerGone`, since the word was never shown.

**Disables removed:** the `traitGates` clause block, `ownerName`'s `Persona`, `openingNames`' `a missing Opening`, `usedByText`'s block, the `bodies.ts` pair and the `currencyDeletes.ts` block. One added: the clause role ids in `conditionClauseWords.ts`.

**A UI Language switch:** the memos that hold UI clause text (`GamePanels`, `TraitTree`, `EnterWorldFlow`, `useInPlayWorld`) key on `i18n.language`, so a switch reads the clauses again. The owner list of `RequirementClause` reads the subject's lead form; code capitalizes only a name.

**Edits in files another ticket owns** (the reads only): `gameClock.ts` (export), `RequirementClause.tsx`, `weather.ts`, `openingCondition.ts`, `imageVisibility.ts`, `inPlayGates.ts`, `inPlayWorld.ts`, `useInPlayWorld.ts`, `testBench/rules.ts`, `codeWorldLookup.ts` (comment), `NumberConditionTokens.tsx`, `OpeningConditionControls.tsx`, `ImageRuleCog.tsx`, `TraitRequiresField.tsx`, `TraitTree.tsx`, `GamePanels.tsx`, `EnterWorldFlow.tsx`, the five managers, `RequirementRowsReference.tsx`, `src/test/requirementRows.tsx` (UI mode, as the screens read it).

**Tests edited, with reasons** (none weaker):
- `usedByText.test.ts`: rewritten for the kind API; the old English of every caller combination stays pinned, plus the test language and null cases. The noun-joining cases are gone with the nouns.
- `currencyDeletes.test.ts`: calls `backingStatNames` and `currencyItemUses`; same English.
- `settle.test.ts`: a test-language case; it pins the reason after the log frame, since the frame is Logs panel text.
- `codeCards.opening.test.ts`: finds the Requires row by its catalog label, and adds a test-language case.
- `inPlayWorld.locks.test.ts`: a case for the UI lock line beside the fixed verdict.
- New: `conditionClauseWords.test.ts`.

**Visible English changes (planned):** a number in a UI clause and a count in a delete confirm take the region format (Q2: `Gold is at least 1,000`, `deletes its 1,000 links`; fixed mode keeps `1000`); three or more Currency names in a delete confirm gain the serial comma (ruling 3).

**Side effect:** `resolveInPlayWorld` passes its gate, so the turn pipeline's in-play world also reads lock lines in UI mode; only screens read `lockLine`.

**Copy faults:**
- `game.conditionClause.comparison.*`: a comparison phrase cannot agree with its shape; a translator cannot inflect it per sentence (ruling 2).
- `game.conditionClause.pick.*`: an empty set reads inside the sentence, `it is pick a time`.
- `game.usedBy.nameOnly` and kin: `Name Only` is a capitalized mode name in mid-sentence.

**Text that stayed English, with its owner:**
- Fixed mode by ruling (Q7): the equip refusal a script reads, the help AI's world index (code cards), the stored condition text of update notes, the default rule states (sandbox media, image visibility, mark picks), the gate verdicts. These read the fixed copy in `conditionClauseWords.ts`.
- The code cards show the fixed clause inside catalog frames on screen; that is the help AI's copy by ruling (ticket 21), not a fault of this ticket.

**For a later ticket:** a translation that drops or misspells a clause tag loses that part with no error; no check compares a language's tags with English. The translation tooling or ticket 25 can add one.

**Not verified:**
- No DOM read or frame of each screen; the reader switch is checked by inspection and the reader tests.
- The language switch on the four memoized readers: no test switches the language while they are mounted.

**For you:**
- Open a trait with a requirement in the World Editor and in play. The rule line must read as before.
- Delete a slot, a Body and a Currency in use: each confirm reads as before.
