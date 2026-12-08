# 14: Staff See Account Language

Status: ready-for-agent
Source: close review 2026-12-08: the staff user list never shows the Account Language
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Reads a field the API already returns into an existing staff table; the mounted test checks it.

## What to build

Staff can read an account's language in Manage Users (story 40).

- Manage Users shows each account's Account Language, by the language's own name with the tag as fallback, and a dash when none is stored.
- Staff-only text stays English, per the i18n README's staff-only rule.

## Acceptance criteria

- [ ] A mounted Manage Users test shows the language for an account that has one and the empty mark for one that has none.
- [ ] The test fails when the column is removed.
