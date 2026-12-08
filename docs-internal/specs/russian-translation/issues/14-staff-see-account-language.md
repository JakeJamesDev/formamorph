# 14: Staff See Account Language

Status: ready-for-human
Source: close review 2026-12-08: the staff user list never shows the Account Language
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Reads a field the API already returns into an existing staff table; the mounted test checks it.

## What to build

Staff can read an account's language in Manage Users (story 40).

- Manage Users shows each account's Account Language, by its English name with the tag ("Russian (ru)"), the raw tag when English has no name, and a dash when none is stored (spec session ruling: a plain, non-sortable column after Type).
- Staff-only text stays English, per the i18n README's staff-only rule.

## Acceptance criteria

- [x] A mounted Manage Users test shows the language for an account that has one and the empty mark for one that has none. (`the language column > names the language in English with its tag, and shows a dash for none`; 83 of 83 pass)
- [x] The test fails when the column is removed. (Blanked the cell: the test failed with `['', '', '']`; restored.)

## Landed

**Not verified**
- None. The changelog has no entry: its rules bar staff tools.

**For you**
- Look at Admin Panel → Users: the new Language column sits after Type.
