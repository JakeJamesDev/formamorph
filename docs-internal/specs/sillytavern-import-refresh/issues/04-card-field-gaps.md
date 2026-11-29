# 04: Card Field Gaps

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: field mapping in the card reader, one extension to Built-in canonicalization, and report entries on the type ticket 02 built.

## What to build

A SillyTavern card keeps what Formamorph can hold and reports the rest. The AI description folds labeled parts in the Q10 order: description, Personality, Scenario, Character's Note (`extensions.depth_prompt` text, Q4), Example dialogue (`mes_example`, Q2). In example dialogue, each `<START>` line becomes a blank line, a leading one is removed, matched without case (Q9). Built-in canonicalization gains the legacy `<USER>`, `<BOT>` and `<CHAR>` spellings (Q16), so they become chips everywhere it runs. The V3 `nickname` becomes an alias under the Q19 rule. `group_only_greetings` add Narration openings after the alternate greetings (Q7). The report's dropped fields list, when non-empty: `system_prompt`, `post_history_instructions`, `creator_notes` (V1 `creatorcomment` too), `character_version`, `extensions.world`, `extensions.regex_scripts`, and `extensions.talkativeness` when it is not 0.5 (Q3, Q5, Q7). JSON and PNG cards give the same result. The Entities or Library doc page says what a card brings in.

Spec: Q2–Q7, Q9, Q10, Q16, Q19; stories 21–30, 37.

## Acceptance criteria

- [x] A card with every folded field gives an AI description with the five labeled parts in order: `tavernCard.test.ts` fold test; description unlabeled, four labels (spec "Fold detail")
- [x] Example dialogue has no `<START>` lines; its `{{user}}:` and `{{char}}:` speaker lines are chips: same fold test, CRLF and lowercase marker included
- [x] `<USER>`, `<BOT>` and `<CHAR>` become the same chips as `{{user}}` and `{{char}}`, in imported card text only: fold and greeting tests fail with the rewrite removed. The "any other canonicalized text" part is replaced by the "Fold detail" ruling; a `hasBuiltin` test guards it
- [x] A nickname equal to the name, or to an existing alias without case, adds no alias; another nickname adds one, trimmed: nickname tests. A card has no other alias source, so only the name check can apply
- [x] Group greetings follow the alternate greetings as openings: greeting order test
- [x] Each dropped field appears in the report with its text when non-empty, and not when empty; talkativeness 0.5 is not reported: report tests; `MainMenu.otherImports.test.tsx` toast test
- [x] A JSON card and a PNG card with the same data give the same entity and report: parity test, book and library details included
- [x] The doc page is updated; changelog fragment written: "SillyTavern cards" in `docs/World-Editor-Entities.md`

## Landed

**Not verified**

- Nothing is left unticked.

**For you**

- Legacy macros in a card's embedded lorebook stay as written, because the lorebook converter is outside this ticket. Import a card with `<USER>` in a book entry and read the entry.
- Read the new card section in `docs/World-Editor-Entities.md`.
