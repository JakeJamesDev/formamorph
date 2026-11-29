# 02: Embedded Book Settings and Import Report

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Opus at high: it fixes an inverted-logic bug that needs a test that bites twice, defines the report type that tickets 03 and 04 build on, and wires the report into three import surfaces.

## What to build

A lorebook exported by SillyTavern, inside a card or as a World Info file, keeps its entry settings. Settings resolve from `extensions` first, using the names SillyTavern's `convertCharacterBook` reads, then from the top-level names. `use_regex` is never read; an entry uses regex only when every primary keyword is written as `/pattern/flags`, and secondary keywords survive (Q14). `exclude_recursion` maps to the recursive setting (Q15). Numeric positions follow the Q12 map. Outlet entries import disabled with their text (Q13).

This ticket owns the **import report** type for the whole spec. It holds dropped fields (name and text), unapplied settings (names, each once) and outlet entries (names). The lorebook entry point returns it. Unapplied settings follow the spec's table of settings and defaults (Q11, Q15). The main-menu character and dictionary imports turn their summary toast into a warning when a stored item has a non-empty report, with each file's report in View Details (Q8). The World Editor's **Import file…** shows the same report after the author confirms (Q18). Toast copy follows the Writing Guide. The Library doc page names what an import may not keep.

Spec: Q8, Q11–Q15, Q18; stories 8–20, 31–36.

## Acceptance criteria

- [x] A card book shaped like SillyTavern's `convertWorldInfoToCharacterBook` output (with `use_regex: true` and `selectiveLogic` NOT_ANY in `extensions`) imports with its secondary keywords and exclude logic. `lorebookImport.test.ts` "keeps secondary keys and NOT_ANY logic from extensions, with use_regex true on plain keys"
- [x] That test fails with the `extensions` read removed, and fails with `use_regex` honored again. Both mutations run: the first turned 28 tests red, the second turned that test alone red
- [x] `match_whole_words`, `case_sensitive`, `scan_depth` and `exclude_recursion` from `extensions` reach the entry. "applies match_whole_words, case_sensitive, scan_depth and exclude_recursion from extensions"
- [x] An entry with all keys in `/…/` form uses regex; one plain key turns it off. "turns regex on only when every primary key is written as /pattern/flags…", plus the secondary, case-flag and "regex flags" tests per the spec session's ruling
- [x] Positions 0, 5, 6 land in Background; 1–4 in Foreground; 7 imports disabled and is listed as an outlet entry. "places numeric positions…" and "lists outlet entries by name"
- [x] Each setting in the spec's table is reported when it differs from its default, and not when it is at the default; `probability` is ignored while `useProbability` is false. `it.each` over every table row plus "does not report…" cases and "reports nothing for an ordinary SillyTavern export"
- [x] A setting used by many entries appears once in the report. "names a setting once however many entries use it"
- [x] A clean batch shows the success toast; a lossy batch shows a warning naming the lossy file; View Details lists its unapplied settings and outlet entries. `MainMenu.otherImports.test.tsx`: the existing clean batch, "warns about a lossy file by name…" (body names its settings per the spec session's toast ruling), "counts several lossy files…", and the entity variant
- [x] A card that failed to store adds nothing to the report. "reports nothing lost for a card that failed to store" and "…for a card's lorebook that failed to store"; the second goes red with the book report merged before the store
- [x] The World Editor's **Import file…** shows the report after confirm. `useLibraryLinking.importReport.test.tsx`: shown after confirm, not after cancel; red with the toast guard inverted
- [x] The Library doc page is updated; changelog fragment written. `docs/Library.md` "What a SillyTavern Lorebook Keeps"; `docs-internal/changelog.d/sillytavern-import-refresh-02.md`

## Landed

**Not verified**
- None. No live browser check was run: every surface is a toast whose text the view tests read.

**For you**
- Import a SillyTavern-exported card with a lorebook that uses groups or probability from **Import Entity**: the toast should read "Parts of <file> didn't import: group, probability.", and View Details should list each setting. Check that the line reads well.
- Import a plain SillyTavern-exported card with an ordinary lorebook: no warning should appear.
- For tickets 03 and 04: the card reader returns `report` (card fields) and `bookReport` apart. The main menu merges them only after the book stores.
