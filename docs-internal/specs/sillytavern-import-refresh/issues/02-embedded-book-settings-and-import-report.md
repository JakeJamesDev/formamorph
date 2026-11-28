# 02: Embedded Book Settings and Import Report

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Opus at high: it fixes an inverted-logic bug that needs a test that bites twice, defines the report type that tickets 03 and 04 build on, and wires the report into three import surfaces.

## What to build

A lorebook exported by SillyTavern, inside a card or as a World Info file, keeps its entry settings. Settings resolve from `extensions` first, using the names SillyTavern's `convertCharacterBook` reads, then from the top-level names. `use_regex` is never read; an entry uses regex only when every primary keyword is written as `/pattern/flags`, and secondary keywords survive (Q14). `exclude_recursion` maps to the recursive setting (Q15). Numeric positions follow the Q12 map. Outlet entries import disabled with their text (Q13).

This ticket owns the **import report** type for the whole spec. It holds dropped fields (name and text), unapplied settings (names, each once) and outlet entries (names). The lorebook entry point returns it. Unapplied settings follow the spec's table of settings and defaults (Q11, Q15). The main-menu character and dictionary imports turn their summary toast into a warning when a stored item has a non-empty report, with each file's report in View Details (Q8). The World Editor's **Import file…** shows the same report after the author confirms (Q18). Toast copy follows the Writing Guide. The Library doc page names what an import may not keep.

Spec: Q8, Q11–Q15, Q18; stories 8–20, 31–36.

## Acceptance criteria

- [ ] A card book shaped like SillyTavern's `convertWorldInfoToCharacterBook` output (with `use_regex: true` and `selectiveLogic` NOT_ANY in `extensions`) imports with its secondary keywords and exclude logic
- [ ] That test fails with the `extensions` read removed, and fails with `use_regex` honored again
- [ ] `match_whole_words`, `case_sensitive`, `scan_depth` and `exclude_recursion` from `extensions` reach the entry
- [ ] An entry with all keys in `/…/` form uses regex; one plain key turns it off
- [ ] Positions 0, 5, 6 land in Background; 1–4 in Foreground; 7 imports disabled and is listed as an outlet entry
- [ ] Each setting in the spec's table is reported when it differs from its default, and not when it is at the default; `probability` is ignored while `useProbability` is false
- [ ] A setting used by many entries appears once in the report
- [ ] A clean batch shows the success toast; a lossy batch shows a warning naming the lossy file; View Details lists its unapplied settings and outlet entries
- [ ] A card that failed to store adds nothing to the report
- [ ] The World Editor's **Import file…** shows the report after confirm
- [ ] The Library doc page is updated; changelog fragment written
