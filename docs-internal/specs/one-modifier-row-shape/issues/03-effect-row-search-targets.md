# 03: Search and Find All Uses Land on Effect Rows

Status: wontfix
Status note: 2026-12-03, user ruling at triage. Search covers text fields only, and no item, trait or Option row has a search target, in 3.9.0 or now. Find All Uses lists script lines only (code-hover-cards Q9). Effect rows lost nothing. The spec wording was corrected.
Source: backlog line 2026-12-02 (spec story 16), picked as a hold on release 3.10.0 on 2026-12-03.
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

Search and Find All Uses have no row targets for an Effect's Modifier rows, so the field-to-tab map's `modifiers` entry is unused. Story 16 asks for undo, Reveal Origin, search and Find All Uses to land on the right sentence. Undo already lands on the row. Search and Find All Uses must open the Effect's Modifiers tab at the row.

## Acceptance criteria

- [ ] Find All Uses of anything an Effect row can name lists that row, and a click opens the Effect's Modifiers tab at it. Tests, red before the fix.
- [ ] A search hit inside an Effect row opens the same place. Test.
- [ ] Reveal Origin for an Effect row is checked, and fixed here if it misses. Test.
- [ ] Undo still lands on the row. Existing tests stay green.
- [ ] The map's `modifiers` entry is used.
- [ ] Changelog fragment folded into the unreleased Find All Uses entry where it fits.
