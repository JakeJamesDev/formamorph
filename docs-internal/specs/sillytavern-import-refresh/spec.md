# Spec: SillyTavern Import Refresh

Status: done
Status note: Closed on 2026-11-28. Tickets 01–04 landed; the last landing is e5e8eb0ef. Review: spec text corrected. Closed red: lint errors only in `worlds-wip/`; tests failed in `Formaquestion.settings.test.tsx`, `WhatsNewHost.test.tsx`, `eslint.rules.test.ts`, none in this effort's files.
Spec session: sillytavern-import-refresh — spec

## Problem Statement

A player imports a character card or a lorebook made for SillyTavern, and the result is wrong without any warning.

- An Agnai or RisuAI lorebook does not import at all: Formamorph says the file is not a dictionary. A NovelAI lorebook imports, but every entry is empty. A NovelAI lorebook PNG is refused. SillyTavern converts all of these, so players expect them to work.
- A lorebook inside a card exported by SillyTavern loses its entry settings. SillyTavern writes them inside each entry's `extensions` field, and Formamorph reads them only from the top level. SillyTavern also writes `use_regex: true` on every exported entry, and Formamorph then drops every secondary keyword. An entry meant to fire only when certain words are absent ends up firing on its primary keywords alone.
- Lorebook positions map to Background Lore and Foreground Lore in a way that does not match where SillyTavern puts them.
- A card's example dialogue, Character's Note, nickname and group greetings are dropped. So are its prompt overrides, creator notes, version and other SillyTavern-only fields. The import says nothing about any of it, so the player cannot tell what is missing.

## Solution

The card and lorebook importers read the formats and fields SillyTavern reads. A field that has a home in Formamorph goes there. A field or setting that has no home is dropped, and the import tells the player what it dropped.

- Agnai, NovelAI and RisuAI lorebooks import as books, NovelAI PNG lorebooks included.
- Entries in a card's embedded lorebook keep the settings SillyTavern stores in `extensions`, secondary keywords included.
- Example dialogue and the Character's Note join the entity's AI description, each under a label.
- The nickname becomes an alias. Group greetings become openings.
- When anything is dropped or cannot apply, the import ends with a warning toast that names it. View Details shows the dropped text. The main menu and the World Editor's **Import file…** action both report.

## Rulings

Settled with the user on 2026-11-28. Q1–Q13 came from the grill; Q14–Q19 from the spec review; Q20–Q22 from the user's request for one import path; Q23–Q24 from ticket landings.

| # | Ruling |
|---|---|
| Q1 | One spec covers the card field gaps and the lorebook bugs. The lorebook fixes are its first tickets |
| Q2 | `mes_example` (example dialogue) joins the AI description |
| Q3 | `system_prompt` and `post_history_instructions` are dropped and named in the report |
| Q4 | `extensions.depth_prompt` text (the Character's Note) joins the AI description. Its depth and role are not applied |
| Q5 | `creator_notes` is dropped and named in the report, with its text in View Details. Reopened on new evidence: the library card blurb is the entity's player description, which the player also reads in game, and creator notes often hold author instructions |
| Q6 | The V3 `nickname` becomes an entity alias |
| Q7 | `group_only_greetings` become openings. `character_version` is dropped and named in the report |
| Q8 | The report is a warning toast that lists the dropped fields by their SillyTavern names. View Details shows their text |
| Q9 | In example dialogue, each `<START>` line becomes a blank line. The speaker lines stay as Built-in chips |
| Q10 | The AI description folds in this order, each folded part under a label: description, Personality, Scenario, Character's Note, Example dialogue |
| Q11 | The same toast names each lorebook setting that cannot apply, once per setting, not per entry. This applies to card books and standalone lorebooks |
| Q12 | SillyTavern positions 0 (before char), 5 and 6 (example messages top and bottom) map to Background Lore. Positions 1 to 4 (after char, Author's Note top and bottom, at depth) map to Foreground Lore |
| Q13 | Outlet entries (position 7) import disabled and are named in the toast. Their text is kept |
| Q14 | `use_regex` is ignored on import, as SillyTavern does. An entry uses regex only when every one of its primary keywords is written as `/pattern/flags` |
| Q15 | `prevent_recursion` and `delay_until_recursion` are named as unapplied settings. `exclude_recursion` maps to the entry's recursive setting |
| Q16 | The legacy `<USER>`, `<BOT>` and `<CHAR>` macros in card text become the same Built-in chips as `{{user}}` and `{{char}}` |
| Q17 | NovelAI lorebook PNGs (the `naidata` chunk) are in scope |
| Q18 | The World Editor's **Import file…** action shows the same warning toast when the import is confirmed. Its existing loss of a card's embedded book is not changed by this spec |
| Q19 | The nickname is trimmed and added as an alias only when it matches neither the name nor an existing alias, compared without case |
| Q20 | A card's embedded lorebook imports through the same path as a bare lorebook file: one parse step and one store step. The card adds only what a bare file cannot know: the character's name for `{{char}}`, and the card name as the fallback book name |
| Q21 | A card's embedded book that fails to store is named in the toast like a bare book that fails. The entity still lands |
| Q22 | A card's embedded book takes the card's creator as its library author |
| Q23 | The legacy-macro rewrite (Q16) also runs on every imported lorebook, bare or embedded, so a card's book still matches its bare form (Q20). Ticket 03 builds it |
| Q24 | The World Editor's **Import file…** names a card's lorebook that it drops, in the same warning toast. This narrows Q18: the book is still dropped. Ticket 03 builds it |

## User Stories

1. As a player, I want an Agnai memory book to import as a dictionary, so that I can use lore I made in Agnai.
2. As a player, I want a NovelAI lorebook to import with its entry text, so that I can use lore I made in NovelAI.
3. As a player, I want a NovelAI lorebook PNG to import as a dictionary, so that I do not have to convert it first.
4. As a player, I want a RisuAI lorebook to import as a dictionary, so that I can use lore I made in RisuAI.
5. As a player, I want a disabled entry in an Agnai or NovelAI book to import disabled, so that the book behaves as it did in its source app.
6. As a player, I want each imported entry to keep its name, keywords, content and order, so that the book reads as it did in its source app.
7. As a player, I want a RisuAI entry's always-active flag and secondary keywords kept, so that it fires as it did in RisuAI.
8. As a player, I want a card's embedded lorebook to keep its secondary keywords and their logic, so that an entry meant to fire when words are absent does not fire on its primary keywords alone.
9. As a player, I want plain keywords to stay plain even when the file says `use_regex`, so that an exported book matches as it did in SillyTavern.
10. As a player, I want keywords written as `/pattern/` to match as patterns, so that regex entries still work.
11. As a player, I want a card's embedded lorebook to keep whole-word matching, so that short keywords do not fire inside longer words.
12. As a player, I want a card's embedded lorebook to keep case sensitivity, so that a case-sensitive keyword stays case-sensitive.
13. As a player, I want an entry that SillyTavern keeps from being activated by recursion to stay that way, so that recursive books do not over-fire.
14. As a player, I want a card's embedded lorebook to keep its per-entry scan depth, so that an entry looks back as far as it did in SillyTavern.
15. As a player, I want entries placed before the character or in the example messages to land in Background Lore, so that they sit early in the prompt as they did in SillyTavern.
16. As a player, I want entries placed after the character, in the Author's Note or at a depth to land in Foreground Lore, so that they sit late in the prompt as they did in SillyTavern.
17. As a player, I want an outlet entry to import disabled with its text kept, so that I can turn it on if I want it.
18. As a player, I want the import to name each lorebook setting Formamorph cannot apply, so that I know which entries may behave differently.
19. As a player, I want each such setting named once, so that a large book does not flood the toast.
20. As a player, I want settings left at SillyTavern's defaults not reported, so that the warning only appears when something is lost.
21. As a player, I want a card's example dialogue in the entity's AI description, so that the AI still sees how the character speaks.
22. As a player, I want example dialogue to read cleanly, with blank lines in place of `<START>` markers, so that I can edit it.
23. As a player, I want speaker lines and legacy macros to become chips, so that renaming the character or the player still reaches them.
24. As a player, I want a card's Character's Note in the AI description, so that the AI still gets that reinforcement text.
25. As an author, I want each folded part labeled in the AI description, so that I can find and edit the part I want.
26. As an author, I want the folded parts in a fixed order, so that every imported card reads the same way.
27. As a player, I want a card's nickname as an alias, so that the AI and keyword matching know the character by that name too.
28. As a player, I want no duplicate alias when the nickname repeats the name, so that the entity stays clean.
29. As a player, I want a card's group greetings as openings, so that I can start a story with any of them.
30. As a player, I want the import to warn me when it drops card fields, so that I know the entity is not a full copy of the card.
31. As a player, I want the warning to name fields by their SillyTavern names, so that I can find them in the original card.
32. As a player, I want View Details to show the dropped text, so that I can copy anything I want to keep.
33. As a player, I want a card with nothing dropped to import with a plain success toast, so that a warning means something.
34. As a player importing several cards at once, I want one summary that still tells me which cards lost fields, so that I can check those cards.
35. As a player, I want a card that failed to store not to report dropped fields, so that the toast describes only what landed.
36. As an author, I want the World Editor's **Import file…** to warn me the same way, so that I see losses wherever I import.
37. As a player, I want PNG cards and JSON cards to give the same result, so that the file type does not change what I get.
38. As a player, I want a card's lorebook to import exactly as the same lorebook would as a bare file, so that every fix and warning applies to both.
39. As a player, I want to hear when a card's lorebook fails to store, so that I do not assume the lore came with the character.
40. As a player, I want a card's lorebook credited to the card's creator, so that the library shows who made it.

## Implementation Decisions

- **Import report.** One report type serves both parsers. It holds dropped fields (each a SillyTavern field name and its text), unapplied settings (names only, each once), outlet entries (entry names), and a skipped card lorebook (Q24). The card reader returns the card's report and its book's report apart, beside the entity, book and library details; they merge where the book is stored. The dictionary import parser returns it beside the book. An empty report means nothing was lost.
- **One lorebook path.** Today a card calls the lorebook converter directly, while a bare file goes through the dictionary import parser; the two also store differently. After this spec, one lorebook entry point does detection, conversion and the report, and takes two optional inputs: the character's name and a fallback book name. The dictionary import parser and the card reader both call it; neither converts on its own. The card path adds the card's creator as library author (Q22). The main-menu character import stores the book through the same store step as the dictionary import, so a book storage failure becomes a skipped item (Q21). The World Editor's existing loss of the card book is unchanged (Q18). The converter is private to the lorebook module, so no caller can skip the entry point; the parity test checks behavior, not calls. A failed card book is a skipped item named by the card's file name and marked as its lorebook, with the dictionary storage cause; copy follows the Writing Guide. A card-shaped JSON picked in the bare dictionary import keeps today's behavior: no `{{char}}` substitution, the file name as fallback name.
- **Detection order.** The dictionary parser checks the native Formamorph kind first, then the three foreign formats as SillyTavern does (`lorebookVersion` present → NovelAI; `kind` is `memory` → Agnai; `type` is `risu` → RisuAI), then the existing World Info and Character Card paths. The NovelAI check must run before the generic `entries` path, which accepts a NovelAI book today.
- **Foreign converters.** Field mappings follow SillyTavern's `convertAgnaiMemoryBook`, `convertNovelLorebook` and `convertRisuLorebook` on its `release` branch. Read the live source when building; do not work from memory. Agnai order comes from `weight`, never `priority`. NovelAI order comes from `contextConfig.budgetPriority`. RisuAI `activationPercent` is an unapplied probability when it is below 100.
- **NovelAI PNG.** Dictionary import accepts a PNG whose text chunks carry `naidata`, decoded as SillyTavern's `extractDataFromPng` does, then converted as a NovelAI book. A PNG without that chunk is refused with a written cause.
- **Foreign detail (ticket 03).** The `naidata` chunk follows SillyTavern's chunk rule but decodes its base64 as UTF-8, as card chunks already do, so a PNG and its JSON form give the same book. The foreign checks run on the raw object first, then on an embedded `character_book`, so a foreign-shaped card book converts and gets the character's name like any card book. PNG lorebooks import from both the main-menu dictionary import and the World Editor's dictionary **Import file…**.
- **Embedded book entries.** An entry's settings resolve from `extensions` first, using the names SillyTavern's `convertCharacterBook` reads (`selectiveLogic`, `match_whole_words`, `case_sensitive`, `exclude_recursion`, `scan_depth`, `position`, and the rest). Then they resolve from the top-level names the converter reads today. `extensions.position` is numeric and wins over the spec's `before_char`/`after_char` string.
- **Regex.** `use_regex` is never read. An entry turns regex on only when every primary keyword is in `/pattern/flags` form. Secondary keywords are kept whenever `selective` is not false.
- **Regex detail (ticket 02).** Under Q14, each `/p/f` key is stored as `p`; plain secondaries are stored escaped so they still match literally. The entry is case-insensitive only when every regex key carries `i`; under regex, flags win over `case_sensitive`. Flags other than `i` and the meaningless `g`/`y` report once as `regex flags`. With plain primaries, a `/p/f` secondary stays as written and is not reported.
- **Report names and quirks (ticket 02).** Both spellings are read (card-book snake_case and World Info camelCase); the report always shows the table's snake_case name, and the at-depth row reports as `depth`. Because SillyTavern's own exporter writes them, `use_group_scoring` reports only when true, and `delay_until_recursion` only when true or a number above 0. `role` reports only on an at-depth entry with a role other than 0. An absent `useProbability` counts as true. The World Editor's card report leaves out the book's settings and outlets, since that book never lands there. `sticky`, `cooldown` and `delay` treat 0 as the default as well as null. The card reader returns the card's report and its book's report apart; they merge where the book is stored, so a failed book adds nothing (Q21).
- **Toast body (ticket 02).** Q8, Q11 and Q13 put names in the toast itself. With one lossy file, the body names its dropped fields, unapplied settings (each once) and "outlet entries" once, never per entry; View Details adds the text and outlet entry names. With several lossy files, the body names the files or their count the way the skipped summary does, and View Details holds each file's names.
- **Position map.** One map covers numeric positions from World Info exports and embedded books: 0, 5 and 6 → Background; 1 to 4 → Foreground; 7 → Foreground, disabled, and listed as an outlet entry.
- **Unapplied settings.** A setting is reported when its value is present and differs from SillyTavern's import default. Null or absent counts as the default. The full list and defaults:

  | Setting | Default (not reported) |
  |---|---|
  | `probability` | 100, or any value while `useProbability` is false |
  | `group`, `outlet_name`, `automation_id` | empty |
  | `group_override`, `prevent_recursion`, `delay_until_recursion`, `ignore_budget`, `vectorized` | false |
  | `group_weight` | 100 |
  | `use_group_scoring`, `sticky`, `cooldown`, `delay` | null |
  | `triggers` | empty list |
  | `role` | 0 (system) |
  | `match_persona_description`, `match_character_description`, `match_character_personality`, `match_character_depth_prompt`, `match_scenario`, `match_creator_notes` | false |
  | insert at depth | any position other than 4 |

  Unmapped fields stay in the entry's `extensions` for card books, as today. A standalone World Info export keeps dropping top-level fields it does not map.
- **Card dropped fields.** Reported when non-empty: `system_prompt`, `post_history_instructions`, `creator_notes` (V1 `creatorcomment` too), `character_version`, `extensions.world`, `extensions.regex_scripts`. `extensions.talkativeness` is reported when it is not 0.5.
- **AI description fold.** The AI description is built from labeled parts in the Q10 order. Example dialogue has its `<START>` lines turned into blank lines, a leading one removed, matched without case. All folded text, and every imported lorebook's text (Q23), goes through an import-only rewrite of the legacy `<USER>`, `<BOT>` and `<CHAR>` spellings, then Built-in canonicalization, which itself is unchanged.
- **Fold detail (ticket 04).** The card's own description opens the AI description unlabeled; the four folded parts follow under their labels, Example dialogue with its text on the next line. The legacy `<USER>`, `<BOT>` and `<CHAR>` spellings (any letter case) become chips in imported card text only; they do not become accepted Built-in spellings in authored text, the renderer or the chip editor. A V1 card with both `creator_notes` and `creatorcomment` reports one `creator_notes` entry with the `creator_notes` text; one with only `creatorcomment` reports it under that name. Dropped-field text stays raw (no chips); arrays and objects show as indented JSON; entries follow the spec's list order.
- **Aliases and openings.** The nickname follows Q19. `group_only_greetings` add Narration openings after the alternate greetings.
- **Report surfaces.** The main-menu character and dictionary batch imports extend their one summary toast to a warning when any stored item has a non-empty report; a card that failed to store adds nothing. View Details lists each file with its dropped fields and text, unapplied settings, and outlet entries. The World Editor's **Import file…** shows the same report after the author confirms the review. The copy is written from the Writing Guide when the ticket is built.
- **No export-shape change.** No world, save, entity or dictionary file shape changes. New values land in existing fields (`aiDescription`, `aliases`, `openings`, `enabled`, `position`, `recursive` and the other entry fields). The report is never stored.

## Testing Decisions

- Good tests feed a real file shape in at a seam and assert what the player gets out: the entity, the book, and the report. They never assert on private helpers.
- **Card seam:** the entity file import, with a JSON card and a PNG card, checking the entity, the book, the library details and the report. Prior art: `characterImport.test.ts`, `tavernCard.test.ts`, `foreignCardImages.test.ts`.
- **Lorebook seam:** the dictionary import parser, with Agnai, NovelAI (JSON and PNG) and RisuAI fixtures, and a card book shaped like SillyTavern's `convertWorldInfoToCharacterBook` output, `use_regex: true` included. Prior art: `lorebookImport.test.ts`, `dictionaryFile.test.ts`.
- **Report seam:** the main-menu import handler tests, checking a clean batch (success toast), a lossy batch (warning toast naming the lossy card), a card that fails to store (no report for it), and the View Details text. The World Editor import gets one test of its confirmed report. Prior art: `MainMenu.otherImports.test.tsx`.
- **Parity:** one table of lorebook fixtures runs through both seams, once as a bare file and once embedded in a card, and asserts the same book and report. The only allowed difference is `{{char}}` written as the card's name. The converter is private to the lorebook module, so the card reader cannot convert on its own; the parity table checks behavior.
- The main-menu report tests also cover a card whose book fails to store (named in the toast, entity kept) and a card book's library author.
- The secondary-logic test must bite twice: it fails with the `extensions` read removed, and it fails with `use_regex` honored again.
- Fixtures are small hand-written files in each format with generic names, built from the SillyTavern converter source. No downloaded card or lorebook is copied into the repo.

## Out of Scope

- A real example-dialogue field with eviction as history grows.
- Depth injection: inserting the Character's Note near the end of history.
- Per-entity prompt overrides for `system_prompt` and `post_history_instructions`.
- Applying any setting in the unapplied list, or an `{{outlet}}` macro.
- The World Editor's **Import file…** dropping a card's embedded book.
- V3 `assets` and decorator semantics beyond the existing stripping.
- Exporting a Formamorph entity back to a SillyTavern card.

## Further Notes

- The two files that showed the problem were an Agnai memory book and an Agnai-exported V2 card. Both are generic examples.
- SillyTavern's `release` source never reads `nickname` or `group_only_greetings`; Q6 and Q7 come from the V3 card spec, not from SillyTavern parity.
- `docs-internal/notes/chat-world-st-parity/notes.md` lists example dialogue and depth injection as deferred Open Chat gaps. This spec folds their text into the AI description; the real features stay deferred.
